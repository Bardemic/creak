import { describe, expect, test } from "bun:test";
import { applySuppressions } from "@creak/core";
import { analyzeCssFile } from "../src/css-analyzer.ts";
import { analyzeTsxFile } from "../src/tsx-analyzer.ts";

describe("@creak/lint static TS + Tailwind + CSS analyzer", () => {
  test("catches Tailwind hover contrast flip, missing min-w-0, outline-none, transition-all, 100vh, and <16px input", () => {
    const code = `
      export function Card() {
        return (
          <div className="h-screen flex items-center gap-3">
            <div className="flex-1">
              <span className="truncate">hello@example.com</span>
            </div>
            <button className="bg-zinc-900 text-white hover:bg-zinc-100 outline-none transition-all">
              Save
            </button>
            <input type="email" className="text-sm" />
            <img src="/hero.png" />
          </div>
        );
      }
    `;

    const rules = new Set([
      "state-contrast",
      "missing-focus-indicator",
      "flex-truncate-min-w",
      "unsized-media",
      "layout-animation",
      "mobile-input-zoom",
      "viewport-100vh",
    ] as const);

    const findings = analyzeTsxFile(code, "src/Card.tsx", { enabledRules: rules as any });
    const ids = new Set(findings.map((f) => f.rule));

    expect(ids.has("state-contrast")).toBe(true);
    expect(ids.has("missing-focus-indicator")).toBe(true);
    expect(ids.has("flex-truncate-min-w")).toBe(true);
    expect(ids.has("unsized-media")).toBe(true);
    expect(ids.has("layout-animation")).toBe(true);
    expect(ids.has("mobile-input-zoom")).toBe(true);
    expect(ids.has("viewport-100vh")).toBe(true);
  });

  test("honors @creak-ignore comments in static lint", () => {
    const code = [
      "export function Demo() {",
      "  return (",
      "    <div>",
      "      {/* @creak-ignore layout-animation -- intentional smooth panel */}",
      '      <button className="transition-all">Go</button>',
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const raw = analyzeTsxFile(code, "src/Demo.tsx", {
      enabledRules: new Set(["layout-animation"]),
    });
    expect(raw).toHaveLength(1);
    const res = applySuppressions(raw, { virtualFiles: { "src/Demo.tsx": code } });
    expect(res.active).toHaveLength(0);
    expect(res.suppressed).toHaveLength(1);
  });

  test("catches CSS 100vh without dvh and layout property transitions", () => {
    const css = `
      .panel {
        height: 100vh;
        transition: width 200ms ease;
      }
      .safe-border {
        transition: border-left-color 150ms ease, background-color 150ms ease;
      }
      .btn {
        @apply bg-white dark:hover:bg-zinc-800;
      }
      @media (min-width: 640px) {
        .search input { font-size: 12px; }
      }
    `;
    const findings = analyzeCssFile(
      css,
      "src/panel.css",
      new Set(["viewport-100vh", "layout-animation", "touch-hover", "mobile-input-zoom"]),
    );
    expect(findings.map((f) => f.rule).sort()).toEqual(["layout-animation", "viewport-100vh"]);
  });

  test("spec-correct Flexbox §4.5 and ternary branch contrast isolation", () => {
    const code = `
      export function Safe({ active }: { active: boolean }) {
        return (
          <div className="flex items-center gap-2">
            <span className="truncate">Direct child with truncate is a scroll container per Flexbox 4.5</span>
            <button className={active ? "bg-blue-600 text-white" : "bg-white text-zinc-900"}>
              Tab
            </button>
          </div>
        );
      }
    `;
    const findings = analyzeTsxFile(code, "src/Safe.tsx", {
      enabledRules: new Set(["flex-truncate-min-w", "state-contrast"]),
    });
    expect(findings).toHaveLength(0);
  });

  test("minified CSS block-level viewport-100vh and progressbar transition-all exemption", () => {
    const pad = "/* " + "x".repeat(260) + " */";
    const minified = `${pad}.app{min-height:100vh;min-height:100dvh}.main{margin-left:240px;min-height:100vh}`;
    const cssFindings = analyzeCssFile(minified, "src/min.css", new Set(["viewport-100vh"]));
    expect(cssFindings).toHaveLength(1);
    expect(cssFindings[0]!.where.selector).toBe(".main");
    expect(cssFindings[0]!.symptom.length).toBeLessThan(180);

    const barTsx = `
      export function Meter({ pct }: { pct: number }) {
        return (
          <div className="h-2 w-24 overflow-hidden rounded-full">
            <div role="progressbar" className="h-full transition-all bg-sky-500" style={{ width: pct + "%" }} />
          </div>
        );
      }
    `;
    const tsxFindings = analyzeTsxFile(barTsx, "src/Meter.tsx", {
      enabledRules: new Set(["layout-animation"]),
    });
    expect(tsxFindings).toHaveLength(0);
  });

  test("catches dark-mode focus:bg-white leak and low-contrast placeholder tokens", () => {
    const code = `
      export function SearchForm() {
        return (
          <div>
            <input className="bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:bg-white dark:bg-slate-950 dark:text-slate-100" />
            <input className="bg-slate-50 text-slate-900 placeholder:text-slate-600 focus:bg-white dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-900" />
          </div>
        );
      }
    `;
    const findings = analyzeTsxFile(code, "src/SearchForm.tsx", {
      enabledRules: new Set(["state-contrast"]),
      strictA11y: true,
    });
    const conds = findings.map((f) => f.conditions.join("+")).sort();
    expect(conds).toEqual(["static+focus+dark", "static+placeholder+light"]);
  });

  test("handles dark placeholder inheritance, dark focus placeholder collapse, and dark hover text overrides", () => {
    const code = `
      export function DarkCases() {
        return (
          <div>
            <input className="bg-white dark:bg-black placeholder:text-black" />
            <input className="bg-white dark:bg-black dark:placeholder:text-white dark:focus:bg-white" />
            <button className="bg-slate-900 text-slate-100 dark:bg-slate-900 dark:text-slate-100 hover:bg-white hover:text-slate-900">Safe Hover</button>
          </div>
        );
      }
    `;
    const findings = analyzeTsxFile(code, "src/DarkCases.tsx", {
      enabledRules: new Set(["state-contrast"]),
      strictA11y: true,
    });
    expect(findings).toHaveLength(2);
    expect(findings.every((f) => f.conditions.includes("placeholder") && f.conditions.includes("dark"))).toBe(true);
  });
});
