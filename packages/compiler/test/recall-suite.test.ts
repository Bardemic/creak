import { describe, expect, test } from "bun:test";
import {
  analyzeCSS,
  analyzeJSX,
  analyzeTailwind,
  bindingWrapFindings,
  controlSizeFindings,
  discoverRoutes,
  executionPlan,
  jsxProgram,
  measuredTruncation,
} from "@creak/compiler";
import { defaultCreakTheme, defineTheme } from "@creak/theme";

/**
 * Adversarial Bug-Injection Recall Suite (26 planted real UI craft bugs).
 * Every single planted bug across CSS, CSS Modules, Tailwind v4, JSX, Router,
 * and @creak/theme MUST be caught (100% recall).
 */
describe("@creak/compiler + @creak/theme — Bug-Injection Recall Suite (26/26 bugs must be caught)", () => {
  test("R01–R10: CSS & CSS Modules bugs (100vh, scroll-focus-clip, identifier-wrap, layout-transition, small-target, missing-focus, .app.dark contrast, inherited-bg contrast, merged dark override)", () => {
    const files = [
      {
        file: "src/app.css",
        text: `
          .app { --bg: #f8fafc; --surface: #ffffff; --muted: #94a3b8; }
          .app.dark { --bg: #0f172a; --surface: #1e293b; --muted: #64748b; }
          @media (max-width: 720px) { .tabs { overflow-x: auto; } }
          .shell { min-height: 100vh; }
          .sidebar { background: var(--surface); }
          .nav-label { color: #999dad; }
          .card { transition: all 200ms ease; }
          .pill-paused { color: #838796; background: #f0f1f4; }
          .dark .pill-paused { background: #2a2d35; }
          .low-icon { color: #dc904e; background: #fff4e9; }
          .row-id { overflow-wrap: anywhere; }
          .tiny-switch { height: 18px; width: 32px; }
          .bare-check input[type="checkbox"] { width: 16px; height: 16px; }
          .bad-focus:focus-visible { outline: none; }
        `,
      },
      {
        file: "src/Page.tsx",
        text: `
          export function Page({ pipeline }: { pipeline: { name: string } }) {
            return (
              <div className="app shell">
                <aside className="sidebar">
                  <span className="nav-label">MAIN</span>
                </aside>
                <div className="tabs"><button className="bad-focus">Tab</button></div>
                <div className="low-icon"><svg /></div>
                <span className="pill-paused">Paused</span>
                <button className="row-id">{pipeline.name}</button>
                <button className="tiny-switch" />
                <div className="bare-check"><input type="checkbox" aria-label="Agree" /></div>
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
    const all = [
      ...css.findings,
      ...bindingWrapFindings(css.wrapRules, jsx.identifiers),
      ...controlSizeFindings(css.sizedClasses, jsx.elements),
    ];

    expect(css.viewports).toContain(719);
    expect(css.viewports).toContain(720);
    expect(css.viewports).toContain(721);
    expect(all.some((f) => f.code === "viewport-height" && f.subject === ".shell")).toBe(true);
    expect(all.some((f) => f.code === "scroll-focus-clip" && f.subject === ".tabs")).toBe(true);
    expect(all.some((f) => f.code === "layout-transition" && f.subject === ".card")).toBe(true);
    expect(all.some((f) => f.code === "identifier-wrap" && f.subject === ".row-id")).toBe(true);
    expect(all.some((f) => f.code === "small-target" && f.subject === ".tiny-switch")).toBe(true);
    expect(all.some((f) => f.code === "small-target" && f.subject.includes("checkbox"))).toBe(true);
    expect(all.some((f) => f.code === "missing-focus-indicator" && f.subject === ".bad-focus:focus-visible")).toBe(true);
    expect(all.some((f) => f.code === "token-contrast" && f.subject === ".low-icon")).toBe(true);
    expect(all.some((f) => f.code === "token-contrast" && f.subject === ".pill-paused" && f.cause.startsWith("dark:"))).toBe(true);
    expect(all.some((f) => f.code === "token-contrast" && f.subject === ".nav-label" && f.cause.includes("inherited bg"))).toBe(true);
  });

  test("R11–R20: Tailwind v4 bugs (breakpoints, dark focus leak, light hover fail, dark hover fail, placeholder, inherited dark rest, outline-none, min-h-screen, break-all, flex-truncate-min-w, scroll-clip, bare checkbox, overlay-blocks-input)", () => {
    const files = [
      {
        file: "src/TwApp.tsx",
        text: `
          export function TwApp({ item }: { item: { title: string } }) {
            return (
              <div className="min-h-screen bg-white dark:bg-zinc-950 sm:p-4 md:grid xl:grid-cols-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3" />
                  <input className="bg-slate-50 dark:bg-slate-900 dark:text-slate-100 focus:bg-white placeholder:text-slate-400" />
                </div>
                <select className="outline-none bg-white"><option>A</option></select>
                <button className="bg-sky-600 hover:bg-sky-500 text-white">Deploy</button>
                <button className="dark:text-slate-400 dark:hover:bg-slate-700 transition-all">Filter</button>
                <dt className="text-zinc-500">Metadata</dt>
                <p className="break-all">prod-cluster-us-east-1</p>
                <div className="flex items-center">
                  <div className="flex-1"><span className="truncate">{item.title}</span></div>
                </div>
                <div className="overflow-x-auto pb-2"><button>Tab A</button></div>
                <div><input type="checkbox" className="h-4 w-4" aria-label="Bare" /></div>
              </div>
            );
          }
        `,
      },
    ];
    const tw = analyzeTailwind(files);
    expect(tw.viewports).toContain(639);
    expect(tw.viewports).toContain(768);
    expect(tw.viewports).toContain(1281);

    const has = (code: string, substr?: string) =>
      tw.findings.some((f) => f.code === code && (!substr || f.cause.includes(substr) || f.subject.includes(substr)));

    expect(has("viewport-height", "min-h-screen")).toBe(true);
    expect(has("overlay-blocks-input", "Search")).toBe(true);
    expect(has("token-contrast", "dark focus")).toBe(true);
    expect(has("token-contrast", "light placeholder")).toBe(true);
    expect(has("missing-focus-indicator", "select")).toBe(true);
    expect(has("token-contrast", "light hover")).toBe(true);
    expect(has("token-contrast", "dark hover")).toBe(true);
    expect(has("layout-transition", "transition-all")).toBe(true);
    expect(has("token-contrast", "dark rest (inherited bg)")).toBe(true);
    expect(has("identifier-wrap", "break-all")).toBe(true);
    expect(has("flex-truncate-min-w")).toBe(true);
    expect(has("scroll-focus-clip", "overflow-x-auto")).toBe(true);
    expect(has("small-target", "input")).toBe(true);
  });

  test("R21–R26: JSX semantics, placeholder links, nested-interactive, truncated-identifier, pluralization, measuredTruncation, Router missing-fixture, and @creak/theme bad coral gate", () => {
    const files = [
      {
        file: "src/Semantics.tsx",
        text: `
          export function Semantics({ ticket, onOpen }: any) {
            return (
              <div>
                <div onClick={onOpen} className="cursor-pointer p-3">Open card</div>
                <a href="https://example.com/docs">Docs</a>
                <button><select><option>7d</option></select></button>
                <span className="truncate">{ticket.customerEmail}</span>
                <span>{ticket.messages.length} messages</span>
              </div>
            );
          }
        `,
      },
      {
        file: "src/routeTree.gen.ts",
        text: `
          import { Route as rootRouteImport } from './routes/__root'
          import { Route as SettingsRouteImport } from './routes/settings'
          export interface FileRoutesByFullPath { '/settings': typeof SettingsRouteImport }
          declare module '@tanstack/react-router' {
            interface FileRoutesByPath {
              '/settings': { id: '/settings'; path: '/settings'; fullPath: '/settings'; preLoaderRoute: typeof SettingsRouteImport; parentRoute: typeof rootRouteImport }
            }
          }
        `,
      },
      {
        file: "src/routes/__root.tsx",
        text: `export const Route = createRootRoute({ component: Root }); function Root() { return <div />; }`,
      },
      {
        file: "src/routes/settings.tsx",
        text: `export const Route = createFileRoute('/settings')({ component: Settings }); function Settings() { return <div />; }`,
      },
    ];
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[0]!, [], program);
    expect(jsx.findings.some((f) => f.code === "click-semantics")).toBe(true);
    expect(jsx.findings.some((f) => f.code === "placeholder-link")).toBe(true);
    expect(jsx.findings.some((f) => f.code === "nested-interactive")).toBe(true);
    expect(jsx.findings.some((f) => f.code === "truncated-identifier")).toBe(true);
    expect(jsx.findings.some((f) => f.code === "pluralization-bug")).toBe(true);

    // Unused row width truncation
    expect(
      measuredTruncation("src/Semantics.tsx", 9, "email", {
        scrollWidth: 240,
        clientWidth: 160,
        freeRowWidth: 120,
        teaser: false,
      })?.code,
    ).toBe("unused-row-width");

    // Router detects route missing a fixture
    const router = discoverRoutes(files);
    const plan = executionPlan(router.routes, [], [320, 1280]);
    expect(plan.missingFixtures).toContain("/settings");

    // @creak/theme rejects low-contrast #f8455a coral with white text and suggests darkening bg
    expect(() =>
      defineTheme({
        name: "bad-coral",
        light: {
          ...defaultCreakTheme.light,
          accent: "#f8455a",
          inkOnAccent: "#ffffff",
        },
        dark: {
          ...defaultCreakTheme.dark,
        },
      }),
    ).toThrow(/accent|darken/i);
  });

  test("R27–R28: catches translucent low-opacity foreground text in CSS rgba() and Tailwind text-white/40", () => {
    const css = analyzeCSS([
      {
        file: "src/alpha.css",
        text: `.ghost-label { color: rgba(255, 255, 255, 0.35); background: #0f172a; }`,
      },
    ]);
    expect(css.findings.some((f) => f.code === "token-contrast" && f.subject === ".ghost-label")).toBe(true);

    const tw = analyzeTailwind([
      {
        file: "src/Alpha.tsx",
        text: `export function Alpha() { return <div className="bg-slate-900 text-white/40">Faint</div>; }`,
      },
    ]);
    expect(tw.findings.some((f) => f.code === "token-contrast")).toBe(true);
  });

  test("R29: descendant color override (.snippet .muted) still catches real low-contrast overrides", () => {
    const files = [
      {
        file: "src/code.css",
        text: `
          :root { --bg: #fafafa; --ink-muted: #52525b; --code-bg: #111114; }
          body { background: var(--bg); }
          .snippet { background: var(--code-bg); color: #e4e4e7; }
          .muted { color: var(--ink-muted); }
          .snippet .muted { color: #27272a; }
        `,
      },
      {
        file: "src/Code.tsx",
        text: `
          export function Code() {
            return (
              <pre className="snippet">
                <code><span className="muted"># unreadable dark-on-dark comment</span></code>
              </pre>
            );
          }
        `,
      },
    ];
    const pre = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, pre.classes, program);
    const css = analyzeCSS(files, { elements: jsx.elements });
    expect(css.findings.some((f) => f.code === "token-contrast" && f.subject.includes(".snippet .muted"))).toBe(true);
  });
});
