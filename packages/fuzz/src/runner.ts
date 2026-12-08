import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Finding } from "@creak/core";
import { acquireBrowser, CdpClient } from "@creak/probe";
import { runClippingMotionProbe } from "../../probe/src/probes/clipping-motion.ts";
import { runCollisionClipProbe } from "../../probe/src/probes/collision-clip.ts";
import { runContrastProbe } from "../../probe/src/probes/contrast.ts";
import { runLayoutShiftProbe } from "../../probe/src/probes/layout-shift.ts";
import { runTextStressProbe } from "../../probe/src/probes/text-stress.ts";
import { runTypographyWrapProbe } from "../../probe/src/probes/typography-wrap.ts";
import { runViewportTouchProbe } from "../../probe/src/probes/viewport-touch.ts";
import { injectCreakHelpers } from "../../probe/src/source-map.ts";
import { CREAK_FN_SENTINEL, generateFuzzMatrix, shrinkFailingString, type FuzzCase } from "./matrix.ts";
import { analyzeReactComponents, type ComponentSchema } from "./prop-analyzer.ts";

export interface FuzzFinding extends Finding {
  componentName: string;
  propCase: string;
  props: Record<string, any>;
  shrunkProp?: { key: string; minimalValue: string; originalLength: number; minimalLength: number };
}

export interface FuzzComponentResult {
  component: ComponentSchema;
  casesTested: number;
  widthsTested: number[];
  findings: FuzzFinding[];
}

export interface FuzzReport {
  filePath: string;
  durationMs: number;
  components: FuzzComponentResult[];
  summary: {
    componentsTested: number;
    casesRun: number;
    errors: number;
    warnings: number;
  };
}

export interface RunFuzzOptions {
  filePath: string;
  componentName?: string;
  widths?: number[];
  cssFiles?: string[];
  maxCases?: number;
  strictA11y?: boolean;
  useDaemon?: boolean;
}

/**
 * Tier 2: Zero-fixture, TypeScript-driven React component chaos fuzzer ("QuickCheck for React").
 * Reads Props types via TypeScript Compiler API, synthesizes adversarial prop matrices,
 * mounts the real component in Chromium via Bun.build, sweeps widths, and shrinks failures!
 */
export async function runFuzz(opts: RunFuzzOptions): Promise<FuzzReport> {
  const startedAt = Date.now();
  const absFile = path.resolve(opts.filePath);
  if (!existsSync(absFile)) {
    throw new Error(`Component file not found: ${absFile}`);
  }

  let components = analyzeReactComponents(absFile);
  if (opts.componentName) {
    components = components.filter((c) => c.name === opts.componentName);
  }
  if (components.length === 0) {
    throw new Error(
      opts.componentName
        ? `No exported PascalCase React component named "${opts.componentName}" found in ${opts.filePath}.`
        : `No exported PascalCase React components found in ${opts.filePath}.`,
    );
  }

  const widths = opts.widths ?? [320, 480, 768];
  const tmpDir = path.join(os.tmpdir(), `creak-fuzz-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  mkdirSync(tmpDir, { recursive: true });

  // Auto-discover sibling styles.css / index.css if cssFiles not explicitly given
  const cssList = [...(opts.cssFiles ?? [])];
  if (cssList.length === 0) {
    const dir = path.dirname(absFile);
    for (const candidate of ["styles.css", "index.css", "globals.css", "../styles.css", "../index.css"]) {
      const full = path.resolve(dir, candidate);
      if (existsSync(full)) {
        cssList.push(full);
        break;
      }
    }
  }

  const cssContent = cssList
    .map((f) => {
      try {
        return readFileSync(f, "utf8");
      } catch {
        return "";
      }
    })
    .join("\n");

  // Build dynamic mount entry that exports all target components onto window.__creakComponents
  const importLines = components
    .map((c, idx) =>
      c.isDefaultExport
        ? `import Comp_${idx} from ${JSON.stringify(absFile)};`
        : `import { ${c.name} as Comp_${idx} } from ${JSON.stringify(absFile)};`,
    )
    .join("\n");

  const registryEntries = components
    .map((c, idx) => `${JSON.stringify(c.name)}: Comp_${idx}`)
    .join(", ");

  const entrySource = `
import React from "react";
import { createRoot } from "react-dom/client";
${importLines}

const COMPONENTS = { ${registryEntries} };
const FN_SENTINEL = ${JSON.stringify(CREAK_FN_SENTINEL)};

function hydrateProps(val) {
  if (val === FN_SENTINEL) return () => {};
  if (Array.isArray(val)) return val.map(hydrateProps);
  if (val && typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = hydrateProps(v);
    return out;
  }
  return val;
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return React.createElement("div", { "data-creak-crash": "true", style: { color: "red", padding: 12 } }, String(this.state.error));
    }
    return this.props.children;
  }
}

const container = document.getElementById("creak-root");
const root = createRoot(container);

window.__creakMount = async (compName, rawProps) => {
  const Comp = COMPONENTS[compName];
  if (!Comp) throw new Error("Unknown component: " + compName);
  const props = hydrateProps(rawProps);
  root.render(
    React.createElement(ErrorBoundary, { key: Math.random() },
      React.createElement("div", { id: "creak-stage", style: { padding: 16, width: "100%", boxSizing: "border-box" } },
        React.createElement(Comp, props)
      )
    )
  );
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const crash = document.querySelector("[data-creak-crash]");
  return crash ? { crashed: true, error: crash.textContent } : { crashed: false };
};
`;

  const entryPath = path.join(tmpDir, "entry.tsx");
  writeFileSync(entryPath, entrySource, "utf8");

  const compDir = path.dirname(absFile);
  const routerShimPath = path.join(tmpDir, "creak-router-shim.tsx");
  writeFileSync(
    routerShimPath,
    `import React from "react";
export const Link = ({ to, href, children, params, search, ...rest }: any) =>
  React.createElement("a", { href: typeof href === "string" ? href : typeof to === "string" ? to : "#", ...rest }, children);
export const useNavigate = () => () => Promise.resolve();
export const useRouter = () => ({ preloadRoute: () => Promise.resolve(), navigate: () => Promise.resolve() });
export const useLocation = () => ({ pathname: "/", search: "", hash: "" });
export const useSearch = () => ({});
export const useParams = () => ({});
export const useBlocker = () => {};
export const createFileRoute = () => (opts: any) => ({ component: opts?.component, options: opts });
export default Link;
`,
    "utf8",
  );
  const assetShimPath = path.join(tmpDir, "creak-asset-shim.ts");
  writeFileSync(assetShimPath, `export default "";\n`, "utf8");

  const built = await Bun.build({
    entrypoints: [entryPath],
    outdir: tmpDir,
    target: "browser",
    format: "esm",
    sourcemap: "inline",
    plugins: [
      {
        name: "creak-fuzz-shims",
        setup(build) {
          build.onResolve({ filter: /^react(-dom(\/client)?)?(\/jsx-(dev-)?runtime)?$/ }, (args) => {
            try {
              return { path: Bun.resolveSync(args.path, compDir) };
            } catch {
              return { path: Bun.resolveSync(args.path, process.cwd()) };
            }
          });
          // Auto-shim common React routers so app-level components mount standalone without crashing!
          build.onResolve({ filter: /^(@tanstack\/react-router|react-router-dom|next\/link|next\/navigation)$/ }, () => ({
            path: routerShimPath,
          }));
          // Auto-shim Vite ?url asset imports
          build.onResolve({ filter: /\?url$/ }, () => ({
            path: assetShimPath,
          }));
        },
      },
    ],
  });

  if (!built.success) {
    const msgs = built.logs.map((l) => l.message).join("\n");
    rmSync(tmpDir, { recursive: true, force: true });
    throw new Error(`Failed to bundle component for fuzzing:\n${msgs}`);
  }

  const jsOut = built.outputs.find((o) => o.path.endsWith(".js"));
  const bundledCssOut = built.outputs.find((o) => o.path.endsWith(".css"));
  const jsText = jsOut ? await jsOut.text() : "";
  const bundledCss = bundledCssOut ? await bundledCssOut.text() : "";

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #ffffff; color: #18181b; }
    ${cssContent}
    ${bundledCss}
  </style>
</head>
<body>
  <div id="creak-root"></div>
  <script type="module" src="/harness.js"></script>
</body>
</html>`;

  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch(req) {
      const url = new URL(req.url);
      if (url.pathname === "/harness.js") {
        return new Response(jsText, { headers: { "content-type": "text/javascript; charset=utf-8" } });
      }
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    },
  });

  const browser = await acquireBrowser({ useDaemon: opts.useDaemon ?? true });
  const client = await CdpClient.connect(browser.wsUrl);
  const page = await client.createPage();

  const componentResults: FuzzComponentResult[] = [];
  let totalCasesRun = 0;

  try {
    await page.setViewport({ width: widths[0] ?? 480, height: 700 });
    await page.navigate(`http://127.0.0.1:${server.port}/`);
    await injectCreakHelpers(page);

    for (const comp of components) {
      const matrix = generateFuzzMatrix(comp, opts.maxCases ?? 12);
      const compFindings: FuzzFinding[] = [];
      const seenCompKeys = new Set<string>();

      for (const fuzzCase of matrix) {
        totalCasesRun++;
        for (const width of widths) {
          const isMobile = width <= 420;
          await page.setViewport({ width, height: 700, mobile: isMobile, hasTouch: isMobile });

          const mountRes = await page.evaluate<{ crashed: boolean; error?: string }>(
            `window.__creakMount(${JSON.stringify(comp.name)}, ${JSON.stringify(fuzzCase.props)})`,
          );

          if (mountRes.crashed) {
            const key = `crash:${comp.name}:${fuzzCase.label}`;
            if (!seenCompKeys.has(key)) {
              seenCompKeys.add(key);
              compFindings.push({
                id: `fuzz-crash:${comp.name}@${fuzzCase.label}`,
                rule: "text-collision",
                severity: "error",
                confidence: "measured",
                conditions: ["fuzz", fuzzCase.label, `${width}px`],
                trigger: `<${comp.name} /> props=${fuzzCase.label} @ ${width}px`,
                where: {
                  selector: `#creak-stage`,
                  tag: "div",
                  source: { file: path.relative(process.cwd(), absFile), line: 1, component: comp.name },
                },
                instances: 1,
                symptom: `Component <${comp.name} /> threw a runtime render error: ${mountRes.error}`,
                cause: `Unhandled edge-case prop value in case "${fuzzCase.label}".`,
                evidence: { error: mountRes.error ?? "unknown", propCase: fuzzCase.label, widthPx: width },
                componentName: comp.name,
                propCase: fuzzCase.label,
                props: fuzzCase.props,
              });
            }
            continue;
          }

          const vpName = `${width}px`;
          const found: Finding[] = [];

          // Run fast, high-impact Tier 1 probes against the mounted component!
          found.push(
            ...(await runViewportTouchProbe(page, {
              viewportName: vpName,
              isMobile,
              strictA11y: opts.strictA11y,
              checkHorizontalOverflow: true,
              checkMobileInputZoom: isMobile,
              checkHitTarget: true,
              checkTouchHover: false,
            })),
          );
          found.push(
            ...(await runCollisionClipProbe(page, {
              viewportName: vpName,
              checkTextCollision: true,
              checkSilentTextClip: true,
            })),
          );
          found.push(
            ...(await runTypographyWrapProbe(page, {
              viewportName: vpName,
              checkUglyTextWrap: true,
              checkPluralization: true,
              checkLineHeightClip: true,
            })),
          );
          found.push(
            ...(await runTextStressProbe(page, {
              viewportName: vpName,
              checkFlexTruncate: width === widths[0],
              checkFlexSquish: width === widths[0],
              checkControlWrap: true,
            })),
          );
          found.push(
            ...(await runClippingMotionProbe(page, {
              viewportName: vpName,
              checkClippedFocus: width === widths[0],
              checkLayoutAnimation: width === widths[0] && fuzzCase.label === "baseline",
            })),
          );
          if (width === widths[0]) {
            found.push(
              ...(await runContrastProbe(page, {
                colorSchemes: ["light"],
                strictA11y: opts.strictA11y,
                checkContrast: true,
                checkFocusIndicator: fuzzCase.label === "baseline",
              })),
            );
            found.push(
              ...(await runLayoutShiftProbe(page, {
                url: `http://127.0.0.1:${server.port}/`,
                viewportName: vpName,
                checkUnsizedMedia: fuzzCase.label === "baseline",
                checkNumericJitter: fuzzCase.label === "baseline",
                checkInteractionShift: fuzzCase.label === "baseline",
                checkColdLoadShift: false,
              })),
            );
          }

          for (const f of found) {
            const dedupeKey = `${comp.name}|${f.rule}|${f.where.selector}|${f.conditions.filter((c) => !c.endsWith("px")).join(",")}`;
            if (seenCompKeys.has(dedupeKey)) continue;
            seenCompKeys.add(dedupeKey);

            // QuickCheck-style grapheme shrinking when a stressed string prop triggers overflow/wrap/clip!
            let shrunkProp: FuzzFinding["shrunkProp"];
            if (
              fuzzCase.stressedStringKey &&
              typeof fuzzCase.props[fuzzCase.stressedStringKey] === "string" &&
              (f.rule === "horizontal-overflow" || f.rule === "silent-text-clip" || f.rule === "control-text-wrap" || f.rule === "text-collision")
            ) {
              const origVal = fuzzCase.props[fuzzCase.stressedStringKey] as string;
              const minimal = await shrinkFailingString(origVal, async (cand) => {
                const nextProps = { ...fuzzCase.props, [fuzzCase.stressedStringKey!]: cand };
                await page.evaluate(
                  `window.__creakMount(${JSON.stringify(comp.name)}, ${JSON.stringify(nextProps)})`,
                );
                const recheck =
                  f.rule === "horizontal-overflow"
                    ? await runViewportTouchProbe(page, {
                        viewportName: vpName,
                        isMobile,
                        checkHorizontalOverflow: true,
                        checkMobileInputZoom: false,
                        checkHitTarget: false,
                        checkTouchHover: false,
                      })
                    : f.rule === "control-text-wrap"
                      ? await runTextStressProbe(page, {
                          viewportName: vpName,
                          checkFlexTruncate: false,
                          checkFlexSquish: false,
                          checkControlWrap: true,
                        })
                      : await runCollisionClipProbe(page, {
                          viewportName: vpName,
                          checkTextCollision: f.rule === "text-collision",
                          checkSilentTextClip: f.rule === "silent-text-clip",
                        });
                return recheck.some((r) => r.rule === f.rule);
              });
              if (minimal.length < origVal.length) {
                shrunkProp = {
                  key: fuzzCase.stressedStringKey,
                  minimalValue: minimal,
                  originalLength: origVal.length,
                  minimalLength: minimal.length,
                };
              }
            }

            compFindings.push({
              ...f,
              where: {
                ...f.where,
                source: f.where.source ?? {
                  file: path.relative(process.cwd(), absFile),
                  line: 1,
                  component: comp.name,
                },
              },
              trigger: `<${comp.name} /> [${fuzzCase.label}] @ ${width}px`,
              componentName: comp.name,
              propCase: fuzzCase.label,
              props: fuzzCase.props,
              shrunkProp,
            });
          }
        }
      }

      componentResults.push({
        component: comp,
        casesTested: matrix.length,
        widthsTested: widths,
        findings: compFindings,
      });
    }
  } finally {
    await page.close();
    client.close();
    await browser.dispose();
    server.stop(true);
    rmSync(tmpDir, { recursive: true, force: true });
  }

  const allFindings = componentResults.flatMap((r) => r.findings);
  return {
    filePath: path.relative(process.cwd(), absFile),
    durationMs: Date.now() - startedAt,
    components: componentResults,
    summary: {
      componentsTested: componentResults.length,
      casesRun: totalCasesRun,
      errors: allFindings.filter((f) => f.severity === "error").length,
      warnings: allFindings.filter((f) => f.severity === "warn").length,
    },
  };
}
