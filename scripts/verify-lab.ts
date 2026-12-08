import path from "node:path";
import { runCheck } from "../packages/probe/src/runner";
import { stopDaemon } from "../packages/probe/src/chrome";

const LAB_DIR = path.resolve(import.meta.dir, "../examples/visual-craft-lab");
const PORT = Number(process.env.CREAK_LAB_PORT ?? 4175);
const BASE_URL = `http://localhost:${PORT}`;

const EXPECTED_BROKEN_RULES = [
  "container-overflow",
  "control-inset-alignment",
  "flex-truncate-min-w",
  "hit-target",
  "horizontal-overflow",
  "icon-text-misalignment",
  "inconsistent-sibling-controls",
  "nested-border-radius",
  "ragged-card-heights",
  "row-column-misalignment",
  "silent-text-clip",
  "state-contrast",
  "truncated-without-tooltip",
] as const;

async function waitForServer(url: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // starting up
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for visual-craft-lab dev server at ${url}`);
}

async function main() {
  const server = Bun.spawn(["bun", "run", "dev", "--", "--port", String(PORT), "--strictPort"], {
    cwd: LAB_DIR,
    stdout: "ignore",
    stderr: "pipe",
  });

  try {
    await waitForServer(BASE_URL);

    console.log(`\nRunning Precision check: ${BASE_URL}/?mode=clean`);
    const cleanResult = await runCheck({
      url: `${BASE_URL}/?mode=clean`,
      rootDir: LAB_DIR,
      useDaemon: true,
    });
    const cleanCount = cleanResult.findings.length;
    console.log(`  Precision (?mode=clean): ${cleanCount} findings (expected 0)`);
    if (cleanCount > 0) {
      for (const f of cleanResult.findings) {
        const loc = f.where.source ? `${f.where.source.file}:${f.where.source.line}` : f.where.selector;
        console.error(`    FALSE POSITIVE [${f.rule}] ${loc}: ${f.symptom}`);
      }
    }

    console.log(`\nRunning Recall check: ${BASE_URL}/?mode=broken`);
    const brokenResult = await runCheck({
      url: `${BASE_URL}/?mode=broken`,
      rootDir: LAB_DIR,
      useDaemon: true,
    });
    const firedRules = new Set(brokenResult.findings.map((f) => f.rule));
    const missingRules = EXPECTED_BROKEN_RULES.filter((r) => !firedRules.has(r));
    const caughtCount = EXPECTED_BROKEN_RULES.length - missingRules.length;
    console.log(
      `  Recall (?mode=broken): ${caughtCount}/${EXPECTED_BROKEN_RULES.length} expected rules caught (${brokenResult.findings.length} total findings)`,
    );
    if (missingRules.length > 0) {
      for (const r of missingRules) {
        console.error(`    FALSE NEGATIVE: missing expected rule [${r}]`);
      }
    }

    if (cleanCount > 0 || missingRules.length > 0) {
      process.exitCode = 1;
      console.error("\n✗ Precision/Recall lab verification FAILED.");
    } else {
      console.log("\n✓ Precision/Recall lab verification PASSED (0 false positives, 100% recall).");
    }
  } finally {
    try {
      server.kill("SIGTERM");
    } catch {
      // ignore
    }
    await stopDaemon();
  }
}

await main();
