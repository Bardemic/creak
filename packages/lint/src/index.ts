import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  ALL_RULE_IDS,
  applySuppressions,
  RULES,
  type CreakConfig,
  type CheckReport,
  type Finding,
  type RuleId,
} from "@creak/core";
import { analyzeCssFile } from "./css-analyzer.ts";
import { analyzeTsxFile } from "./tsx-analyzer.ts";

export interface RunLintOptions {
  targets: string[];
  rootDir?: string;
  config?: CreakConfig;
  onlyRules?: RuleId[];
  ignoreRules?: RuleId[];
  strictA11y?: boolean;
}

const SKIP_DIRS = new Set(["node_modules", "dist", ".git", ".next", ".turbo", "build", "coverage"]);

function collectFiles(targetPath: string, out: string[]): void {
  const st = statSync(targetPath);
  if (st.isFile()) {
    if (/\.(tsx|jsx|css)$/.test(targetPath)) out.push(targetPath);
    return;
  }
  if (st.isDirectory()) {
    for (const entry of readdirSync(targetPath)) {
      if (SKIP_DIRS.has(entry)) continue;
      collectFiles(path.join(targetPath, entry), out);
    }
  }
}

function resolveStaticRules(opts: RunLintOptions): Set<RuleId> {
  const cfgRules = opts.config?.rules ?? {};
  const enabled = new Set<RuleId>();
  const pool: RuleId[] =
    opts.onlyRules && opts.onlyRules.length > 0
      ? opts.onlyRules
      : ALL_RULE_IDS.filter((id) => id !== "unused-expect");
  const ignored = new Set<RuleId>(opts.ignoreRules ?? []);

  for (const id of pool) {
    if (id === "unused-expect") continue;
    if (ignored.has(id)) continue;
    if (opts.onlyRules && opts.onlyRules.includes(id)) {
      enabled.add(id);
      continue;
    }
    const strictA11y = opts.strictA11y ?? opts.config?.strictA11y ?? false;
    const sev =
      cfgRules[id] ??
      (id === "mobile-input-zoom" && strictA11y ? "warn" : RULES[id].defaultSeverity);
    if (sev !== "off") enabled.add(id);
  }
  return enabled;
}

/**
 * Tier 3: Sub-second static TypeScript/JSX + Tailwind + CSS craft linter (zero browser).
 * Shares rule IDs, APCA math, and @creak-ignore / @creak-expect suppressions with Tiers 1 & 2.
 */
export function runLint(opts: RunLintOptions): CheckReport {
  const startedAt = Date.now();
  const rootDir = opts.rootDir ?? opts.config?.rootDir ?? process.cwd();
  const enabledRules = resolveStaticRules(opts);
  const strictA11y = opts.strictA11y ?? opts.config?.strictA11y ?? false;

  const files: string[] = [];
  for (const t of opts.targets.length > 0 ? opts.targets : [rootDir]) {
    collectFiles(path.resolve(rootDir, t), files);
  }

  const rawFindings: Finding[] = [];
  const cfgRules = opts.config?.rules ?? {};

  for (const absFile of files) {
    const relFile = path.relative(rootDir, absFile).replace(/\\/g, "/");
    const code = readFileSync(absFile, "utf8");

    const fileFindings = absFile.endsWith(".css")
      ? analyzeCssFile(code, relFile, enabledRules)
      : analyzeTsxFile(code, relFile, { enabledRules, strictA11y });

    for (const f of fileFindings) {
      const configuredSev = cfgRules[f.rule];
      if (configuredSev === "off") continue;
      if (configuredSev === "error" || configuredSev === "warn") f.severity = configuredSev;
      rawFindings.push(f);
    }
  }

  const supResult = applySuppressions(rawFindings, {
    config: opts.config,
    rootDir,
  });

  const activeUnusedExpects = supResult.unusedExpects.filter(
    (exp) => exp.rule === "*" || enabledRules.has(exp.rule),
  );

  supResult.active.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "error" ? -1 : 1;
    return a.rule.localeCompare(b.rule);
  });

  return {
    url: `lint (${files.length} file${files.length === 1 ? "" : "s"})`,
    durationMs: Date.now() - startedAt,
    findings: supResult.active,
    suppressed: supResult.suppressed,
    unusedExpects: activeUnusedExpects,
    unreasonedIgnores: supResult.unreasonedIgnores,
    summary: {
      errors: supResult.active.filter((f) => f.severity === "error").length,
      warnings: supResult.active.filter((f) => f.severity === "warn").length,
      suppressed: supResult.suppressed.length,
      unusedExpects: activeUnusedExpects.length,
      rulesRun: Array.from(enabledRules),
    },
  };
}

export { analyzeTsxFile } from "./tsx-analyzer.ts";
export { analyzeCssFile } from "./css-analyzer.ts";
export { resolveTailwindColor } from "./tailwind-colors.ts";
