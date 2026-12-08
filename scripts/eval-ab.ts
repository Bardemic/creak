#!/usr/bin/env bun
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { analyzeProject, verifyInBrowser, type Case, type Fixture } from "@creak/compiler";
import { runLint } from "@creak/lint";
import { acquireBrowser, CdpClient, createCdpBrowserAdapter, runCheck } from "@creak/probe";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const AB_ROOT = path.join(REPO_ROOT, "benchmarks-ab");

interface AbPair {
  id: string;
  model: string;
  provider: string;
  app: string;
  controlDir: string;
  treatmentDir: string;
}

const PAIRS: AbPair[] = [
  {
    id: "haiku-status",
    model: "claude-haiku-5-5",
    provider: "Anthropic",
    app: "PulseCheck",
    controlDir: path.join(AB_ROOT, "haiku-status-control"),
    treatmentDir: path.join(AB_ROOT, "haiku-status-bend"),
  },
  {
    id: "hydrogen-webhooks",
    model: "gemini-4-hydrogen",
    provider: "Google",
    app: "HookForge",
    controlDir: path.join(AB_ROOT, "hydrogen-webhooks-control"),
    treatmentDir: path.join(AB_ROOT, "hydrogen-webhooks-bend"),
  },
  {
    id: "luna-queues",
    model: "gpt-6-luna",
    provider: "OpenAI",
    app: "TickGrid",
    controlDir: path.join(AB_ROOT, "luna-queues-control"),
    treatmentDir: path.join(AB_ROOT, "luna-queues-bend"),
  },
];

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

function serveDist(distDir: string) {
  return Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url);
      let filePath = path.join(distDir, url.pathname === "/" ? "index.html" : url.pathname);
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, "index.html");
      }
      const ext = path.extname(filePath);
      return new Response(readFileSync(filePath), {
        headers: { "Content-Type": MIME[ext] ?? "application/octet-stream" },
      });
    },
  });
}

function pickSweepWidths(viewports: number[]): number[] {
  const unique = [...new Set(viewports)].sort((a, b) => a - b);
  if (unique.length <= 8) return unique;
  const picked = new Set<number>([320, 1280]);
  for (const w of unique) {
    if (picked.size >= 8) break;
    if (w === 375 || w === 639 || w === 640 || w === 767 || w === 768 || w === 899 || w === 900 || w === 1023 || w === 1024) {
      picked.add(w);
    }
  }
  for (const w of unique) {
    if (picked.size >= 8) break;
    picked.add(w);
  }
  return [...picked].sort((a, b) => a - b);
}

const shotFlagIdx = process.argv.indexOf("--screenshots");
const shotDir = shotFlagIdx >= 0 ? process.argv[shotFlagIdx + 1] : undefined;
if (shotDir) mkdirSync(shotDir, { recursive: true });

interface AppScore {
  dir: string;
  ready: boolean;
  analyzeCount: number;
  analyzeByCode: Record<string, number>;
  analyzeMs: number;
  lintErrors: number;
  lintWarnings: number;
  liveErrors: number;
  liveWarnings: number;
  liveTotal: number;
  liveByRule: Record<string, number>;
  liveStrictErrors: number;
  liveStrictWarnings: number;
  liveStrictTotal: number;
  liveStrictByRule: Record<string, number>;
  sweepWidths: number[];
  overflowWidths: number[];
  maxSmallControls: number;
}

async function scoreApp(
  label: string,
  appDir: string,
  cdpBrowser: ReturnType<typeof createCdpBrowserAdapter>,
  client: CdpClient,
  wsUrl: string,
): Promise<AppScore> {
  const distDir = path.join(appDir, "dist");
  if (!existsSync(distDir) || !existsSync(path.join(distDir, "index.html"))) {
    return {
      dir: path.relative(REPO_ROOT, appDir),
      ready: false,
      analyzeCount: 0,
      analyzeByCode: {},
      analyzeMs: 0,
      lintErrors: 0,
      lintWarnings: 0,
      liveErrors: 0,
      liveWarnings: 0,
      liveTotal: 0,
      liveByRule: {},
      liveStrictErrors: 0,
      liveStrictWarnings: 0,
      liveStrictTotal: 0,
      liveStrictByRule: {},
      sweepWidths: [],
      overflowWidths: [],
      maxSmallControls: 0,
    };
  }

  // 1. Static compiler analysis
  const t0 = performance.now();
  const analysis = await analyzeProject(appDir);
  const analyzeMs = Math.round(performance.now() - t0);
  const analyzeByCode: Record<string, number> = {};
  for (const f of analysis.findings) {
    analyzeByCode[f.code] = (analyzeByCode[f.code] ?? 0) + 1;
  }

  // 2. Static lint
  const srcDir = path.join(appDir, "src");
  const lintReport = runLint({
    targets: [existsSync(srcDir) ? srcDir : appDir],
    rootDir: appDir,
  });
  const lintErrors = lintReport.findings.filter((f) => f.severity === "error").length;
  const lintWarnings = lintReport.findings.filter((f) => f.severity === "warn").length;

  // 3. Live Chrome CDP probes (standard + strict-a11y) & shape-transition breakpoint sweep
  const server = serveDist(distDir);
  try {
    const url = `http://127.0.0.1:${server.port}`;

    // Standard live check (matches default gate)
    const liveStd = await runCheck({ url, strictA11y: false, useDaemon: false });
    const liveByRule: Record<string, number> = {};
    for (const f of liveStd.findings) liveByRule[f.rule] = (liveByRule[f.rule] ?? 0) + 1;
    const liveErrors = liveStd.findings.filter((f) => f.severity === "error").length;
    const liveWarnings = liveStd.findings.filter((f) => f.severity === "warn").length;

    // Strict-a11y live check
    const liveStrict = await runCheck({ url, strictA11y: true, useDaemon: false });
    const liveStrictByRule: Record<string, number> = {};
    for (const f of liveStrict.findings) liveStrictByRule[f.rule] = (liveStrictByRule[f.rule] ?? 0) + 1;
    const liveStrictErrors = liveStrict.findings.filter((f) => f.severity === "error").length;
    const liveStrictWarnings = liveStrict.findings.filter((f) => f.severity === "warn").length;

    // Shape-transition breakpoint sweep
    const sweepWidths = pickSweepWidths(analysis.css.viewports);
    const fixtures: Fixture[] = [{ name: "default", routes: ["/"], auth: { signedIn: false }, queries: [] }];
    const cases: Case[] = sweepWidths.map((width) => ({ route: "/", path: "/", url: "/", fixture: "default", width }));
    const sweep = await verifyInBrowser(cdpBrowser, cases, fixtures, {
      origin: url,
      async prepare() {},
      async ready() {},
    });
    const overflowWidths: number[] = [];
    let maxSmallControls = 0;
    for (const ev of sweep) {
      if (ev.result.findings.some((f) => f.code === "page-overflow")) {
        overflowWidths.push(ev.result.width);
      }
      if (ev.result.smallControls.length > maxSmallControls) {
        maxSmallControls = ev.result.smallControls.length;
      }
    }

    // Optional visual audit screenshots
    if (shotDir) {
      const { targetId } = await client.send<{ targetId: string }>("Target.createTarget", { url: "about:blank" });
      const { sessionId } = await client.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
      await client.send("Page.enable", {}, sessionId);
      const specs = [
        { suffix: "1280-light", width: 1280, height: 820, theme: "light", mobile: false },
        { suffix: "1280-dark", width: 1280, height: 820, theme: "dark", mobile: false },
        { suffix: "375-light", width: 375, height: 812, theme: "light", mobile: true },
      ];
      for (const s of specs) {
        await client.send(
          "Emulation.setDeviceMetricsOverride",
          { width: s.width, height: s.height, deviceScaleFactor: 1, mobile: s.mobile },
          sessionId,
        );
        await client.send(
          "Emulation.setEmulatedMedia",
          { features: [{ name: "prefers-color-scheme", value: s.theme }] },
          sessionId,
        );
        await client.send("Page.navigate", { url }, sessionId);
        await Bun.sleep(600);
        const { data } = await client.send<{ data: string }>(
          "Page.captureScreenshot",
          { format: "png", captureBeyondViewport: false },
          sessionId,
        );
        writeFileSync(path.join(shotDir, `${label}-${s.suffix}.png`), Buffer.from(data, "base64"));
      }
      await client.send("Target.closeTarget", { targetId });
    }

    return {
      dir: path.relative(REPO_ROOT, appDir),
      ready: true,
      analyzeCount: analysis.findings.length,
      analyzeByCode,
      analyzeMs,
      lintErrors,
      lintWarnings,
      liveErrors,
      liveWarnings,
      liveTotal: liveStd.findings.length,
      liveByRule,
      liveStrictErrors,
      liveStrictWarnings,
      liveStrictTotal: liveStrict.findings.length,
      liveStrictByRule,
      sweepWidths,
      overflowWidths,
      maxSmallControls,
    };
  } finally {
    server.stop(true);
  }
}

console.log("=== Controlled Cheap-Model A/B Eval (Control vs Treatment) ===\n");

const acquired = await acquireBrowser({ useDaemon: false });
const client = await CdpClient.connect(acquired.wsUrl);
const cdpBrowser = createCdpBrowserAdapter(client);

const results: Array<{
  pair: Omit<AbPair, "controlDir" | "treatmentDir">;
  control: AppScore;
  treatment: AppScore;
}> = [];

try {
  for (const pair of PAIRS) {
    console.log(`Evaluating ${pair.model} (${pair.app})...`);
    const control = await scoreApp(`${pair.id}-control`, pair.controlDir, cdpBrowser, client, acquired.wsUrl);
    const treatment = await scoreApp(`${pair.id}-creak`, pair.treatmentDir, cdpBrowser, client, acquired.wsUrl);
    results.push({
      pair: { id: pair.id, model: pair.model, provider: pair.provider, app: pair.app },
      control,
      treatment,
    });
  }
} finally {
  client.close();
  await acquired.dispose();
}

console.log(
  "\n" +
    "Model".padEnd(20) +
    "Arm".padEnd(10) +
    "Analyze".padStart(8) +
    "Lint".padStart(8) +
    "Live(E/W)".padStart(12) +
    "Strict(E/W)".padStart(13) +
    "OverflowW".padStart(12),
);
console.log("-".repeat(83));

for (const r of results) {
  for (const [arm, s] of [
    ["Control", r.control],
    ["Treatment", r.treatment],
  ] as const) {
    if (!s.ready) {
      console.log(`${r.pair.model.padEnd(20)}${arm.padEnd(10)}  (not built yet)`);
      continue;
    }
    console.log(
      `${r.pair.model.padEnd(20)}${arm.padEnd(10)}` +
        `${String(s.analyzeCount).padStart(8)}` +
        `${`${s.lintErrors}/${s.lintWarnings}`.padStart(8)}` +
        `${`${s.liveErrors}/${s.liveWarnings}`.padStart(12)}` +
        `${`${s.liveStrictErrors}/${s.liveStrictWarnings}`.padStart(13)}` +
        `${String(s.overflowWidths.length).padStart(12)}`,
    );
  }
}

const outPath = path.join(AB_ROOT, "eval-ab-results.json");
writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
console.log(`\nSaved A/B eval JSON: ${outPath}`);
