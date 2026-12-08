#!/usr/bin/env bun
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { analyzeProject, verifyInBrowser, type Case, type Fixture } from "@creak/compiler";
import { acquireBrowser, CdpClient, createCdpBrowserAdapter } from "@creak/probe";

const REPO_ROOT = path.resolve(import.meta.dir, "..");
const BENCH_ROOT = path.join(REPO_ROOT, "benchmarks");
const FIXED_ROOT = path.join(REPO_ROOT, "benchmarks-fixed");

const APPS = [
  "haiku-hr",
  "haiku-support",
  "hydrogen-ci",
  "hydrogen-db",
  "luna-analytics",
  "luna-flags",
] as const;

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

// Select compact representative shape-transition sweep widths (keeps live eval fast while hitting every breakpoint edge!)
function pickSweepWidths(viewports: number[]): number[] {
  const unique = [...new Set(viewports)].sort((a, b) => a - b);
  if (unique.length <= 8) return unique;
  // Always keep 320, 1280, and every transition `bp - 1` & `bp` up to 8 widths
  const picked = new Set<number>([320, 1280]);
  for (const w of unique) {
    if (picked.size >= 8) break;
    if (w === 375 || w === 639 || w === 640 || w === 767 || w === 768 || w === 1023 || w === 1024) {
      picked.add(w);
    }
  }
  for (const w of unique) {
    if (picked.size >= 8) break;
    picked.add(w);
  }
  return [...picked].sort((a, b) => a - b);
}

console.log("=== Creak v2.1 Live Chrome Compiler-Harness Eval (6 Lower-Model Apps: Before vs After) ===\n");

const acquired = await acquireBrowser({ useDaemon: false });
const client = await CdpClient.connect(acquired.wsUrl);
const cdpBrowser = createCdpBrowserAdapter(client);

const summaryRows: Array<{
  app: string;
  widthsSwept: number[];
  beforeOverflowWidths: number[];
  afterOverflowWidths: number[];
  beforeSmallControlsMax: number;
  afterSmallControlsMax: number;
  beforeFindings: number;
  afterFindings: number;
}> = [];

try {
  for (const app of APPS) {
    const beforeDir = path.join(BENCH_ROOT, app);
    const afterDir = path.join(FIXED_ROOT, app);
    const beforeDist = path.join(beforeDir, "dist");
    const afterDist = path.join(afterDir, "dist");
    if (!existsSync(beforeDist) || !existsSync(afterDist)) continue;

    const analysis = await analyzeProject(beforeDir);
    const widths = pickSweepWidths(analysis.css.viewports);
    const fixtures: Fixture[] = [{ name: "default", routes: ["/"], auth: { signedIn: false }, queries: [] }];
    const cases: Case[] = widths.map((width) => ({ route: "/", path: "/", url: "/", fixture: "default", width }));

    const runOne = async (distDir: string) => {
      const server = serveDist(distDir);
      try {
        const res = await verifyInBrowser(cdpBrowser, cases, fixtures, {
          origin: `http://127.0.0.1:${server.port}`,
          async prepare() {},
          async ready() {},
        });
        const overflowWidths: number[] = [];
        let maxSmall = 0;
        let findingCount = 0;
        for (const ev of res) {
          const val = ev.result;
          if (val.findings.some((f) => f.code === "page-overflow")) {
            overflowWidths.push(val.width);
          }
          if (val.smallControls.length > maxSmall) maxSmall = val.smallControls.length;
          findingCount += val.findings.length;
        }
        return { overflowWidths, maxSmall, findingCount };
      } finally {
        server.stop(true);
      }
    };

    const beforeRes = await runOne(beforeDist);
    const afterRes = await runOne(afterDist);

    summaryRows.push({
      app,
      widthsSwept: widths,
      beforeOverflowWidths: beforeRes.overflowWidths,
      afterOverflowWidths: afterRes.overflowWidths,
      beforeSmallControlsMax: beforeRes.maxSmall,
      afterSmallControlsMax: afterRes.maxSmall,
      beforeFindings: beforeRes.findingCount,
      afterFindings: afterRes.findingCount,
    });

    console.log(
      `${app.padEnd(16)} widths=[${widths.join(",")}] | overflow: Before=[${beforeRes.overflowWidths.join(",")}] After=[${afterRes.overflowWidths.join(",")}] | smallControls(max): ${beforeRes.maxSmall} -> ${afterRes.maxSmall}`,
    );
  }
} finally {
  client.close();
  await acquired.dispose();
}

const outPath = path.join(REPO_ROOT, "benchmarks", "eval-compiler-live-results.json");
writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), rows: summaryRows }, null, 2));
console.log(`\nSaved live harness eval JSON: ${outPath}`);
