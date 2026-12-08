# bend

Framework-aware UI craft compiler, design-token verifier, and live Chrome CDP probe for React/TypeScript engineers and AI coding agents — built on Bun, the TypeScript Compiler API, PostCSS, and raw Chrome DevTools Protocol (CDP).

## Architecture

Bend combines **compile-time static understanding** (AST/JSX, CSS Modules, Tailwind v3/v4, TanStack Router) with **live browser verification**:

- **Compiler & Router Harness (`bend analyze <dir>`)** — Parses TSX/JSX, CSS/CSS Modules, Tailwind utilities, and TanStack Router trees in milliseconds without executing app code. Classifies dynamic `{expr}` stress slots vs static chrome, extracts exact CSS + Tailwind shape-transition widths (`bp-1 / bp / bp+1`), verifies light/dark WCAG + APCA contrast (including `.dark` overrides, `.app.dark` token scopes, icon-only 3:1 floors, and JSX-ancestry inherited backgrounds), and catches horizontal scroll focus clipping, identifier wrapping, nested interactive elements, unguarded input overlays, missing focus indicators, small targets, truncated atomic identifiers, and pluralization bugs.
- **Compile-Time Verified Tokens (`@bend/theme`)** — `defineTheme()` verifies semantic foreground/background pairs against both WCAG 2.1 AA and polarity-aware APCA-W3 in light and dark modes, suggests darkening surfaces when foregrounds are `#ffffff`, and emits `--bend-*` CSS custom properties.
- **Optional Invariant-Safe Primitives (`@bend/ui`)** — Thin React primitives (`ScrollTabs`, `Tab`, `Row`, `Cluster`, `Icon`, `FieldGrid`, `FieldRow`, `NavLink`, `ActionButton`, `Text`, `Dialog`) that prevent horizontal scroll focus clipping, icon squishing, and missing dialog focus restoration by construction.
- **Tier 1 — Live Adversarial CDP Probe (`bend check <url>` / `bend verify <id>`)** — Warm Chromium CDP daemon probing **State × Data × Time/Network × Viewport** with dual-render glyph-mask APCA contrast, collision & silent clipping checks, cold-load shift replay, React Fiber source mapping, and live counterfactual fix verification. Includes `createCdpBrowserAdapter` to drive `@bend/compiler`'s `verifyInBrowser()` over CDP without Playwright.
- **Tier 2 — TypeScript-Driven Component Fuzzer (`bend fuzz <Component.tsx>`)** — Synthesizes adversarial prop matrices from TypeScript `Props` interfaces, mounts in Chromium via `Bun.build`, sweeps widths, and shrinks failing strings via grapheme binary search.
- **Tier 3 — Static Guard (`bend lint [paths...]`)** — Sub-second static TS/JSX + Tailwind + CSS linter sharing rule IDs and `@bend-ignore` / `@bend-expect` suppressions with live checks.

## Packages

| Package | Path | Role |
| --- | --- | --- |
| `@bend/compiler` | [`packages/compiler`](packages/compiler) | AST/JSX dynamic-slot analyzer, CSS/Modules & Tailwind v3/v4 analyzer, TanStack Router discovery, Vite dev plugin, and browser harness |
| `@bend/theme` | [`packages/theme`](packages/theme) | Compile-time WCAG 2.1 AA + APCA-W3 semantic token verifier (`defineTheme`, `defaultBendTheme`, `toCssVariables`) |
| `@bend/ui` | [`packages/ui`](packages/ui) | Thin, optional, compiler-verified React UI primitives (`@bend/ui/styles.css`) |
| `@bend/core` | [`packages/core`](packages/core) | Shared rule registry, APCA/WCAG color math, suppression resolver, config loader, and report formatters |
| `@bend/probe` | [`packages/probe`](packages/probe) | Raw Chromium CDP daemon, live adversarial probes, and `createCdpBrowserAdapter` |
| `@bend/fuzz` | [`packages/fuzz`](packages/fuzz) | TypeScript prop analyzer, matrix synthesizer, grapheme shrinker, and component mount harness |
| `@bend/lint` | [`packages/lint`](packages/lint) | Fast static TS/JSX + Tailwind + CSS linter |
| `@bend/vite-plugin` | [`packages/vite-plugin`](packages/vite-plugin) | Dev-only JSX source stamper, `@bend-ignore`/`@bend-expect` compiler, Dev HUD, and `bendCompiler` re-export |
| `@bend/cli` | [`packages/cli`](packages/cli) | Unified `bend` CLI (`analyze`, `check`, `verify`, `fuzz`, `lint`, `rules`, `daemon`) |

## Quick Start

```bash
bun install

# Compiler: AST/JSX + CSS/Modules + Tailwind + TanStack Router analysis
bun run bend analyze ./path/to/app
bun run bend analyze ./path/to/app --fixtures ./bend.fixtures.ts --json

# Static lint (<100ms, no browser)
bun run bend lint examples/playground/src

# TypeScript-driven React component fuzzing + shrinking
bun run bend fuzz examples/playground/src/FuzzTargets.tsx

# Live CDP probe against a running app
bun run playground
bun run bend check http://localhost:4173 --show-suppressed
bun run bend verify <finding-id>
```

### Vite Plugin, Verified Theme & Primitives

```ts
// vite.config.ts
import { bendCompiler } from "@bend/vite-plugin";

// theme.ts — compile-time verified light/dark WCAG + APCA tokens
import { defineTheme, defaultBendTheme, toCssVariables } from "@bend/theme";

// Optional invariant-safe primitives (import "@bend/ui/styles.css")
import { ScrollTabs, Tab, FieldGrid, FieldRow, Text, Dialog } from "@bend/ui";
```

## Benchmarks & Evals

`benchmarks/` and `benchmarks-fixed/` contain 12 real React/Vite apps (Phase 1 blind builds vs Phase 2 cleaned-up builds across plain CSS, minified CSS, and Tailwind v4) used to continuously benchmark precision, recall, and speed.

```bash
# Typecheck + full unit test suite (74 tests across 10 files)
bun run typecheck
bun run test

# Visual Craft Lab precision/recall gate (0 FP, 13/13 recall)
bun run test:lab

# Static compiler benchmark across all 24 Before/After benchmark apps
bun run eval:compiler

# Live Chrome CDP sweep at compiler-discovered shape-transition widths
bun run eval:live
```

Current compiler eval (`bun run eval:compiler`):

- **100.0% static recall (`51/51`)** vs v1 `@bend/lint` across all 12 benchmark apps
- **99.5% audited precision** (`0.5%` FP rate) across the 6 lower-model benchmark apps
- **18/18 built-in precision trap gates passing** (zero backdrop scrim, icon-only, `.dark` override, `::after`, `<label>` checkbox, `"X of Y"` fraction, gradient, or `:focus-within` false positives)
- **~100ms average per benchmark app** with `8–18` CSS + Tailwind transition viewports extracted automatically

## TS-Style Suppressions

Supported across `bend check`, `bend fuzz`, and `bend lint`:

```tsx
{/* @bend-ignore state-contrast -- intentionally muted watermark */}
<span className="watermark-muted">Draft v0.1</span>

{/* @bend-ignore state-contrast@hover -- custom fade */}
{/* @bend-expect numeric-jitter -- migrating to tabular-nums */}
{/* @bend-ignore-file touch-hover -- desktop-only internal tool */}
```
