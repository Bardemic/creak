import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { isRuleId } from "./rules.ts";
import type {
  CreakConfig,
  ConfigIgnoreEntry,
  Finding,
  RuleId,
  SuppressedFinding,
  SuppressionDirective,
  SuppressionKind,
} from "./types.ts";

const DIRECTIVE_REGEX = /@creak-(ignore-file|ignore|expect)\b([^\n*/>]*)/g;

/**
 * Parses a directive body such as:
 *   "state-contrast@hover, control-text-wrap -- intentionally muted"
 * into one or more SuppressionDirectives.
 */
export function parseDirectiveBody(
  kind: SuppressionKind,
  rawBody: string,
  meta?: { file?: string; line?: number; elementSelector?: string },
): SuppressionDirective[] {
  const cleaned = rawBody
    .replace(/-->/g, "")
    .replace(/\*\/\s*\}?/g, "")
    .replace(/\}$/g, "")
    .trim();

  if (!cleaned) {
    return [
      {
        kind,
        rule: "*",
        source: meta?.file && meta?.line ? { file: meta.file, line: meta.line } : undefined,
        elementSelector: meta?.elementSelector,
      },
    ];
  }

  let rulesPart = cleaned;
  let reason: string | undefined;
  const reasonIdx = cleaned.indexOf("--");
  if (reasonIdx !== -1) {
    rulesPart = cleaned.slice(0, reasonIdx).trim();
    const rawReason = cleaned.slice(reasonIdx + 2).trim();
    reason = rawReason.length > 0 ? rawReason : undefined;
  }

  const tokens = rulesPart
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    return [
      {
        kind,
        rule: "*",
        reason,
        source: meta?.file && meta?.line ? { file: meta.file, line: meta.line } : undefined,
        elementSelector: meta?.elementSelector,
      },
    ];
  }

  const directives: SuppressionDirective[] = [];
  for (const token of tokens) {
    const [ruleRaw, condRaw] = token.split("@");
    const ruleName = (ruleRaw ?? "").trim();
    const condition = condRaw?.trim() || undefined;
    if (ruleName === "*") {
      directives.push({
        kind,
        rule: "*",
        condition,
        reason,
        source: meta?.file && meta?.line ? { file: meta.file, line: meta.line } : undefined,
        elementSelector: meta?.elementSelector,
      });
    } else if (isRuleId(ruleName)) {
      directives.push({
        kind,
        rule: ruleName,
        condition,
        reason,
        source: meta?.file && meta?.line ? { file: meta.file, line: meta.line } : undefined,
        elementSelector: meta?.elementSelector,
      });
    }
  }
  return directives;
}

export interface ParsedSourceDirectives {
  fileIgnores: SuppressionDirective[];
  /** Keyed by target line number (1-indexed) that the comment applies to. */
  lineDirectives: Map<number, SuppressionDirective[]>;
  allExpects: SuppressionDirective[];
}

/**
 * Extracts @creak-ignore, @creak-expect, and @creak-ignore-file pragmas from source text.
 * Supports JSX `{/* ... *\/}`, JS `// ...`, block `/* ... *\/`, and HTML `<!-- ... -->`.
 */
export function parseSourceDirectives(
  sourceText: string,
  filePath: string,
): ParsedSourceDirectives {
  const lines = sourceText.split(/\r?\n/);
  const fileIgnores: SuppressionDirective[] = [];
  const lineDirectives = new Map<number, SuppressionDirective[]>();
  const allExpects: SuppressionDirective[] = [];

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i]!;
    const lineNum = i + 1;
    DIRECTIVE_REGEX.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = DIRECTIVE_REGEX.exec(lineText)) !== null) {
      const rawKind = match[1] as "ignore-file" | "ignore" | "expect";
      const rawBody = match[2] ?? "";
      const parsed = parseDirectiveBody(rawKind, rawBody, {
        file: filePath,
        line: lineNum,
      });

      if (rawKind === "ignore-file") {
        fileIgnores.push(...parsed);
        continue;
      }

      // Determine target line: if the line has code BEFORE the comment, it applies to the same line;
      // otherwise it applies to the next non-blank, non-comment line.
      const beforeMatch = lineText.slice(0, match.index).replace(/\{\s*\/\*|\/\*|\/\/|<!--/g, "").trim();
      let targetLine = lineNum;
      if (beforeMatch.length === 0) {
        let next = i + 1;
        while (next < lines.length) {
          const t = lines[next]!.trim();
          if (
            t.length === 0 ||
            t.startsWith("//") ||
            t.startsWith("{/*") ||
            t.startsWith("/*") ||
            t.startsWith("*") ||
            t.startsWith("<!--")
          ) {
            next++;
          } else {
            break;
          }
        }
        targetLine = Math.min(next + 1, lines.length);
      }

      const existing = lineDirectives.get(targetLine) ?? [];
      existing.push(...parsed);
      lineDirectives.set(targetLine, existing);

      for (const d of parsed) {
        if (d.kind === "expect") allExpects.push(d);
      }
    }
  }

  return { fileIgnores, lineDirectives, allExpects };
}

/**
 * Checks whether a single directive matches a finding (rule + optional condition scope).
 */
export function directiveMatchesFinding(
  directive: SuppressionDirective,
  finding: Finding,
): boolean {
  if (directive.rule !== "*" && directive.rule !== finding.rule) {
    return false;
  }
  if (directive.condition) {
    const want = directive.condition.toLowerCase();
    const hasCond = finding.conditions.some((c) => c.toLowerCase() === want);
    if (!hasCond) return false;
  }
  return true;
}

function globMatch(pattern: string, target: string): boolean {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "__DOUBLE_STAR__")
    .replace(/\*/g, "[^/]*")
    .replace(/__DOUBLE_STAR__/g, ".*");
  return new RegExp(`^${escaped}$`).test(target);
}

function configEntryMatchesFinding(entry: ConfigIgnoreEntry, finding: Finding): boolean {
  if (entry.rule !== "*" && entry.rule !== finding.rule) return false;
  if (entry.condition) {
    const want = entry.condition.toLowerCase();
    if (!finding.conditions.some((c) => c.toLowerCase() === want)) return false;
  }
  if (entry.selector && !finding.where.selector.includes(entry.selector)) {
    return false;
  }
  if (entry.component && finding.where.source?.component !== entry.component) {
    return false;
  }
  if (entry.path) {
    const file = finding.where.source?.file;
    if (!file) return false;
    const normalized = file.replace(/\\/g, "/");
    if (!globMatch(entry.path, normalized) && !normalized.endsWith(entry.path)) {
      return false;
    }
  }
  return true;
}

export interface ApplySuppressionsOptions {
  config?: CreakConfig;
  rootDir?: string;
  /** Optional DOM-level @creak-expect directives collected from the live page (so unused ones are detected). */
  pageExpects?: SuppressionDirective[];
  /** Optional in-memory source map for testing without disk IO. */
  virtualFiles?: Record<string, string>;
}

export interface ApplySuppressionsResult {
  active: Finding[];
  suppressed: SuppressedFinding[];
  unusedExpects: SuppressionDirective[];
  unreasonedIgnores: SuppressionDirective[];
}

/**
 * Resolves all 3 suppression layers (DOM attributes, source comments on disk, creak.config.ts)
 * against a list of findings and tracks unused `@creak-expect` directives.
 */
export function applySuppressions(
  findings: Finding[],
  options: ApplySuppressionsOptions = {},
): ApplySuppressionsResult {
  const rootDir = options.rootDir ?? options.config?.rootDir ?? process.cwd();
  const parsedCache = new Map<string, ParsedSourceDirectives | null>();

  const loadSourceDirectives = (file: string): ParsedSourceDirectives | null => {
    if (parsedCache.has(file)) return parsedCache.get(file)!;

    if (options.virtualFiles && options.virtualFiles[file] !== undefined) {
      const parsed = parseSourceDirectives(options.virtualFiles[file]!, file);
      parsedCache.set(file, parsed);
      return parsed;
    }

    const candidates = path.isAbsolute(file)
      ? [file]
      : [path.resolve(rootDir, file), path.resolve(process.cwd(), file)];

    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        try {
          const text = readFileSync(candidate, "utf8");
          const parsed = parseSourceDirectives(text, file);
          parsedCache.set(file, parsed);
          return parsed;
        } catch {
          // fall through
        }
      }
    }
    parsedCache.set(file, null);
    return null;
  };

  const active: Finding[] = [];
  const suppressed: SuppressedFinding[] = [];
  const matchedExpectKeys = new Set<string>();
  const allSeenExpects = new Map<string, SuppressionDirective>();
  const unreasonedMap = new Map<string, SuppressionDirective>();

  const directiveKey = (d: SuppressionDirective) =>
    `${d.kind}|${d.rule}|${d.condition ?? ""}|${d.source?.file ?? ""}|${d.source?.line ?? ""}|${d.elementSelector ?? ""}`;

  // Register page-level expects collected from the live DOM (including ones whose element had zero findings!)
  for (const exp of options.pageExpects ?? []) {
    allSeenExpects.set(directiveKey(exp), exp);
  }

  for (const finding of findings) {
    let matchedDirective: SuppressionDirective | null = null;

    // 1. Check DOM attributes (data-creak-ignore / data-creak-expect)
    const domDirectives: SuppressionDirective[] = [];
    for (const raw of finding.where.domIgnores ?? []) {
      domDirectives.push(
        ...parseDirectiveBody("ignore", raw, {
          file: finding.where.source?.file,
          line: finding.where.source?.line,
          elementSelector: finding.where.selector,
        }),
      );
    }
    for (const raw of finding.where.domExpects ?? []) {
      domDirectives.push(
        ...parseDirectiveBody("expect", raw, {
          file: finding.where.source?.file,
          line: finding.where.source?.line,
          elementSelector: finding.where.selector,
        }),
      );
    }

    for (const d of domDirectives) {
      if (d.kind === "expect") allSeenExpects.set(directiveKey(d), d);
      if (!matchedDirective && directiveMatchesFinding(d, finding)) {
        matchedDirective = d;
      }
    }

    // 2. Check source comments on disk (zero-config JSX/TS comment support!)
    if (finding.where.source?.file) {
      const parsed = loadSourceDirectives(finding.where.source.file);
      if (parsed) {
        for (const exp of parsed.allExpects) {
          allSeenExpects.set(directiveKey(exp), exp);
        }

        if (!matchedDirective) {
          for (const fileDir of parsed.fileIgnores) {
            if (directiveMatchesFinding(fileDir, finding)) {
              matchedDirective = fileDir;
              break;
            }
          }
        }

        if (!matchedDirective && finding.where.source.line > 0) {
          // Check exact line and +/- 1 line tolerance for JSX source maps
          const lineCandidates = [
            finding.where.source.line,
            finding.where.source.line - 1,
            finding.where.source.line + 1,
          ];
          for (const ln of lineCandidates) {
            const dirs = parsed.lineDirectives.get(ln);
            if (!dirs) continue;
            for (const d of dirs) {
              if (directiveMatchesFinding(d, finding)) {
                matchedDirective = d;
                break;
              }
            }
            if (matchedDirective) break;
          }
        }
      }
    }

    // 3. Check creak.config.ts ignore rules
    if (!matchedDirective && options.config?.ignore) {
      for (const entry of options.config.ignore) {
        if (configEntryMatchesFinding(entry, finding)) {
          matchedDirective = {
            kind: "config",
            rule: entry.rule,
            condition: entry.condition,
            reason: entry.reason,
          };
          break;
        }
      }
    }

    if (matchedDirective) {
      suppressed.push({ finding, directive: matchedDirective });
      if (matchedDirective.kind === "expect") {
        matchedExpectKeys.add(directiveKey(matchedDirective));
      }
      if (!matchedDirective.reason && matchedDirective.kind !== "config") {
        unreasonedMap.set(directiveKey(matchedDirective), matchedDirective);
      }
    } else {
      active.push(finding);
    }
  }

  const unusedExpects: SuppressionDirective[] = [];
  for (const [key, exp] of allSeenExpects.entries()) {
    if (!matchedExpectKeys.has(key)) {
      unusedExpects.push(exp);
    }
  }

  return {
    active,
    suppressed,
    unusedExpects,
    unreasonedIgnores: Array.from(unreasonedMap.values()),
  };
}
