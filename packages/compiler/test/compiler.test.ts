import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  analyzeCSS,
  analyzeJSX,
  analyzeProject,
  analyzeTailwind,
  bindingWrapFindings,
  controlSizeFindings,
  discoverRoutes,
  executionPlan,
  jsxProgram,
  measuredTruncation,
} from "@creak/compiler";

const REPO_ROOT = path.resolve(import.meta.dir, "../../..");
const BENCH_ROOT = path.join(REPO_ROOT, "benchmarks");
const FIXED_ROOT = path.join(REPO_ROOT, "benchmarks-fixed");
const SOL_BEFORE = path.join(BENCH_ROOT, "sol-data");
const SOL_AFTER = path.join(FIXED_ROOT, "sol-data");
const EXTERNAL_APP = process.env.CREAK_EXTERNAL_APP;

describe("@creak/compiler — AST/JSX, CSS, Router & v2 precision tune-ups", () => {
  test("distinguishes static literals & mapped constant nav labels from dynamic bindings", () => {
    const files = [
      {
        file: "src/Nav.tsx",
        text: `
          const LINKS = ['Jobs', 'Internships', 'Companies'] as const;
          export function Nav({ email, count }: { email: string; count: number }) {
            return (
              <nav>
                {LINKS.map((label) => <a key={label} href="/x">{label}</a>)}
                <span>{email}</span>
                <span>{count}</span>
              </nav>
            );
          }
        `,
      },
    ];
    const program = jsxProgram(files);
    const res = analyzeJSX(files[0]!, [], program);
    const stressed = res.slots.filter((s) => s.stress);
    expect(stressed.map((s) => `${s.kind}:${s.expression}`)).toEqual([
      "identifier:email",
      "count:count",
    ]);
    // Static mapped nav labels must never be marked as stress targets
    expect(res.slots.filter((s) => s.kind === "static").length).toBeGreaterThanOrEqual(1);
  });

  test("Tune-up 1: exempts modal backdrop and stopPropagation wrappers from click-semantics while catching clickable div buttons", () => {
    const files = [
      {
        file: "src/Modal.tsx",
        text: `
          export function Modal({ onClose, onNav, children }: any) {
            return (
              <div className="modalBackdrop" onClick={onClose}>
                <div className="content" onClick={(e) => e.stopPropagation()}>
                  <div className="sidebarButton" onClick={onNav}>Home</div>
                  {children}
                </div>
              </div>
            );
          }
        `,
      },
    ];
    const program = jsxProgram(files);
    const res = analyzeJSX(files[0]!, [], program);
    const clicks = res.findings.filter((f) => f.code === "click-semantics");
    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.line).toBe(6);
  });

  test("Tune-up 2 & 4: exempts :disabled/[aria-disabled='true']/::selection and calibrates APCA floor while catching real contrast failures", () => {
    const css = analyzeCSS([
      {
        file: "src/app.css",
        text: `
          :root { --primary: #f8455a; --muted: #8a8787; --bg: #ffffff; --dark-bg: #111218; --dark-muted: #98a2b3; }
          .primaryBtn { color: #ffffff; background: var(--primary); }
          .disabledBtn[aria-disabled="true"] { color: #a1a1a6; background: #ececef; }
          input:disabled { color: #a1a1aa; background: #f4f4f5; }
          ::selection { color: #111218; background: #818cf8; }
          .darkKbd { color: #98a2b3; background: #181a23; }
        `,
      },
    ]);
    const contrastFindings = css.findings.filter((f) => f.code === "token-contrast");
    expect(contrastFindings.map((f) => f.subject)).toEqual([".primaryBtn"]);
    expect(contrastFindings[0]!.tradeoffs[0]).toContain("Darken the background");
  });

  test("Tune-up 3: exempts 1px visually-hidden custom checkbox inputs from small-target while catching 20px visible buttons", () => {
    const files = [
      {
        file: "src/filters.module.css",
        text: `
          .treeInput { position: absolute; width: 1px; height: 1px; margin: 0; opacity: 0; pointer-events: none; }
          .close { width: 20px; height: 20px; }
        `,
      },
      {
        file: "src/Filters.tsx",
        text: `
          import styles from './filters.module.css';
          export function Filters() {
            return (
              <label>
                <input type="checkbox" className={styles.treeInput} />
                <button type="button" className={styles.close}>x</button>
              </label>
            );
          }
        `,
      },
    ];
    const css = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, css.classes, program);
    const small = [...css.findings.filter((f) => f.code === "small-target"), ...controlSizeFindings(css.sizedClasses, jsx.elements)];
    expect(small.map((f) => f.subject)).toEqual([".close"]);
  });

  test("catches horizontal scroll focus-clip, identifier-wrap, breakpoints, and non-prescriptive truncation", () => {
    const files = [
      {
        file: "src/styles.css",
        text: `
          @media (max-width: 599px) { .tabs { overflow-x: auto; } }
          .row-button { overflow-wrap: anywhere; }
        `,
      },
      {
        file: "src/Page.tsx",
        text: `
          export function Page({ pipeline }: { pipeline: { name: string } }) {
            return <button className="row-button">{pipeline.name}</button>;
          }
        `,
      },
    ];
    const css = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, css.classes, program);
    const wraps = bindingWrapFindings(css.wrapRules, jsx.identifiers);

    expect(css.viewports).toContain(598);
    expect(css.viewports).toContain(599);
    expect(css.viewports).toContain(600);
    expect(css.findings.some((f) => f.code === "scroll-focus-clip")).toBe(true);
    expect(wraps).toHaveLength(1);
    expect(wraps[0]!.cause).toContain("pipeline.name");

    const trunc = measuredTruncation("src/Settings.tsx", 42, "email", {
      scrollWidth: 260,
      clientWidth: 188,
      freeRowWidth: 210,
      teaser: false,
    });
    expect(trunc?.code).toBe("unused-row-width");
    expect(trunc?.tradeoffs).toHaveLength(2);
    expect(
      measuredTruncation("src/Companies.tsx", 12, "desc", {
        scrollWidth: 1500,
        clientWidth: 290,
        freeRowWidth: 0,
        teaser: true,
      }),
    ).toBeUndefined();
  });

  test("discovers routes and plans deterministic fixture matrix", () => {
    const files = [
      {
        file: "src/routeTree.gen.ts",
        text: `
          import { Route as rootRouteImport } from './routes/__root'
          import { Route as HomeRouteImport } from './routes/home'
          export interface FileRoutesByFullPath { '/home': typeof HomeRouteImport }
          declare module '@tanstack/react-router' {
            interface FileRoutesByPath {
              '/home': { id: '/home'; path: '/home'; fullPath: '/home'; preLoaderRoute: typeof HomeRouteImport; parentRoute: typeof rootRouteImport }
            }
          }
        `,
      },
      {
        file: "src/routes/__root.tsx",
        text: `export const Route = createRootRoute({ component: Root }); function Root() { return <div />; }`,
      },
      {
        file: "src/routes/home.tsx",
        text: `export const Route = createFileRoute('/home')({ component: Home }); function Home() { return <div />; }`,
      },
    ];
    const router = discoverRoutes(files);
    expect(router.routes.map((r) => r.path)).toEqual(["/home"]);
    const plan = executionPlan(
      router.routes,
      [{ name: "free", routes: ["/home"], auth: { signedIn: true }, queries: [] }],
      [320, 600, 1280],
    );
    expect(plan.cases).toHaveLength(3);
    expect(plan.missingFixtures).toHaveLength(0);
  });

  if (existsSync(SOL_BEFORE) && existsSync(SOL_AFTER)) {
    test("real Sol StrataData scan catches .settings-tabs focus-clip and After's identifier-wrap with 0 noisy APCA FPs", async () => {
      const before = await analyzeProject(SOL_BEFORE);
      const after = await analyzeProject(SOL_AFTER);

      expect(before.findings.some((f) => f.code === "scroll-focus-clip" && f.subject === ".settings-tabs")).toBe(true);
      expect(after.findings.some((f) => f.code === "scroll-focus-clip" && f.subject === ".settings-tabs")).toBe(true);
      expect(before.findings.some((f) => f.code === "identifier-wrap" && f.subject.includes(".row-button"))).toBe(false);
      expect(after.findings.some((f) => f.code === "identifier-wrap" && f.subject.includes(".row-button"))).toBe(true);
      // Tune-up 4 eliminated the 5 noisy dark-mode APCA findings on passing WCAG badges/selection!
      expect(after.findings.filter((f) => f.code === "token-contrast")).toHaveLength(0);
    });
  }

  if (EXTERNAL_APP && existsSync(EXTERNAL_APP)) {
    test("external real-world React app scan passes with 0 FPs on backdrops, disabled states, hidden inputs, and canvas fallbacks", async () => {
      const report = await analyzeProject(EXTERNAL_APP);
      expect(report.summary.jsxFiles).toBeGreaterThan(0);
      expect(report.css.viewports).toContain(320);
      expect(report.findings.some((f) => f.code === "token-contrast" && f.subject.includes("disabled"))).toBe(false);
    });
  }

  test("v2.1: exempts Tailwind fixed/absolute inset-0 & dialog backdrops while catching clickable cards", () => {
    const files = [
      {
        file: "src/Drawer.tsx",
        text: `
          export function Drawer({ onClose, onInspect, items }: any) {
            return (
              <div className="fixed inset-0 z-50 bg-slate-950/60" onClick={onClose} role="dialog" aria-modal="true">
                <div className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
                <div className="panel" onClick={(e) => e.stopPropagation()}>
                  {items.map((item: any) => (
                    <div key={item.id} onClick={() => onInspect(item)} className="cursor-pointer p-4">
                      <span>{item.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          }
        `,
      },
    ];
    const program = jsxProgram(files);
    const res = analyzeJSX(files[0]!, [], program);
    const clicks = res.findings.filter((f) => f.code === "click-semantics");
    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.line).toBe(8);
  });

  test("v2.1: applies WCAG 1.4.11 3:1 floor to icon-only containers (including compound & CSS co-occurrence) and merges .dark overrides", () => {
    const files = [
      {
        file: "src/style.css",
        text: `
          .app { --surface: #ffffff; --purple-soft: #f0efff; --text: #111111; }
          .app.dark { --surface: #191c24; --purple-soft: #302b4d; --text: #efeff5; }
          .nav-item.active { color: #6653de; background: var(--purple-soft); }
          .dark .nav-item.active { color: #b7aaff; }
          .flag-icon.blue { color: #3185b9; background: #ebf5fb; }
          .flag-icon.amber { color: #c2822d; background: #fff3e1; }
          .activity-avatar.blue { color: #3785b5; background: #eaf4fc; }
          .status-pill.paused { color: #838796; background: #f0f1f4; }
          .dark .status-pill.paused { background: #2a2d35; }
          .nav-label { color: #999dad; }
          .sidebar { background: var(--surface); }
        `,
      },
      {
        file: "src/App.tsx",
        text: `
          export function App({ f }: { f: { color: 'blue' | 'amber' } }) {
            return (
              <div className="app">
                <aside className="sidebar">
                  <span className="nav-label">MAIN</span>
                  <button className="nav-item active">Home</button>
                </aside>
                <div className={\`flag-icon \${f.color}\`}><svg /></div>
                <div className="activity-avatar blue">MC</div>
                <span className="status-pill paused">Paused</span>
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
    const tc = css.findings.filter((f) => f.code === "token-contrast");
    // .dark .nav-item.active override clears the dark FP
    expect(tc.some((f) => f.subject === ".nav-item.active" && f.cause.startsWith("dark:"))).toBe(false);
    // .flag-icon.blue (3.66:1) is icon-only (passes 3:1) even though .blue is also used on text .activity-avatar.blue!
    expect(tc.some((f) => f.subject === ".flag-icon.blue")).toBe(false);
    // .flag-icon.amber (2.94:1) fails even 3:1 icon threshold!
    expect(tc.some((f) => f.subject === ".flag-icon.amber")).toBe(true);
    // .activity-avatar.blue (3.63:1) has text "MC", so it MUST fail 4.5:1!
    expect(tc.some((f) => f.subject === ".activity-avatar.blue")).toBe(true);
    // .dark .status-pill.paused merged with base #838796 catches dark contrast failure on #2a2d35!
    expect(tc.some((f) => f.subject === ".status-pill.paused" && f.cause.startsWith("dark:"))).toBe(true);
    // Inherited-bg contrast catches .nav-label (#999dad) on ancestor .sidebar (var(--surface))!
    expect(tc.some((f) => f.subject === ".nav-label" && f.cause.includes("inherited bg"))).toBe(true);
  });

  test("v2.1: exempts ::after pseudo-elements and <label>-wrapped checkboxes from small-target and recognizes descendant inset focus", () => {
    const files = [
      {
        file: "src/styles.css",
        text: `
          .switch { width: 32px; height: 18px; }
          .switch::after { width: 12px; height: 12px; }
          .labeledRow input[type="checkbox"] { width: 16px; height: 16px; }
          .bareCell input[type="checkbox"] { width: 16px; height: 16px; }
          .table-wrap { overflow-x: auto; }
          .table tbody tr:focus-visible { box-shadow: inset 0 0 0 2px #2563eb; }
        `,
      },
      {
        file: "src/Page.tsx",
        text: `
          export function Page() {
            return (
              <div>
                <button className="switch" />
                <label className="labeledRow"><input type="checkbox" />Auto-cancel</label>
                <div className="bareCell"><input type="checkbox" aria-label="Enable" /></div>
                <div className="table-wrap"><table className="table"><tbody><tr tabIndex={0}><td>Row</td></tr></tbody></table></div>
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
    const small = css.findings.filter((f) => f.code === "small-target");
    expect(small.map((f) => f.subject)).toEqual([".switch", '.bareCell input[type="checkbox"]']);
    // .table tbody tr:focus-visible inset box-shadow protects .table-wrap!
    expect(css.findings.filter((f) => f.code === "scroll-focus-clip")).toHaveLength(0);
  });

  test("v2.1: Tailwind analyzer extracts breakpoints and catches contrast, focus, 100vh, break-all, scroll-clip, and overlay-blocks-input", () => {
    const files = [
      {
        file: "src/App.tsx",
        text: `
          export function App() {
            return (
              <div className="min-h-screen bg-white dark:bg-slate-950 md:grid lg:flex">
                <div className="bg-gradient-to-br from-sky-500 to-indigo-600 text-white">ML</div>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3" />
                  <input className="bg-slate-50 dark:bg-slate-900 dark:text-slate-100 focus:bg-white placeholder:text-slate-400 outline-none" />
                </div>
                <button className="bg-sky-600 hover:bg-sky-500 text-white transition-all">Save</button>
                <p className="break-all text-zinc-500">deployment-prod-01</p>
                <div className="overflow-x-auto"><button>Tab 1</button></div>
                <label><input type="checkbox" className="h-4 w-4" /> Wrapped</label>
                <div><input type="checkbox" className="h-4 w-4" aria-label="Bare" /></div>
              </div>
            );
          }
        `,
      },
    ];
    const tw = analyzeTailwind(files);
    expect(tw.viewports).toContain(767);
    expect(tw.viewports).toContain(768);
    expect(tw.viewports).toContain(1024);
    const codes = tw.findings.map((f) => f.code);
    expect(codes).toContain("viewport-height");
    expect(codes).toContain("missing-focus-indicator");
    expect(codes).toContain("layout-transition");
    expect(codes).toContain("identifier-wrap");
    expect(codes).toContain("scroll-focus-clip");
    expect(codes).toContain("overlay-blocks-input");
    expect(codes).toContain("small-target");
    // Only the bare checkbox triggers small-target, NOT the <label>-wrapped checkbox
    expect(tw.findings.filter((f) => f.code === "small-target")).toHaveLength(1);
    // Gradient avatar ML must NOT trigger false light contrast!
    expect(tw.findings.some((f) => f.code === "token-contrast" && f.line === 5)).toBe(false);
    // Dark focus leak + placeholder + hover:bg-sky-500 + inherited dark text-zinc-500 all caught!
    const tc = tw.findings.filter((f) => f.code === "token-contrast");
    expect(tc.some((f) => f.cause.includes("dark focus"))).toBe(true);
    expect(tc.some((f) => f.cause.includes("light placeholder"))).toBe(true);
    expect(tc.some((f) => f.cause.includes("light hover"))).toBe(true);
    expect(tc.some((f) => f.cause.includes("dark rest (inherited bg)"))).toBe(true);
  });

  test("v2.1: catches nested-interactive, truncated-identifier, and pluralization-bug (while exempting 'X of Y' fractions)", () => {
    const files = [
      {
        file: "src/View.tsx",
        text: `
          export function View({ ticket, rows, total }: any) {
            return (
              <div>
                <button><select><option>Last 30d</option></select></button>
                <span className="truncate">{ticket.customerEmail}</span>
                <span className="truncate" title={ticket.customerEmail}>{ticket.customerEmail}</span>
                <span>{ticket.messages.length} messages</span>
                <span>{rows.length} of {total.length} tickets</span>
                <span>{\`\${rows.length}/\${total.length} clusters\`}</span>
              </div>
            );
          }
        `,
      },
    ];
    const program = jsxProgram(files);
    const res = analyzeJSX(files[0]!, [], program);
    expect(res.findings.filter((f) => f.code === "nested-interactive")).toHaveLength(1);
    expect(res.findings.filter((f) => f.code === "truncated-identifier")).toHaveLength(1);
    expect(res.findings.filter((f) => f.code === "pluralization-bug")).toHaveLength(1);
    expect(res.findings.find((f) => f.code === "pluralization-bug")!.subject).toBe("ticket.messages.length messages");
  });

  if (existsSync(`${BENCH_ROOT}/hydrogen-ci`) && existsSync(`${FIXED_ROOT}/haiku-support`)) {
    test("v2.1 benchmark regression gate: 0 Tailwind backdrop FPs, full breakpoints, and clean Before->After drops", async () => {
      const hciBefore = await analyzeProject(`${BENCH_ROOT}/hydrogen-ci`);
      const hciAfter = await analyzeProject(`${FIXED_ROOT}/hydrogen-ci`);
      const hdbBefore = await analyzeProject(`${BENCH_ROOT}/hydrogen-db`);
      const hsAfter = await analyzeProject(`${FIXED_ROOT}/haiku-support`);
      const sdBefore = await analyzeProject(`${BENCH_ROOT}/sonnet-deployments`);
      const sdAfter = await analyzeProject(`${FIXED_ROOT}/sonnet-deployments`);

      // Tailwind breakpoints discovered (no longer stuck at 2!)
      expect(hciBefore.summary.viewports).toBeGreaterThanOrEqual(10);
      expect(hdbBefore.summary.viewports).toBeGreaterThanOrEqual(10);
      // Tailwind backdrop FPs eliminated (only the 1 real clickable card in PipelinesView remains)
      expect(hciBefore.findings.filter((f) => f.code === "click-semantics")).toHaveLength(1);
      expect(hdbBefore.findings.filter((f) => f.code === "click-semantics")).toHaveLength(0);
      // Before -> After clean drops
      expect(hciAfter.findings.length).toBeLessThan(hciBefore.findings.length);
      expect(sdAfter.findings.length).toBeLessThan(sdBefore.findings.length);
      // haiku-support After clears .table-wrap focus-clip + all truncated-identifier + pluralization-bug!
      expect(hsAfter.findings.some((f) => f.subject === ".table-wrap")).toBe(false);
      expect(hsAfter.findings.filter((f) => f.code === "truncated-identifier")).toHaveLength(0);
      expect(hsAfter.findings.filter((f) => f.code === "pluralization-bug")).toHaveLength(0);
    });
  }
});
