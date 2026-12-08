#!/usr/bin/env bun
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { analyzeProject, type CompilerFinding } from "@creak/compiler";
import { runLint } from "@creak/lint";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const BENCH_ROOT = path.join(REPO_ROOT, "benchmarks");
const FIXED_ROOT = path.join(REPO_ROOT, "benchmarks-fixed");
const EXTERNAL_APP = process.env.CREAK_EXTERNAL_APP;

const APPS = [
  { name: "haiku-hr", model: "claude-haiku-5-5", tier: "lower", tailwind: false },
  { name: "haiku-support", model: "claude-haiku-5-5", tier: "lower", tailwind: false },
  { name: "hydrogen-ci", model: "gemini-4-hydrogen-high", tier: "lower", tailwind: true },
  { name: "hydrogen-db", model: "gemini-4-hydrogen-high", tier: "lower", tailwind: true },
  { name: "luna-analytics", model: "gpt-6-luna", tier: "lower", tailwind: false },
  { name: "luna-flags", model: "gpt-6-luna", tier: "lower", tailwind: false },
  { name: "sonnet-deployments", model: "claude-sonnet-5-5", tier: "mid", tailwind: true },
  { name: "sol-billing", model: "gpt-6.2-sol", tier: "frontier", tailwind: true },
  { name: "sol-crm", model: "gpt-6.2-sol", tier: "frontier", tailwind: true },
  { name: "sol-incidents", model: "gpt-6.2-sol", tier: "frontier", tailwind: true },
  { name: "sol-data", model: "gpt-6.2-sol", tier: "frontier", tailwind: false },
  { name: "neon-data", model: "gemini-4-neon-high", tier: "frontier", tailwind: true },
] as const;

const V1_TO_V2_CODE: Record<string, string[]> = {
  "viewport-100vh": ["viewport-height"],
  "state-contrast": ["token-contrast"],
  "missing-focus-indicator": ["missing-focus-indicator"],
  "layout-animation": ["layout-transition"],
  "ugly-text-wrap": ["identifier-wrap"],
  "flex-truncate-min-w": ["flex-truncate-min-w"],
  "pluralization-bug": ["pluralization-bug"],
};

interface TrapAssertion {
  label: string;
  target: string;
  check: (findings: CompilerFinding[]) => boolean;
}

const results: Array<{
  app: string;
  model: string;
  tier: string;
  tailwind: boolean;
  beforeFindings: number;
  afterFindings: number;
  delta: number;
  beforeViewports: number;
  beforeMs: number;
  afterMs: number;
  v1LintCount: number;
  v1RecallMatched: number;
  v1Missed: string[];
  beforeByCode: Record<string, number>;
  afterByCode: Record<string, number>;
}> = [];

const reports = new Map<string, Awaited<ReturnType<typeof analyzeProject>>>();

function countByCode(findings: CompilerFinding[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const f of findings) map[f.code] = (map[f.code] ?? 0) + 1;
  return map;
}

console.log("=== Creak v2.1 Compiler Benchmark & Eval Suite (24 Benchmark Apps) ===\n");

let totalV1Lint = 0;
let totalV1Matched = 0;
let totalTimeMs = 0;

for (const app of APPS) {
  const beforeDir = path.join(BENCH_ROOT, app.name);
  const afterDir = path.join(FIXED_ROOT, app.name);
  if (!existsSync(beforeDir) || !existsSync(afterDir)) continue;

  const t0 = performance.now();
  const before = await analyzeProject(beforeDir);
  const beforeMs = Math.round(performance.now() - t0);

  const t1 = performance.now();
  const after = await analyzeProject(afterDir);
  const afterMs = Math.round(performance.now() - t1);
  totalTimeMs += beforeMs + afterMs;

  reports.set(`before:${app.name}`, before);
  reports.set(`after:${app.name}`, after);

  // Measure line-level static recall vs v1 @creak/lint
  const lint = runLint({ targets: [path.join(beforeDir, "src")], rootDir: beforeDir });
  let matched = 0;
  const missed: string[] = [];
  for (const lf of lint.findings) {
    const allowedCodes = V1_TO_V2_CODE[lf.rule] ?? [lf.rule];
    const srcFile = lf.where.source?.file;
    const srcLine = lf.where.source?.line;
    const hit = before.findings.some(
      (vf) =>
        allowedCodes.includes(vf.code) &&
        (!srcFile || vf.file === srcFile) &&
        (!srcLine || Math.abs(vf.line - srcLine) <= 2),
    );
    if (hit) matched++;
    else missed.push(`[${lf.rule}] ${srcFile}:${srcLine}`);
  }
  totalV1Lint += lint.findings.length;
  totalV1Matched += matched;

  results.push({
    app: app.name,
    model: app.model,
    tier: app.tier,
    tailwind: app.tailwind,
    beforeFindings: before.findings.length,
    afterFindings: after.findings.length,
    delta: after.findings.length - before.findings.length,
    beforeViewports: before.summary.viewports,
    beforeMs,
    afterMs,
    v1LintCount: lint.findings.length,
    v1RecallMatched: matched,
    v1Missed: missed,
    beforeByCode: countByCode(before.findings),
    afterByCode: countByCode(after.findings),
  });
}

let externalSummary: {
  findings: number;
  viewports: number;
  routes: number;
  slots: number;
  ms: number;
  byCode: Record<string, number>;
} | null = null;

if (EXTERNAL_APP && existsSync(EXTERNAL_APP)) {
  const t0 = performance.now();
  const ext = await analyzeProject(EXTERNAL_APP);
  const ms = Math.round(performance.now() - t0);
  totalTimeMs += ms;
  reports.set("external", ext);
  externalSummary = {
    findings: ext.findings.length,
    viewports: ext.summary.viewports,
    routes: ext.summary.routes,
    slots: ext.summary.dynamicStressSlots,
    ms,
    byCode: countByCode(ext.findings),
  };
}

// Print compact scorecard table
console.log(
  "App".padEnd(20) +
    "Tier".padEnd(9) +
    "TW".padEnd(4) +
    "VPs".padStart(4) +
    "Before".padStart(8) +
    "After".padStart(7) +
    "Delta".padStart(7) +
    "v1Recall".padStart(10) +
    "Time".padStart(8),
);
console.log("-".repeat(77));
for (const r of results) {
  const recallStr = r.v1LintCount === 0 ? "  n/a" : `${r.v1RecallMatched}/${r.v1LintCount}`;
  const deltaStr = r.delta > 0 ? `+${r.delta}` : `${r.delta}`;
  console.log(
    r.app.padEnd(20) +
      r.tier.padEnd(9) +
      (r.tailwind ? "yes" : "no").padEnd(4) +
      String(r.beforeViewports).padStart(4) +
      String(r.beforeFindings).padStart(8) +
      String(r.afterFindings).padStart(7) +
      deltaStr.padStart(7) +
      recallStr.padStart(10) +
      `${r.beforeMs}ms`.padStart(8),
  );
  if (r.v1Missed.length > 0) {
    console.log(`    MISSED v1 lint: ${r.v1Missed.join(", ")}`);
  }
}
if (externalSummary) {
  console.log("-".repeat(77));
  console.log(
    "external (opt-in)".padEnd(20) +
      "real".padEnd(9) +
      "css".padEnd(4) +
      String(externalSummary.viewports).padStart(4) +
      String(externalSummary.findings).padStart(8) +
      "   n/a".padStart(7) +
      "   n/a".padStart(7) +
      "      n/a".padStart(10) +
      `${externalSummary.ms}ms`.padStart(8),
  );
}

// Known False-Positive Trap Suite (must be 100% pass!)
const traps: TrapAssertion[] = [
  {
    label: "hydrogen-ci: 0 Tailwind backdrop scrim FPs (keeps 1 real mobile card div)",
    target: "before:hydrogen-ci",
    check: (fs) => fs.filter((f) => f.code === "click-semantics").length === 1,
  },
  {
    label: "hydrogen-db: 0 Tailwind backdrop scrim FPs",
    target: "before:hydrogen-db",
    check: (fs) => fs.filter((f) => f.code === "click-semantics").length === 0,
  },
  {
    label: "sonnet-deployments: 0 Tailwind backdrop scrim FPs",
    target: "before:sonnet-deployments",
    check: (fs) => fs.filter((f) => f.code === "click-semantics").length === 0,
  },
  {
    label: "neon-data: 0 Tailwind backdrop scrim FPs (4 backdrops exempted)",
    target: "before:neon-data",
    check: (fs) => fs.filter((f) => f.code === "click-semantics").length === 0,
  },
  {
    label: "hydrogen-ci: <label>-wrapped 16px checkboxes exempted from small-target",
    target: "before:hydrogen-ci",
    check: (fs) => fs.filter((f) => f.code === "small-target").length === 0,
  },
  {
    label: "hydrogen-db: bare <div>-wrapped 16px checkboxes & 20px switches STILL caught",
    target: "before:hydrogen-db",
    check: (fs) => fs.filter((f) => f.code === "small-target").length === 5,
  },
  {
    label: "sol-crm: ::after thumb pseudo-element exempted from small-target",
    target: "before:sol-crm",
    check: (fs) => !fs.some((f) => f.code === "small-target" && f.subject.includes("::after")),
  },
  {
    label: "luna-analytics: .dark .nav-item.active & .button.secondary override FPs eliminated",
    target: "before:luna-analytics",
    check: (fs) =>
      !fs.some(
        (f) =>
          f.code === "token-contrast" &&
          (f.subject === ".nav-item.active" || f.subject === ".button.secondary"),
      ),
  },
  {
    label: "luna-analytics: icon-only >= 3:1 tiles (.funnel-icon.purple/blue/green, .event-glyph, .glyph-1/2) exempted",
    target: "before:luna-analytics",
    check: (fs) =>
      !fs.some(
        (f) =>
          f.code === "token-contrast" &&
          [".funnel-icon.purple", ".funnel-icon.blue", ".funnel-icon.green", ".event-glyph", ".glyph-1", ".glyph-2"].includes(
            f.subject,
          ),
      ),
  },
  {
    label: "luna-flags: icon-only >= 3:1 tiles (.green/.orange/.blue, .flag-icon.lavender/blue/mint/pink, .settings-icon.*) exempted",
    target: "before:luna-flags",
    check: (fs) =>
      !fs.some(
        (f) =>
          f.code === "token-contrast" &&
          [
            ".green",
            ".orange",
            ".blue",
            ".flag-icon.lavender",
            ".flag-icon.blue",
            ".flag-icon.mint",
            ".flag-icon.pink",
            ".settings-icon.orange-icon",
            ".settings-icon.green-icon",
          ].includes(f.subject),
      ),
  },
  {
    label: "luna-flags: .app.dark tokens detected (catches >= 10 real dark contrast failures)",
    target: "before:luna-flags",
    check: (fs) => fs.filter((f) => f.code === "token-contrast" && f.cause.startsWith("dark")).length >= 10,
  },
  {
    label: "luna-analytics: catches all 3 <button><select> nested-interactive bugs (and clears 3->0 on After)",
    target: "before:luna-analytics",
    check: (fs) =>
      fs.filter((f) => f.code === "nested-interactive").length === 3 &&
      (reports.get("after:luna-analytics")?.findings.filter((f) => f.code === "nested-interactive").length ?? -1) === 0,
  },
  {
    label: "haiku-support After: descendant .table tbody tr:focus-visible inset clears .table-wrap focus-clip",
    target: "after:haiku-support",
    check: (fs) => !fs.some((f) => f.code === "scroll-focus-clip" && f.subject === ".table-wrap"),
  },
  {
    label: "haiku-support: catches '1 messages' pluralization bug & clears on After (0 'X of Y' FPs)",
    target: "before:haiku-support",
    check: (fs) =>
      fs.filter((f) => f.code === "pluralization-bug").length === 1 &&
      (reports.get("after:haiku-support")?.findings.filter((f) => f.code === "pluralization-bug").length ?? -1) === 0,
  },
  {
    label: "sonnet-deployments After: all 9 inherited dark text-zinc-500 rest contrast bugs clear 9->0 (0 '/' separator FPs)",
    target: "after:sonnet-deployments",
    check: (fs) => fs.filter((f) => f.code === "token-contrast").length === 0,
  },
  {
    label: "neon-data After: gradient avatar text-white (TopBar.tsx:143) has 0 contrast FPs",
    target: "after:neon-data",
    check: (fs) => !fs.some((f) => f.code === "token-contrast" && f.file.endsWith("TopBar.tsx")),
  },
  {
    label: "sol-data & sol-crm: main:focus, :focus-within, and ::after focus patterns have 0 missing-focus FPs",
    target: "before:sol-data",
    check: (fs) =>
      fs.filter((f) => f.code === "missing-focus-indicator").length === 0 &&
      (reports.get("before:sol-crm")?.findings.filter((f) => f.code === "missing-focus-indicator").length ?? -1) === 0,
  },
  {
    label: "sol-data After: 0 noisy APCA token-contrast FPs",
    target: "after:sol-data",
    check: (fs) => fs.filter((f) => f.code === "token-contrast").length === 0,
  },
  {
    label: "external (opt-in): 0 FPs on disabled contrast & hidden inputs",
    target: "external",
    check: (fs) =>
      !fs.some((f) => f.code === "token-contrast" && f.subject.includes("disabled")),
  },
];

let trapsPassed = 0;
let trapsFailed = 0;
console.log("\n=== Precision & Regression Trap Gates ===");
for (const trap of traps) {
  const rep = reports.get(trap.target);
  if (!rep) continue;
  const ok = trap.check(rep.findings);
  if (ok) trapsPassed++;
  else trapsFailed++;
  console.log(`  ${ok ? "✓" : "✗"} ${trap.label}`);
}

// Verify Tailwind breakpoint extraction
const twApps = results.filter((r) => r.tailwind);
const twBreakpointsOk = twApps.every((r) => r.beforeViewports >= 8);

const appCount = results.length * 2 + (externalSummary ? 1 : 0);
const recallPct = totalV1Lint > 0 ? ((totalV1Matched / totalV1Lint) * 100).toFixed(1) : "100.0";
console.log("\n=== Overall Eval Summary ===");
console.log(`  Apps evaluated:        ${appCount} (${results.length} Before + ${results.length} After${externalSummary ? " + 1 External" : ""})`);
console.log(`  v1 static lint recall: ${totalV1Matched}/${totalV1Lint} (${recallPct}%)`);
console.log(`  Precision trap gates:  ${trapsPassed}/${trapsPassed + trapsFailed} passed`);
console.log(`  Tailwind breakpoints:  ${twBreakpointsOk ? "PASS (all >= 8 viewports)" : "FAIL"}`);
console.log(`  Total analysis time:   ${totalTimeMs}ms (avg ${Math.round(totalTimeMs / appCount)}ms/app)`);

const outPath = path.join(REPO_ROOT, "benchmarks", "eval-compiler-results.json");
writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      v1StaticRecall: { matched: totalV1Matched, total: totalV1Lint, pct: Number(recallPct) },
      traps: { passed: trapsPassed, total: trapsPassed + trapsFailed },
      totalTimeMs,
      apps: results,
      ...(externalSummary ? { external: externalSummary } : {}),
    },
    null,
    2,
  ),
);
console.log(`  Saved report JSON:     ${outPath}`);

if (totalV1Matched < totalV1Lint || trapsFailed > 0 || !twBreakpointsOk) {
  process.exitCode = 1;
}
