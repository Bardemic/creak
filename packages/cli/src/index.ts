#!/usr/bin/env bun
import {
  ALL_RULE_IDS,
  formatCheckReport,
  formatVerifyReport,
  isRuleId,
  loadCreakConfig,
  RULES,
  type RuleId,
} from "@creak/core";
import { analyzeProject, humanReport } from "@creak/compiler";
import { runFuzz, type FuzzReport } from "@creak/fuzz";
import { runLint } from "@creak/lint";
import { getRunningDaemon, runCheck, runVerify, stopDaemon } from "@creak/probe";

function printHelp(): void {
  console.log(`creak — 3-tier UI craft verifier for React/TypeScript engineers & coding agents

Usage:
  creak analyze <dir> [options]          v2 Compiler: AST/JSX + CSS + TanStack Router analyzer
  creak check <url> [options]            Tier 1: Live CDP probe (State × Data × Time × Viewport)
  creak verify <id> [url] [options]      Tier 1: Re-verify a single finding in ~200ms
  creak fuzz <file.tsx> [options]        Tier 2: TypeScript-driven React component chaos fuzzer
  creak lint [paths...] [options]        Tier 3: Sub-second static TS/JSX + Tailwind + CSS guard
  creak rules                            List all built-in rules & default severities
  creak daemon <status|stop>             Inspect or stop the warm Chromium CDP daemon

Shared Options:
  --only <r1,r2>       Run only specific rules (comma-separated)
  --ignore <r1,r2>     Skip specific rules (comma-separated)
  --config <path>      Path to creak.config.ts
  --root <dir>         Workspace root for resolving relative paths & comments
  --strict-a11y        Use strict WCAG 2.1 AA / APCA Lc 45 + 44px touch thresholds
  --annotate <dir>     Capture annotated PNG screenshots for every finding into <dir>
  --fail-on <level>    Exit non-zero on "error" (default) or "warn"
  --no-strict-expect   Do not fail on stale/unused @creak-expect directives
  --show-suppressed    Print suppressed findings in output
  --audit-ignores      Flag @creak-ignore / @creak-expect directives missing "-- reason"
  --json               Emit structured JSON (ideal for agents & CI)
  --no-daemon          Run an isolated headless Chrome instead of reusing warm daemon

Analyze Options:
  --fixtures <path>    Path to a fixture module for route-matrix planning

Fuzz Options:
  --component <Name>   Fuzz only one exported component in <file.tsx>
  --widths <w1,w2>     Viewport widths to sweep (default: 320,480,768)
  --css <path>         Extra stylesheet to load when mounting the component
  --max-cases <n>      Max generated prop combinations per component (default: 12)
`);
}

function parseRuleList(raw: string): RuleId[] {
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const valid: RuleId[] = [];
  for (const p of parts) {
    if (!isRuleId(p)) {
      throw new Error(`Unknown rule "${p}". Run \`creak rules\` to see all available rule IDs.`);
    }
    valid.push(p);
  }
  return valid;
}

interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "-h" || arg === "--help") {
      flags.help = true;
    } else if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else {
        const key = arg.slice(2);
        const boolFlags = new Set([
          "json",
          "no-daemon",
          "no-strict-expect",
          "strict-a11y",
          "show-suppressed",
          "audit-ignores",
          "help",
        ]);
        if (boolFlags.has(key)) {
          flags[key] = true;
        } else {
          const next = argv[i + 1];
          if (next === undefined || next.startsWith("--")) {
            flags[key] = true;
          } else {
            flags[key] = next;
            i++;
          }
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function formatFuzzReport(report: FuzzReport): string {
  const lines: string[] = [];
  lines.push(`creak fuzz ${report.filePath} (${report.durationMs}ms)`);
  lines.push("");

  for (const comp of report.components) {
    lines.push(
      `Component <${comp.component.name} /> — ${comp.casesTested} generated prop cases × [${comp.widthsTested.join(", ")}]px`,
    );
    if (comp.findings.length === 0) {
      lines.push("  ✓ Held all invariants across generated prop & width matrix.");
      lines.push("");
      continue;
    }
    for (const f of comp.findings) {
      const sev = f.severity === "error" ? "ERR " : "WARN";
      lines.push(`  ${sev} [${f.rule}] ${f.trigger}`);
      lines.push(`       Symptom: ${f.symptom}`);
      lines.push(`       Cause:   ${f.cause}`);
      if (f.shrunkProp) {
        lines.push(
          `       Shrunk:  ${f.shrunkProp.key}="${f.shrunkProp.minimalValue}" (${f.shrunkProp.originalLength} → ${f.shrunkProp.minimalLength} chars still fails)`,
        );
      }
      if (f.fix) {
        lines.push(`       Fix:     ${f.fix.hint}${f.fix.verified ? " (verified live)" : ""}`);
      }
    }
    lines.push("");
  }

  lines.push(
    `Summary: ${report.summary.componentsTested} component(s) · ${report.summary.casesRun} cases · ${report.summary.errors} error(s) · ${report.summary.warnings} warning(s)`,
  );
  return lines.join("\n");
}

async function writeOutput(text: string): Promise<void> {
  const payload = text.endsWith("\n") ? text : `${text}\n`;
  await new Promise<void>((resolve, reject) => {
    process.stdout.write(payload, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function main(): Promise<void> {
  const { positionals, flags } = parseArgs(process.argv.slice(2));

  if (flags.help || positionals.length === 0) {
    printHelp();
    process.exit(0);
  }

  let cmd = positionals[0]!;
  let rest = positionals.slice(1);

  if (/^https?:\/\//i.test(cmd)) {
    rest = [cmd, ...rest];
    cmd = "check";
  }

  if (cmd === "rules") {
    for (const id of ALL_RULE_IDS) {
      const r = RULES[id];
      console.log(
        `${id.padEnd(25)} ${r.defaultSeverity.padEnd(6)} ${r.confidence.padEnd(9)} ${r.title}`,
      );
    }
    process.exit(0);
  }

  if (cmd === "daemon") {
    const sub = rest[0] ?? "status";
    if (sub === "stop") {
      const stopped = await stopDaemon();
      console.log(stopped ? "Stopped creak Chromium daemon." : "No running creak daemon found.");
      process.exit(0);
    }
    const state = await getRunningDaemon();
    if (state) {
      console.log(
        `Creak daemon running (pid=${state.pid}, port=${state.port}, chrome=${state.chromePath})`,
      );
    } else {
      console.log("Creak daemon is not running.");
    }
    process.exit(0);
  }

  const rootDir =
    typeof flags.root === "string"
      ? flags.root
      : typeof flags.cwd === "string"
        ? flags.cwd
        : process.cwd();
  const configPath = typeof flags.config === "string" ? flags.config : undefined;
  const { config } = await loadCreakConfig(rootDir, configPath);
  const strictA11y = Boolean(flags["strict-a11y"]) || Boolean(config.strictA11y);
  const onlyRules = typeof flags.only === "string" ? parseRuleList(flags.only) : undefined;
  const ignoreRules = typeof flags.ignore === "string" ? parseRuleList(flags.ignore) : undefined;
  const strictExpect = flags["no-strict-expect"] ? false : (config.strictExpect ?? true);
  const failOn =
    (typeof flags["fail-on"] === "string" ? flags["fail-on"] : config.failOn) ?? "error";
  const auditIgnores = Boolean(flags["audit-ignores"]);

  // ------------------------------------------------------------------
  // v2 Compiler: AST/JSX + CSS + TanStack Router Project Analyzer
  // ------------------------------------------------------------------
  if (cmd === "analyze") {
    const targetDir = rest[0] ?? rootDir;
    const fixturesFile = typeof flags.fixtures === "string" ? flags.fixtures : undefined;
    const report = await analyzeProject(targetDir, fixturesFile);
    await writeOutput(flags.json ? JSON.stringify(report, null, 2) : humanReport(report));
    const shouldFail = failOn === "warn" && report.findings.length > 0;
    process.exit(shouldFail ? 1 : 0);
  }

  // ------------------------------------------------------------------
  // Tier 1: Live CDP Check
  // ------------------------------------------------------------------
  if (cmd === "check") {
    const url = rest[0];
    if (!url) {
      console.error("Missing URL. Usage: creak check <url>");
      process.exit(2);
    }

    const report = await runCheck({
      url,
      config,
      rootDir,
      onlyRules,
      ignoreRules,
      strictA11y,
      annotateDir: typeof flags.annotate === "string" ? flags.annotate : undefined,
      useDaemon: !flags["no-daemon"],
    });

    await writeOutput(
      flags.json
        ? JSON.stringify(report, null, 2)
        : formatCheckReport(report, {
            showSuppressed: Boolean(flags["show-suppressed"]),
            auditIgnores,
          }),
    );

    let shouldFail = report.summary.errors > 0;
    if (failOn === "warn" && report.summary.warnings > 0) shouldFail = true;
    if (strictExpect && report.summary.unusedExpects > 0) shouldFail = true;
    if (auditIgnores && report.unreasonedIgnores.length > 0) shouldFail = true;
    process.exit(shouldFail ? 1 : 0);
  }

  // ------------------------------------------------------------------
  // Tier 1: Single-Finding Re-Verify (~200ms)
  // ------------------------------------------------------------------
  if (cmd === "verify") {
    const findingId = rest[0];
    if (!findingId) {
      console.error("Missing finding ID. Usage: creak verify <finding-id> [url]");
      process.exit(2);
    }
    const report = await runVerify({
      findingId,
      url: rest[1],
      config,
      rootDir,
      useDaemon: !flags["no-daemon"],
    });

    await writeOutput(flags.json ? JSON.stringify(report, null, 2) : formatVerifyReport(report));
    process.exit(report.status === "fixed" ? 0 : 1);
  }

  // ------------------------------------------------------------------
  // Tier 2: TypeScript-Driven React Component Fuzzer
  // ------------------------------------------------------------------
  if (cmd === "fuzz") {
    const filePath = rest[0];
    if (!filePath) {
      console.error("Missing component file. Usage: creak fuzz <Component.tsx>");
      process.exit(2);
    }

    const widths =
      typeof flags.widths === "string"
        ? flags.widths
            .split(",")
            .map((w) => Number(w.trim()))
            .filter((n) => n >= 160 && n <= 2400)
        : undefined;

    const cssFiles = typeof flags.css === "string" ? [flags.css] : undefined;
    const maxCases = typeof flags["max-cases"] === "string" ? Number(flags["max-cases"]) : undefined;

    const report = await runFuzz({
      filePath,
      componentName: typeof flags.component === "string" ? flags.component : undefined,
      widths,
      cssFiles,
      maxCases,
      strictA11y,
      useDaemon: !flags["no-daemon"],
    });

    await writeOutput(flags.json ? JSON.stringify(report, null, 2) : formatFuzzReport(report));

    let shouldFail = report.summary.errors > 0;
    if (failOn === "warn" && report.summary.warnings > 0) shouldFail = true;
    process.exit(shouldFail ? 1 : 0);
  }

  // ------------------------------------------------------------------
  // Tier 3: Sub-Second Static TS/JSX + Tailwind + CSS Craft Linter
  // ------------------------------------------------------------------
  if (cmd === "lint") {
    const report = runLint({
      targets: rest.length > 0 ? rest : ["."],
      rootDir,
      config,
      onlyRules,
      ignoreRules,
      strictA11y,
    });

    await writeOutput(
      flags.json
        ? JSON.stringify(report, null, 2)
        : formatCheckReport(report, {
            showSuppressed: Boolean(flags["show-suppressed"]),
            auditIgnores,
          }),
    );

    let shouldFail = report.summary.errors > 0;
    if (failOn === "warn" && report.summary.warnings > 0) shouldFail = true;
    if (strictExpect && report.summary.unusedExpects > 0) shouldFail = true;
    if (auditIgnores && report.unreasonedIgnores.length > 0) shouldFail = true;
    process.exit(shouldFail ? 1 : 0);
  }

  console.error(`Unknown command "${cmd}". Run \`creak --help\` for usage.`);
  process.exit(2);
}

main().catch((err) => {
  console.error(`creak error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
});
