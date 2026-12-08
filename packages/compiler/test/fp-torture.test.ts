import { describe, expect, test } from "bun:test";
import {
  analyzeCSS,
  analyzeJSX,
  analyzeTailwind,
  bindingWrapFindings,
  controlSizeFindings,
  jsxProgram,
  measuredTruncation,
} from "@creak/compiler";

/**
 * Adversarial False-Positive ("Anti-Bullshit") Torture Suite.
 * Every case below represents a real, clean modern React + CSS + Tailwind pattern
 * that naive UI linters false-flag. Every single assertion MUST produce 0 findings.
 */
describe("@creak/compiler — Adversarial FP Torture Suite (30 clean patterns, 0 FPs allowed)", () => {
  test("T01–T07: backdrop scrims, stopPropagation shields, and accessible custom controls produce 0 click-semantics FPs", () => {
    const files = [
      {
        file: "src/Overlays.tsx",
        text: `
          export function Overlays({ onClose, setOpen, onAction }: any) {
            return (
              <>
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
                <div className="absolute inset-0 bg-slate-950/60" onClick={() => setOpen(false)} />
                <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" onClick={onClose}>
                  <div className="panel" onClick={(e) => e.stopPropagation()}>Dialog</div>
                </div>
                <div aria-hidden="true" className="scrim" onClick={onClose} />
                <div className="modalOverlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
                  <div role="button" tabIndex={0} onClick={onAction}>Accessible Custom</div>
                </div>
              </>
            );
          }
        `,
      },
    ];
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[0]!, [], program);
    expect(jsx.findings.filter((f) => f.code === "click-semantics")).toEqual([]);
  });

  test("T08–T13: disabled controls, ::selection, 1px hidden inputs, sr-only, <label> checkboxes, and ::after thumbs produce 0 FPs", () => {
    const files = [
      {
        file: "src/controls.module.css",
        text: `
          :root { --bg: #ffffff; --surface: #fafafa; }
          .disabledBtn:disabled { color: #a1a1aa; background: #f4f4f5; }
          .ariaDisabled[aria-disabled="true"] { color: #9ca3af; background: #ececef; }
          ::selection { color: #111827; background: #818cf8; }
          .hiddenCheck { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
          .srOnly { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
          .labeledCheck input[type="checkbox"] { width: 16px; height: 16px; }
          .toggle { width: 40px; height: 24px; }
          .toggle::after { width: 14px; height: 14px; }
          .toggle::before { width: 10px; height: 10px; }
        `,
      },
      {
        file: "src/Controls.tsx",
        text: `
          import styles from './controls.module.css';
          export function Controls() {
            return (
              <div className="bg-white dark:bg-slate-900">
                <button className={styles.disabledBtn} disabled>Disabled</button>
                <button className={styles.ariaDisabled} aria-disabled="true">Locked</button>
                <label className={styles.labeledCheck}>
                  <input type="checkbox" className="h-4 w-4 text-indigo-600" />
                  Email notifications
                </label>
                <label>
                  <input type="checkbox" className={styles.hiddenCheck} />
                  Custom tree node
                </label>
                <a href="#main" className={styles.srOnly}>Skip to main</a>
                <button className={styles.toggle} role="switch" aria-checked="true" />
              </div>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    const tw = analyzeTailwind(files);
    const all = [
      ...jsx.findings,
      ...css.findings,
      ...controlSizeFindings(css.sizedClasses, jsx.elements),
      ...tw.findings,
    ];
    expect(all).toEqual([]);
  });

  test("T14–T20: icon-only >=3:1 tiles, decorative slashes, gradients, conditional bgs, dark overrides, and passing dark badges produce 0 contrast FPs", () => {
    const files = [
      {
        file: "src/theme.css",
        text: `
          .app { --bg: #f8fafc; --surface: #ffffff; --purple-soft: #f0efff; --text: #0f172a; }
          .app.dark { --bg: #0f172a; --surface: #1e293b; --purple-soft: #302b4d; --text: #f8fafc; }
          .nav-item.active { color: #5b48d9; background: var(--purple-soft); }
          .dark .nav-item.active { color: #c4b5fd; }
          .icon-tile.blue { color: #3185b9; background: #ebf5fb; }
          .icon-tile.green { color: #248664; background: #e8f7f0; }
          .dark-kbd { color: #98a2b3; background: #181a23; }
          .avatar-chip.blue { color: #1e3a8a; background: #dbeafe; }
        `,
      },
      {
        file: "src/Banner.tsx",
        text: `
          export function Banner({ active, tone }: { active: boolean; tone: 'blue' | 'green' }) {
            return (
              <div className="app bg-white dark:bg-slate-950">
                <button className="nav-item active">Overview</button>
                <div className={\`icon-tile \${tone}\`}><svg /></div>
                <div className="avatar-chip blue">BP</div>
                <kbd className="dark-kbd">⌘K</kbd>
                <span className="text-zinc-300 dark:text-zinc-700">/</span>
                <div className="bg-gradient-to-br from-sky-500 to-indigo-600 text-white">ML</div>
                <div className="bg-linear-to-r from-emerald-600 to-teal-600 text-white">OK</div>
                <div className={active ? 'bg-sky-700' : 'bg-slate-900'}>
                  <span className="text-white">Dynamic dark card</span>
                </div>
              </div>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    const tw = analyzeTailwind(files);
    expect([...css.findings, ...tw.findings].filter((f) => f.code === "token-contrast")).toEqual([]);
  });

  test("T21–T24: focus-within composites, ::after focus rings, landmark main:focus, padded/inset/non-interactive scrollers produce 0 FPs", () => {
    const files = [
      {
        file: "src/focus.css",
        text: `
          main:focus { outline: none; }
          .pageScroll:focus { outline: none; }
          .search-field:focus-within { outline: 2px solid #2563eb; outline-offset: 2px; }
          .search-field input:focus { outline: none; }
          .search-field input:focus-visible { outline: none; }
          .edge:focus-visible { outline: none; }
          .edge:focus-visible::after { opacity: 1; }
          .padded-tabs { overflow-x: auto; padding-block: 4px; }
          .inset-table-wrap { overflow-x: auto; }
          .inset-table tbody tr:focus-visible { box-shadow: inset 0 0 0 2px #2563eb; }
          .code-box { overflow-x: auto; }
        `,
      },
      {
        file: "src/FocusClean.tsx",
        text: `
          export function FocusClean() {
            return (
              <main tabIndex={-1}>
                <div className="pageScroll" tabIndex={-1} />
                <label className="search-field"><input type="search" /></label>
                <div className="focus-within:ring-2 rounded border">
                  <input className="outline-none bg-transparent" />
                </div>
                <button className="edge">Expand</button>
                <div className="padded-tabs"><button>Tab 1</button></div>
                <div className="inset-table-wrap"><table className="inset-table"><tbody><tr tabIndex={0}><td>Row</td></tr></tbody></table></div>
                <pre className="code-box">SELECT * FROM events;</pre>
                <div className="overflow-x-auto py-1"><button>Tailwind Padded Tab</button></div>
                <div className="overflow-x-auto"><button className="focus-visible:ring-inset focus-visible:ring-2">Inset Tab</button></div>
              </main>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    const tw = analyzeTailwind(files);
    const focusAndScroll = [...css.findings, ...tw.findings].filter(
      (f) => f.code === "missing-focus-indicator" || f.code === "scroll-focus-clip",
    );
    expect(focusAndScroll).toEqual([]);
  });

  test("T25–T30: X-of-Y fractions, card teasers, titled identifiers, progressbar transition-all, static nav map, pointer-events-none icon, and cross-component white label produce 0 FPs", () => {
    const files = [
      {
        file: "src/hero.module.css",
        text: `
          :root { --bg: #f5f5f5; }
          body { background: var(--bg); }
          .whiteText { color: #ffffff; }
        `,
      },
      {
        file: "src/CleanMisc.tsx",
        text: `
          import styles from './hero.module.css';
          const NAV_ITEMS = ['Overview', 'Monitors', 'Settings'] as const;
          export function CleanMisc({ rows, total, company, user, onClear }: any) {
            return (
              <div>
                <nav>{NAV_ITEMS.map((label) => <a key={label} href="/x">{label}</a>)}</nav>
                <span>{rows.length} of {total.length} tickets</span>
                <span>{\`\${rows.length}/\${total.length} clusters active\`}</span>
                <span>{\`Showing 1-10 of \${total.length} invoices\`}</span>
                <a href="/co"><p className="line-clamp-2">{company.description}</p></a>
                <span className="truncate" title={user.email}>{user.email}</span>
                <div role="progressbar" className="h-2 transition-all" style={{ width: '60%' }} />
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 pointer-events-none" />
                  <input className="pl-9 pr-8" />
                  <button type="button" className="absolute right-2" onClick={onClear}><X className="w-4 h-4" /></button>
                </div>
                <span className={styles.whiteText}>Hero metric on parent banner</span>
              </div>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    const tw = analyzeTailwind(files);
    const wraps = bindingWrapFindings(css.wrapRules, jsx.identifiers);
    expect([...jsx.findings, ...css.findings, ...tw.findings, ...wraps]).toEqual([]);
    // Static mapped nav labels must not become dynamic stress slots
    expect(jsx.slots.filter((s) => s.expression === "label" && s.stress)).toEqual([]);
    // Card teaser must not trigger measuredTruncation
    expect(
      measuredTruncation("src/CleanMisc.tsx", 10, "desc", {
        scrollWidth: 900,
        clientWidth: 260,
        freeRowWidth: 0,
        teaser: true,
      }),
    ).toBeUndefined();
  });

  test("T31–T33: CSS Nesting Level 1 (& button:focus-visible inset, .dark { .btn { color } }) and Tailwind bare focus-visible:outline produce 0 FPs", () => {
    const files = [
      {
        file: "src/nested.css",
        text: `
          :root { --bg: #ffffff; --surface: #f8fafc; }
          .dark {
            --bg: #0f172a;
            --surface: #1e293b;
            .nested-nav { color: #e2e8f0; }
          }
          .nested-nav { color: #1e293b; background: var(--surface); }
          .nested-tabs {
            overflow-x: auto;
            & button:focus-visible { outline-offset: -2px; }
          }
        `,
      },
      {
        file: "src/Nested.tsx",
        text: `
          export function Nested() {
            return (
              <div className="nested-tabs">
                <button className="nested-nav outline-none focus-visible:outline">Home</button>
              </div>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    const tw = analyzeTailwind(files);
    expect([...jsx.findings, ...css.findings, ...tw.findings]).toEqual([]);
  });

  test("T34–T36: range slider track height, + string-concat icon classes, and >= 2 multiplied counts produce 0 FPs", () => {
    const files = [
      {
        file: "src/controls.css",
        text: `
          .queue-icon {
            color: #4f46e5;
            background: #eef2ff;
            width: 32px;
            height: 32px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
          }
          .queue-icon.teal { color: #0f766e; background: #ccfbf1; }
        `,
      },
      {
        file: "src/Controls.tsx",
        text: `
          export function Controls({ q, jobs }: { q: { color: string }; jobs: string[] }) {
            return (
              <div className="bg-white text-slate-900">
                <input
                  type="range"
                  min={1}
                  max={100}
                  className="h-2 w-full cursor-pointer rounded-lg bg-slate-200"
                />
                <span className={"queue-icon " + q.color}>
                  <svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" /></svg>
                </span>
                <p>{jobs.length * 4} attempts</p>
              </div>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    const tw = analyzeTailwind(files);
    expect([...jsx.findings, ...css.findings, ...tw.findings]).toEqual([]);
  });

  test("T37: more-specific descendant color override (.snippet .muted) prevents inherited-bg FP on base .muted", () => {
    const files = [
      {
        file: "src/code.css",
        text: `
          :root { --bg: #fafafa; --ink-muted: #52525b; --code-bg: #111114; --code-muted: #c4c4cc; }
          body { background: var(--bg); color: #09090b; }
          .snippet { background: var(--code-bg); color: #e4e4e7; }
          .muted { color: var(--ink-muted); }
          .snippet .muted { color: var(--code-muted); }
        `,
      },
      {
        file: "src/Code.tsx",
        text: `
          export function Code() {
            return (
              <div>
                <p className="muted">Caption on light background</p>
                <pre className="snippet">
                  <code><span className="muted"># comment on dark code block</span></code>
                </pre>
              </div>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    expect([...jsx.findings, ...css.findings]).toEqual([]);
  });
});
