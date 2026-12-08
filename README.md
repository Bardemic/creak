# creak

Catch broken UI before you ship.

Coding agents are great at building features, but bad at noticing unreadable contrast, clipped buttons, or broken mobile layouts. **creak** inspects your React app automatically—combining fast static TypeScript, CSS, and Tailwind analysis with a live Chrome CDP probe—and tells your agent the exact cause without flooding it with false positives.

Website: [creak.page](https://creak.page)

## Quick Start

```bash
git clone https://github.com/Bardemic/creak.git
cd creak && bun install

# Static analysis (~100ms, zero browser)
bun run creak analyze ./path/to/react-app

# Live browser probe across viewports & light/dark themes
bun run creak check http://localhost:5173 --fail-on warn

# Strict WCAG 2.1 AA + APCA accessibility check
bun run creak check http://localhost:5173 --strict-a11y --fail-on warn
```

## Controlled A/B Results (Cheap Models)

Same prompt, same model, isolated workspaces—comparing builds without `creak` vs with `creak`:

| Model | App | Without `creak` (Static / Live / Overflow widths) | With `creak` (Static / Live / Overflow widths) | Active Tokens (Ctrl → Creak) | False Positives Reported |
| --- | --- | --- | --- | --- | --- |
| Claude Haiku 5.5 | PulseCheck | `2` / `7` (3E, 4W) / `0` | **`0` / `0` / `0`** | `230k → 243k` (+5.6%) | 0 |
| Gemini 4 Hydrogen | HookForge | `21` / `43` (7E, 36W) / `0` | **`0` / `0` / `0`** | `124k → 242k` (+95%) | 0 |
| GPT-6 Luna | TickGrid | `22` / `83` (66E, 17W) / `4` | **`0` / `0` / `0`** | `57k → 184k` (+221%) | 0 |

## Eval Suites

```bash
bun run typecheck      # Strict TypeScript check across all packages
bun run test           # Unit, adversarial FP torture (37/37), recall (29/29) & live probe tests
bun run test:lab       # Live Chrome precision/recall lab (0 FP, 13/13 recall)
bun run eval:compiler  # 24-app static compiler benchmark (51/51 recall, 18/18 trap gates)
bun run eval:live      # 12-app live Chrome breakpoint-edge sweep (Before vs After)
bun run eval:ab        # 6-app controlled cheap-model A/B benchmark (Control vs Treatment)
bun run eval:all       # Full end-to-end verification suite
```

## Workspace Packages

- [`@creak/compiler`](packages/compiler) — TypeScript AST/JSX, CSS/CSS Modules, Tailwind v3/v4, and TanStack Router analyzer + breakpoint-edge harness
- [`@creak/probe`](packages/probe) — Warm Chrome CDP daemon, live state/contrast/layout probes, and counterfactual fix verification
- [`@creak/lint`](packages/lint) — Sub-second static JSX/Tailwind/CSS craft linter with `@creak-ignore` / `@creak-expect` suppressions
- [`@creak/theme`](packages/theme) — Compile-time WCAG 2.1 AA + APCA-W3 design token verifier
- [`@creak/ui`](packages/ui) — Thin React layout & navigation primitives that prevent focus-clip and squish by construction
- [`@creak/fuzz`](packages/fuzz) — TypeScript props-driven component fuzzer with grapheme shrinking
- [`@creak/vite-plugin`](packages/vite-plugin) — Zero-config Vite source attribution and suppression compiler
- [`@creak/cli`](packages/cli) — Unified CLI (`analyze`, `check`, `verify`, `lint`, `fuzz`, `rules`, `daemon`)

## License

MIT
