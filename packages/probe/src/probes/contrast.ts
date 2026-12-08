import {
  apcaContrast,
  compositeOver,
  formatHex,
  parseCssColor,
  relativeLuminance,
  requiredContrastThresholds,
  suggestContrastingTextHex,
  wcagContrastRatio,
  type ElementRef,
  type Finding,
  type RGBA,
} from "@creak/core";
import type { PNG } from "pngjs";
import type { PageSession } from "../cdp.ts";
import { sourceOrSelectorKey } from "../source-map.ts";

interface ContrastCandidate {
  selector: string;
  ref: ElementRef;
  instances: number;
  isInteractive: boolean;
  isDisabled: boolean;
  isFocusable: boolean;
  hasRenderedValueText: boolean;
  fontSizePx: number;
  fontWeight: number;
  textColor: string;
  textRect: { x: number; y: number; width: number; height: number };
  elRect: { x: number; y: number; width: number; height: number };
  restOutline: string;
  restBoxShadow: string;
  restBorderColor: string;
  restBg: string;
  isWrappedComposite?: boolean;
  parentRestBorderColor?: string;
  parentRestBoxShadow?: string;
  parentRestOutline?: string;
}

interface GlyphSampleResult {
  glyphPixelCount: number;
  worstBg: RGBA;
  medianBg: RGBA;
  fgColor: RGBA;
  minApcaLc: number;
  medianApcaLc: number;
  minWcag: number;
  medianWcag: number;
}

/**
 * Dual-render glyph-mask sampler:
 * Compares `normalPng` (with text rendered) against `bgOnlyPng` (with transparent text fill)
 * to locate the exact core glyph pixels and read the true composited background right behind them
 * (handles gradients, background images, backdrop-filter, and translucent surfaces accurately).
 */
function sampleGlyphContrast(
  normalPng: PNG,
  bgOnlyPng: PNG,
  computedFg: RGBA,
  opts?: { usePaintedFg?: boolean; isSvgText?: boolean },
): GlyphSampleResult | null {
  const width = Math.min(normalPng.width, bgOnlyPng.width);
  const height = Math.min(normalPng.height, bgOnlyPng.height);
  if (width < 2 || height < 2) return null;

  interface PixelDiff {
    delta: number;
    bg: RGBA;
    fgPainted: RGBA;
  }

  const diffs: PixelDiff[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const nr = normalPng.data[idx]!;
      const ng = normalPng.data[idx + 1]!;
      const nb = normalPng.data[idx + 2]!;
      const br = bgOnlyPng.data[idx]!;
      const bg = bgOnlyPng.data[idx + 1]!;
      const bb = bgOnlyPng.data[idx + 2]!;

      const delta = Math.abs(nr - br) + Math.abs(ng - bg) + Math.abs(nb - bb);
      if (delta >= 6) {
        diffs.push({
          delta,
          bg: { r: br, g: bg, b: bb, a: 1 },
          fgPainted: { r: nr, g: ng, b: nb, a: 1 },
        });
      }
    }
  }

  if (diffs.length < 4) {
    // On SVG <text>, if hiding text still produced < 4 changed pixels, skip rather than sampling glyph as bg
    if (opts?.isSvgText) return null;
    // Nearly zero pixel delta means text is effectively invisible against its background!
    // Sample the center strip of bgOnlyPng to quantify the exact contrast failure.
    const bgSamples: RGBA[] = [];
    const cy = Math.floor(height / 2);
    for (let x = Math.floor(width * 0.15); x < Math.ceil(width * 0.85); x += Math.max(1, Math.floor(width / 12))) {
      const idx = (cy * width + x) * 4;
      bgSamples.push({
        r: bgOnlyPng.data[idx]!,
        g: bgOnlyPng.data[idx + 1]!,
        b: bgOnlyPng.data[idx + 2]!,
        a: 1,
      });
    }
    if (bgSamples.length === 0) return null;
    const medianBg = bgSamples[Math.floor(bgSamples.length / 2)]!;
    const lc = Math.abs(apcaContrast(computedFg, medianBg));
    const wcag = wcagContrastRatio(computedFg, medianBg);
    return {
      glyphPixelCount: 0,
      worstBg: medianBg,
      medianBg,
      fgColor: computedFg,
      minApcaLc: lc,
      medianApcaLc: lc,
      minWcag: wcag,
      medianWcag: wcag,
    };
  }

  // Exclude soft antialiased fringe pixels by keeping the top 45% strongest-delta core glyph pixels
  diffs.sort((a, b) => b.delta - a.delta);
  const coreCount = Math.max(4, Math.floor(diffs.length * 0.45));
  const core = diffs.slice(0, coreCount);

  // Score each core pixel:
  // When no CSS filter/mix-blend-mode is active, use the exact computed foreground (already including
  // accumulated ancestor opacity) against the true composited background pixel `p.bg` — this avoids
  // DPR=1 subpixel font antialiasing blending thin 1px stems with the background!
  // When CSS filter or mix-blend-mode IS active, use the top 15% strongest-delta core painted pixels.
  const usePaintedFg = Boolean(opts?.usePaintedFg);
  const samplePool = usePaintedFg
    ? diffs.slice(0, Math.max(4, Math.floor(diffs.length * 0.15)))
    : core;

  const scored = samplePool.map((p) => {
    const fg = usePaintedFg ? p.fgPainted : computedFg;
    const lc = Math.abs(apcaContrast(fg, p.bg));
    const wcag = wcagContrastRatio(fg, p.bg);
    return { bg: p.bg, fg, lc, wcag };
  });

  scored.sort((a, b) => a.lc - b.lc);
  // 10th percentile catches half-light/half-dark gradients without single-pixel noise
  const p10 = scored[Math.floor(scored.length * 0.1)]!;
  const med = scored[Math.floor(scored.length * 0.5)]!;

  return {
    glyphPixelCount: samplePool.length,
    worstBg: p10.bg,
    medianBg: med.bg,
    fgColor: med.fg,
    minApcaLc: p10.lc,
    medianApcaLc: med.lc,
    minWcag: p10.wcag,
    medianWcag: med.wcag,
  };
}

/**
 * Computes percentage of pixels that meaningfully differ between two equal-sized PNGs.
 */
function pngDiffRatio(a: PNG, b: PNG): number {
  const width = Math.min(a.width, b.width);
  const height = Math.min(a.height, b.height);
  const total = width * height;
  if (total === 0) return 0;
  let changed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const delta =
        Math.abs(a.data[idx]! - b.data[idx]!) +
        Math.abs(a.data[idx + 1]! - b.data[idx + 1]!) +
        Math.abs(a.data[idx + 2]! - b.data[idx + 2]!);
      if (delta >= 18) changed++;
    }
  }
  return changed / total;
}

function makeFindingId(rule: string, selector: string, conditions: string[], hash: string): string {
  const shortSel = selector.replace(/\s+/g, "").slice(0, 32);
  return `${rule}:${shortSel}@${conditions.join("+")}:${hash}`;
}

export interface ContrastProbeOptions {
  colorSchemes: Array<"light" | "dark">;
  checkContrast: boolean;
  checkFocusIndicator: boolean;
  strictA11y?: boolean;
  verifyTargetId?: string;
}

type DarkModeStrategy = "class" | "app-class" | "data-theme" | "media" | "none";

interface DarkModeEnv {
  strategy: DarkModeStrategy;
  hadDarkClass: boolean;
  origDataTheme: string | null;
  appRootSelector: string | null;
  appRootHadDark: boolean;
}

/**
 * Measured dark-mode strategy detection: tests html.dark, app-root .dark (e.g. .app.dark),
 * [data-theme="dark"], and prefers-color-scheme: dark against a 40-element sample, preferring
 * strategies that actually darken the main app container background. Caches the result on
 * `window.__creakDarkModeStrategy` / `window.__creakDarkModeAppRoot` and restores original state.
 */
async function ensureDarkModeStrategy(
  page: PageSession,
  colorSchemes: Array<"light" | "dark">,
  forceDetect = false,
): Promise<DarkModeEnv> {
  const cached = await page.evaluate<{
    cachedStrategy: DarkModeStrategy | null;
    hadDarkClass: boolean;
    origDataTheme: string | null;
    appRootSelector: string | null;
    appRootHadDark: boolean;
  }>(`(() => {
    const arSel = typeof window.__creakDarkModeAppRoot === "string"
      ? window.__creakDarkModeAppRoot
      : (() => {
          const el = document.querySelector(".app") || document.querySelector("#root > div") || document.querySelector("#app > div");
          return el ? window.__creak.getSelector(el) : null;
        })();
    const appRoot = arSel ? document.querySelector(arSel) : null;
    const rawStrat = window.__creakDarkModeStrategy;
    const valid = rawStrat === "class" || rawStrat === "app-class" || rawStrat === "data-theme" || rawStrat === "media" || rawStrat === "none";
    return {
      cachedStrategy: valid ? rawStrat : null,
      hadDarkClass: document.documentElement.classList.contains("dark"),
      origDataTheme: document.documentElement.getAttribute("data-theme"),
      appRootSelector: arSel,
      appRootHadDark: appRoot ? appRoot.classList.contains("dark") : false,
    };
  })()`);

  if (!forceDetect && cached.cachedStrategy !== null) {
    return {
      strategy: cached.cachedStrategy,
      hadDarkClass: cached.hadDarkClass,
      origDataTheme: cached.origDataTheme,
      appRootSelector: cached.appRootSelector,
      appRootHadDark: cached.appRootHadDark,
    };
  }

  const samplePalette = async (): Promise<{ colors: string[]; mainBg: string }> =>
    page.evaluate<{ colors: string[]; mainBg: string }>(`(() => {
      void document.documentElement.offsetHeight;
      if (typeof document.getAnimations === "function") {
        for (const a of document.getAnimations()) { try { a.finish(); } catch {} }
      }
      const appRoot = document.querySelector(".app") || document.querySelector("#root > div") || document.querySelector("main") || document.body;
      const els = [document.documentElement, document.body, appRoot, ...Array.from(document.querySelectorAll("header, main, aside, section, button, h1, h2, p, span, a, td")).slice(0, 40)];
      const colors = els.filter(Boolean).map(el => {
        const cs = getComputedStyle(el);
        return cs.backgroundColor + "|" + cs.color;
      });
      const mainBg = appRoot ? getComputedStyle(appRoot).backgroundColor : getComputedStyle(document.body).backgroundColor;
      return { colors, mainBg };
    })()`);

  const diffCount = (a: string[], b: string[]) => {
    let n = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] !== b[i]) n++;
    }
    return n;
  };

  let darkModeStrategy: DarkModeStrategy = "none";
  if (colorSchemes.includes("dark")) {
    await page.setColorScheme("light");
    await page.evaluate(`(() => {
      document.documentElement.classList.remove("dark");
      document.documentElement.removeAttribute("data-theme");
      const ar = ${JSON.stringify(cached.appRootSelector)} ? document.querySelector(${JSON.stringify(cached.appRootSelector)}) : null;
      if (ar) ar.classList.remove("dark");
    })()`);
    const base = await samplePalette();
    const baseColors = Array.isArray(base?.colors) ? base.colors : [];
    const baseLum = (() => {
      const c = typeof base?.mainBg === "string" ? parseCssColor(base.mainBg) : null;
      return c && c.a > 0.5 ? relativeLuminance(c) : 1;
    })();
    const isDarkened = (bgStr: string | undefined) => {
      const c = typeof bgStr === "string" ? parseCssColor(bgStr) : null;
      return Boolean(c && c.a > 0.5 && relativeLuminance(c) < Math.min(0.25, baseLum - 0.25));
    };

    // Test 1: html.dark
    await page.evaluate(`document.documentElement.classList.add("dark")`);
    const tClass = await samplePalette();
    const classDiff = diffCount(baseColors, Array.isArray(tClass?.colors) ? tClass.colors : []);
    const classDarkened = isDarkened(tClass?.mainBg);
    await page.evaluate(`document.documentElement.classList.remove("dark")`);

    // Test 2: app-root .dark (e.g. <div class="app dark">)
    let appClassDiff = 0;
    let appClassDarkened = false;
    if (cached.appRootSelector) {
      await page.evaluate(`document.querySelector(${JSON.stringify(cached.appRootSelector)})?.classList.add("dark")`);
      const tApp = await samplePalette();
      appClassDiff = diffCount(baseColors, Array.isArray(tApp?.colors) ? tApp.colors : []);
      appClassDarkened = isDarkened(tApp?.mainBg);
      await page.evaluate(`document.querySelector(${JSON.stringify(cached.appRootSelector)})?.classList.remove("dark")`);
    }

    // Test 3: data-theme="dark"
    await page.evaluate(`document.documentElement.setAttribute("data-theme", "dark")`);
    const tAttr = await samplePalette();
    const attrDiff = diffCount(baseColors, Array.isArray(tAttr?.colors) ? tAttr.colors : []);
    const attrDarkened = isDarkened(tAttr?.mainBg);
    await page.evaluate(`document.documentElement.removeAttribute("data-theme")`);

    // Test 4: prefers-color-scheme: dark
    await page.setColorScheme("dark");
    const tMedia = await samplePalette();
    const mediaDiff = diffCount(baseColors, Array.isArray(tMedia?.colors) ? tMedia.colors : []);
    const mediaDarkened = isDarkened(tMedia?.mainBg);
    await page.setColorScheme("light");

    const scored = [
      { kind: "class" as const, diff: classDiff, score: classDiff + (classDarkened ? 100 : 0) },
      { kind: "app-class" as const, diff: appClassDiff, score: appClassDiff + (appClassDarkened ? 100 : 0) },
      { kind: "data-theme" as const, diff: attrDiff, score: attrDiff + (attrDarkened ? 100 : 0) },
      { kind: "media" as const, diff: mediaDiff, score: mediaDiff + (mediaDarkened ? 100 : 0) },
    ].sort((a, b) => b.score - a.score);

    if (scored[0] && scored[0].diff >= 2) {
      darkModeStrategy = scored[0].kind;
    } else {
      // Fallback for pages whose dark-mode rules only affect pseudo-states (e.g. :focus-visible)
      const cssHint = await page
        .evaluate<DarkModeStrategy>(`(() => {
          for (const sheet of Array.from(document.styleSheets)) {
            let rules;
            try { rules = sheet.cssRules; } catch { continue; }
            for (const rule of Array.from(rules || [])) {
              const sel = rule.selectorText || "";
              if (/html\\.dark|\\b\\.dark\\b/.test(sel)) return "class";
              if (/\\[data-theme\\s*=\\s*["']?dark["']?\\]/.test(sel)) return "data-theme";
            }
          }
          return "none";
        })()`)
        .catch(() => "none" as const);
      if (cssHint !== "none") darkModeStrategy = cssHint;
    }

    // Restore original theme state after detection
    await page.evaluate(`(() => {
      const html = document.documentElement;
      html.classList.toggle("dark", ${JSON.stringify(cached.hadDarkClass)});
      const ar = ${JSON.stringify(cached.appRootSelector)} ? document.querySelector(${JSON.stringify(cached.appRootSelector)}) : null;
      if (ar) ar.classList.toggle("dark", ${JSON.stringify(cached.appRootHadDark)});
      if (${JSON.stringify(cached.origDataTheme)} === null) html.removeAttribute("data-theme");
      else html.setAttribute("data-theme", ${JSON.stringify(cached.origDataTheme)});
    })()`);

    await page.evaluate(`(() => {
      window.__creakDarkModeStrategy = ${JSON.stringify(darkModeStrategy)};
      window.__creakDarkModeAppRoot = ${JSON.stringify(cached.appRootSelector)};
    })()`);
  }

  return {
    strategy: darkModeStrategy,
    hadDarkClass: cached.hadDarkClass,
    origDataTheme: cached.origDataTheme,
    appRootSelector: cached.appRootSelector,
    appRootHadDark: cached.appRootHadDark,
  };
}

export async function runContrastProbe(
  page: PageSession,
  opts: ContrastProbeOptions,
): Promise<Finding[]> {
  if (!opts.checkContrast && !opts.checkFocusIndicator) return [];

  const findings: Finding[] = [];
  const seenKeys = new Set<string>();

  // Freeze CSS transitions/animations AND pause rAF canvas loops (e.g. FlickeringGrid)
  // so dual-render pixel diffs compare identical background frames!
  await page.evaluate(`(() => {
    let style = document.getElementById("__creak-freeze-transitions");
    if (!style) {
      style = document.createElement("style");
      style.id = "__creak-freeze-transitions";
      style.textContent = "*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }";
      document.head.appendChild(style);
    }
    if (!window.__creakOrigRAF) {
      window.__creakOrigRAF = window.requestAnimationFrame.bind(window);
      window.__creakPausedRAF = [];
      window.requestAnimationFrame = (cb) => {
        window.__creakPausedRAF.push(cb);
        return 0;
      };
    }
  })()`);

  const origThemeState = await ensureDarkModeStrategy(page, opts.colorSchemes, true);
  const darkModeStrategy = origThemeState.strategy;

  const applyThemeScheme = async (scheme: "light" | "dark") => {
    await page.setColorScheme(scheme);
    await page.evaluate(`(() => {
      window.scrollTo(0, 0);
      const html = document.documentElement;
      const strategy = ${JSON.stringify(darkModeStrategy)};
      const ar = ${JSON.stringify(origThemeState.appRootSelector)} ? document.querySelector(${JSON.stringify(origThemeState.appRootSelector)}) : null;
      if (strategy === "class") {
        html.classList.toggle("dark", ${JSON.stringify(scheme === "dark")});
      } else if (strategy === "app-class") {
        if (ar) ar.classList.toggle("dark", ${JSON.stringify(scheme === "dark")});
      } else if (strategy === "data-theme") {
        if (${JSON.stringify(scheme === "dark")}) html.setAttribute("data-theme", "dark");
        else html.setAttribute("data-theme", "light");
      }
      void document.documentElement.offsetHeight;
      if (typeof document.getAnimations === "function") {
        for (const a of document.getAnimations()) { try { a.finish(); } catch {} }
      }
    })()`);
  };

  try {
    // Only test dark mode if the app actually changes colors under dark mode
    let activeSchemes = [...opts.colorSchemes];
    if (activeSchemes.includes("light") && activeSchemes.includes("dark") && darkModeStrategy === "none") {
      activeSchemes = ["light"];
    }

    for (const scheme of activeSchemes) {
      await applyThemeScheme(scheme);
      await page.waitForStableFrames();

      // Check ::placeholder contrast & dark-mode root color-scheme on this scheme
      if (opts.checkContrast) {
        findings.push(
          ...(await runPlaceholderAndColorSchemeChecks(page, {
            scheme,
            strictA11y: Boolean(opts.strictA11y),
            seenKeys,
          })),
        );
      }

      // Collect deduplicated candidate elements by walking ALL visible text nodes (covers div/dd/dt/code/time/shadcn CardTitle!)
      const candidates = await page.evaluate<ContrastCandidate[]>(`(() => {
        const B = window.__creak;
        const interactiveSel = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';
        const DECORATIVE_PUNCT = /^[\\p{P}\\p{S}\\s]+$/u;

        const all = new Set(Array.from(document.querySelectorAll(interactiveSel)));
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let tNode;
        while ((tNode = walker.nextNode())) {
          const raw = (tNode.textContent || "").trim();
          if (!raw) continue;
          const parent = tNode.parentElement;
          if (!parent || parent.tagName === "SCRIPT" || parent.tagName === "STYLE" || parent.tagName === "NOSCRIPT") continue;
          all.add(parent);
        }

        const sigMap = new Map();
        const result = [];

        for (const el of all) {
          if (!B.isVisible(el)) continue;
          if (el.closest('[aria-hidden="true"]')) continue;

          // Only inspect elements that directly contain visible text or are interactive controls
          let directText = "";
          let textRangeRect = null;
          for (const node of Array.from(el.childNodes)) {
            if (node.nodeType === 3 && node.textContent && node.textContent.trim().length > 0) {
              directText += (directText ? " " : "") + node.textContent.trim();
              if (!textRangeRect) {
                const range = document.createRange();
                range.selectNodeContents(node);
                const rects = range.getClientRects();
                for (const r of rects) {
                  if (r.width >= 3 && r.height >= 4) {
                    textRangeRect = { x: r.x, y: r.y, width: r.width, height: r.height };
                    break;
                  }
                }
              }
            }
          }

          const isInteractive = el.matches(interactiveSel);
          if (!directText && !isInteractive) continue;
          // Skip purely decorative 1-2 char punctuation/dingbat/emoji symbols ("/", "|", "✦", "★") on non-interactive elements
          if (!isInteractive && Array.from(directText).length <= 2 && DECORATIVE_PUNCT.test(directText)) continue;

          let textOwnerEl = el;
          const tagLow = el.tagName.toLowerCase();
          const isTextFormControl =
            tagLow === "select" ||
            tagLow === "textarea" ||
            (tagLow === "input" && !/^(checkbox|radio|hidden|range|color|file|submit|button|reset|image)$/i.test(el.type || "text"));
          if (!textRangeRect && isInteractive) {
            if (isTextFormControl) {
              const er = el.getBoundingClientRect();
              if (er.width >= 16 && er.height >= 12) {
                textRangeRect = { x: er.x + 4, y: er.y + 4, width: Math.max(4, er.width - 8), height: Math.max(4, er.height - 8) };
              }
            } else {
              const innerWalker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              let n;
              while ((n = innerWalker.nextNode())) {
                if (n.textContent && n.textContent.trim().length > 0) {
                  const range = document.createRange();
                  range.selectNodeContents(n);
                  const rects = range.getClientRects();
                  for (const r of rects) {
                    if (r.width >= 3 && r.height >= 4) {
                      textRangeRect = { x: r.x, y: r.y, width: r.width, height: r.height };
                      if (n.parentElement) textOwnerEl = n.parentElement;
                      break;
                    }
                  }
                  if (textRangeRect) break;
                }
              }
            }
          }
          if (!textRangeRect) continue;

          // WCAG 1.4.3 exempts inactive/disabled UI controls from contrast requirements unless strictA11y is requested
          const isDisabled = Boolean(el.disabled) || el.getAttribute("aria-disabled") === "true";
          if (isDisabled && !${JSON.stringify(Boolean(opts.strictA11y))}) continue;

          // For <input>/<textarea>, only evaluate value-text contrast when the control actually displays a value (not an empty placeholder-only field)
          const hasRenderedValueText = !isTextFormControl
            ? true
            : tagLow === "select"
              ? Boolean(el.options && el.options[el.selectedIndex] && el.options[el.selectedIndex].text.trim().length > 0)
              : String(el.value || "").trim().length > 0;

          // Do not collapse distinct form controls or controls with distinct ids/classes that may differ on :focus/:hover
          const sig = isTextFormControl
            ? "form:" + B.getSelector(el)
            : B.getStyleSignature(el) + "|" + (isInteractive ? "I|" + (el.id || "") + "|" + (typeof el.className === "string" ? el.className : "") : "T");
          if (sigMap.has(sig)) {
            sigMap.get(sig).instances++;
            continue;
          }

          const cs = getComputedStyle(textOwnerEl);
          const elCs = getComputedStyle(el);
          const er = el.getBoundingClientRect();
          const isFocusable = isInteractive && !isDisabled;

          const parentEl = el.parentElement;
          const pcs = parentEl ? getComputedStyle(parentEl) : null;
          const pr = parentEl ? parentEl.getBoundingClientRect() : null;
          const parentHasBorder = Boolean(
            pcs &&
            (parseFloat(pcs.borderTopWidth) >= 1 || parseFloat(pcs.borderBottomWidth) >= 1) &&
            pcs.borderTopStyle !== "none" &&
            pcs.borderTopColor !== "rgba(0, 0, 0, 0)" &&
            pcs.borderTopColor !== "transparent"
          );
          const isWrappedComposite = Boolean(
            isTextFormControl &&
            parentEl &&
            pr &&
            parentHasBorder &&
            parentEl.children.length >= 2 &&
            pr.height <= 64 &&
            pr.width >= er.width + 8
          );

          const item = {
            selector: B.getSelector(el),
            ref: B.getElementRef(el),
            instances: 1,
            isInteractive,
            isDisabled,
            isFocusable,
            hasRenderedValueText,
            fontSizePx: parseFloat(cs.fontSize) || 14,
            fontWeight: parseInt(cs.fontWeight, 10) || 400,
            textColor: cs.color,
            textRect: textRangeRect,
            elRect: { x: er.x, y: er.y, width: er.width, height: er.height },
            restOutline: elCs.outlineStyle + ":" + elCs.outlineWidth + ":" + elCs.outlineColor,
            restBoxShadow: elCs.boxShadow,
            restBorderColor: elCs.borderColor,
            restBg: elCs.backgroundColor,
            isWrappedComposite,
            parentRestBorderColor: pcs ? pcs.borderColor : "",
            parentRestBoxShadow: pcs ? pcs.boxShadow : "",
            parentRestOutline: pcs ? pcs.outlineStyle + ":" + pcs.outlineWidth + ":" + pcs.outlineColor : "",
          };
          sigMap.set(sig, item);
          result.push(item);
        }

        // Test ALL unique interactive controls + up to 120 distinct non-interactive text styles (covers main content, cards, tables!)
        const interactive = result.filter(r => r.isInteractive);
        const nonInteractive = result.filter(r => !r.isInteractive).slice(0, 120);
        return [...interactive, ...nonInteractive];
      })()`);

      for (const cand of candidates) {
        const nodeId = await page.queryNodeId(cand.selector);
        if (!nodeId) continue;

        // Compute document/page coordinates (since CDP captureScreenshot clip uses page coords)
        const rects = await page.evaluate<{
          textRect: { x: number; y: number; width: number; height: number };
          elRect: { x: number; y: number; width: number; height: number };
          viewportElRect: { x: number; y: number; width: number; height: number };
          docW: number;
          docH: number;
        } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(cand.selector)});
          if (!el) return null;
          let inStickyOrFixed = false;
          let anc = el;
          while (anc && anc !== document.body) {
            const pos = getComputedStyle(anc).position;
            if (pos === "sticky" || pos === "fixed") { inStickyOrFixed = true; break; }
            anc = anc.parentElement;
          }
          if (inStickyOrFixed) {
            window.scrollTo(0, 0);
          } else {
            el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
          }
          const sx = window.scrollX;
          const sy = window.scrollY;
          const er = el.getBoundingClientRect();
          let tr = er;
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            if (n.textContent && n.textContent.trim().length > 0) {
              const range = document.createRange();
              range.selectNodeContents(n);
              const r = range.getClientRects()[0];
              if (r && r.width >= 4 && r.height >= 4) {
                tr = r;
                break;
              }
            }
          }
          // Verify element text center is not occluded by a sticky/fixed header or clipped outside viewport
          const cx = tr.left + tr.width / 2;
          const cy = tr.top + tr.height / 2;
          if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) return null;
          const hit = document.elementFromPoint(cx, cy);
          if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) return null;

          return {
            textRect: { x: tr.x + sx, y: tr.y + sy, width: tr.width, height: tr.height },
            elRect: { x: er.x + sx, y: er.y + sy, width: er.width, height: er.height },
            viewportElRect: { x: er.x, y: er.y, width: er.width, height: er.height },
            docW: Math.max(document.documentElement.scrollWidth, window.innerWidth),
            docH: Math.max(document.documentElement.scrollHeight, window.innerHeight),
          };
        })()`);

        if (!rects) continue;

        const clip = clampClip(
          {
            x: rects.textRect.x - 2,
            y: rects.textRect.y - 2,
            width: Math.min(rects.textRect.width + 4, 320),
            height: Math.min(rects.textRect.height + 4, 80),
          },
          rects.docW,
          rects.docH,
        );
        if (!clip) continue;

        // States to probe for this candidate (each pseudo state isolated so hover doesn't bleed into focus/active)
        // Test pure `:focus` separately from `:focus-visible` so pointer-focus contrast bugs aren't masked by `:focus-visible` overrides!
        const states: Array<{ name: string; pseudo: string[] }> = cand.isDisabled
          ? [{ name: "disabled", pseudo: [] }]
          : cand.isInteractive
            ? [
                { name: "rest", pseudo: [] },
                { name: "hover", pseudo: ["hover"] },
                { name: "focus", pseudo: ["focus"] },
                { name: "focus-visible", pseudo: ["focus", "focus-visible"] },
                { name: "active", pseudo: ["active"] },
              ]
            : [{ name: "rest", pseudo: [] }];

        let restElPng: PNG | null = null;
        let restMinApcaLc: number | null = null;
        let restFailed = false;
        let restStyleSig = "";
        const focusClip = clampClip(
          {
            x: rects.elRect.x - 14,
            y: rects.elRect.y - 14,
            width: Math.min(rects.elRect.width + 28, 440),
            height: Math.min(rects.elRect.height + 28, 140),
          },
          rects.docW,
          rects.docH,
        );

        for (const st of states) {
          try {
            if (st.pseudo.length > 0) {
              await page.forcePseudoState(nodeId, st.pseudo);
            } else {
              await page.forcePseudoState(nodeId, []);
            }

            // Dispatch real mouse hover ONLY during "hover"; park mouse at (0,0) for all other states!
            if (st.name === "hover") {
              await page.dispatchMouseMove(
                rects.viewportElRect.x + rects.viewportElRect.width / 2,
                rects.viewportElRect.y + rects.viewportElRect.height / 2,
              );
            } else {
              await page.dispatchMouseMove(0, 0);
            }

            await page.waitFrames(1);

            // Capture resting element clip if we need to verify :focus-visible delta
            if (
              opts.checkFocusIndicator &&
              cand.isFocusable &&
              st.name === "rest" &&
              focusClip
            ) {
              restElPng = await page.captureClipPng(focusClip);
            }

            // Check missing focus indicator (also check real focus() for React Aria/Radix data-focus-visible & parent :focus-within)
            if (
              opts.checkFocusIndicator &&
              cand.isFocusable &&
              st.name === "focus-visible" &&
              restElPng &&
              focusClip
            ) {
              await page.evaluate(`(() => {
                const el = document.querySelector(${JSON.stringify(cand.selector)});
                if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
              })()`).catch(() => {});
              await page.waitFrames(1);

              const focusElPng = await page.captureClipPng(focusClip);
              const diff = pngDiffRatio(restElPng, focusElPng);
              const styleDelta = await page.evaluate<boolean>(`(() => {
                const el = document.querySelector(${JSON.stringify(cand.selector)});
                if (!el) return true;
                const cs = getComputedStyle(el);
                const curOutline = cs.outlineStyle + ":" + cs.outlineWidth + ":" + cs.outlineColor;
                const par = el.parentElement;
                const parCs = par ? getComputedStyle(par) : null;
                const parOutline = parCs ? parCs.outlineStyle + ":" + parCs.outlineWidth + ":" + parCs.outlineColor : "";
                const parentFocusWithin = Boolean(
                  par &&
                  parCs &&
                  par.matches(":focus-within") &&
                  (parCs.boxShadow !== ${JSON.stringify(cand.parentRestBoxShadow ?? "")} ||
                    parCs.borderColor !== ${JSON.stringify(cand.parentRestBorderColor ?? "")} ||
                    parOutline !== ${JSON.stringify(cand.parentRestOutline ?? "")})
                );
                const hasDataFocus =
                  el.hasAttribute("data-focus-visible") ||
                  el.hasAttribute("data-focused") ||
                  parentFocusWithin;
                return (
                  hasDataFocus ||
                  curOutline !== ${JSON.stringify(cand.restOutline)} ||
                  cs.boxShadow !== ${JSON.stringify(cand.restBoxShadow)} ||
                  cs.borderColor !== ${JSON.stringify(cand.restBorderColor)} ||
                  cs.backgroundColor !== ${JSON.stringify(cand.restBg)}
                );
              })()`);
              await page.evaluate(`(() => {
                const el = document.querySelector(${JSON.stringify(cand.selector)});
                if (el && typeof el.blur === "function") el.blur();
              })()`).catch(() => {});

              if (diff < 0.002 && !styleDelta) {
                const conds = ["focus-visible", scheme];
                const dedupeKey = `missing-focus:${sourceOrSelectorKey(cand.ref.source, cand.selector)}:${scheme}`;
                if (!seenKeys.has(dedupeKey)) {
                  seenKeys.add(dedupeKey);
                  const hash = simpleHash(dedupeKey);
                  const id = makeFindingId("missing-focus-indicator", cand.selector, conds, hash);
                  findings.push({
                    id,
                    rule: "missing-focus-indicator",
                    severity: "error",
                    confidence: "measured",
                    conditions: conds,
                    trigger: `focus-visible + ${scheme}`,
                    where: cand.ref,
                    instances: cand.instances,
                    symptom: `Interactive <${cand.ref.tag}> has zero visual change on :focus-visible (pixel delta ${(diff * 100).toFixed(2)}%).`,
                    cause: `Outline was removed or suppressed (outline-none) without adding a visible focus-visible ring, border, or background change.`,
                    evidence: {
                      pixelDeltaPct: Number((diff * 100).toFixed(3)),
                      outline: cand.restOutline,
                      boxShadow: cand.restBoxShadow,
                    },
                    fix: {
                      verified: false,
                      hint: cand.isWrappedComposite
                        ? "Do NOT add an outline directly on this inner control (it creates a box-in-box double border). Keep outline: none on the inner control and style a single focus ring on the outer composite wrapper via :focus-within (e.g. .wrapper:focus-within { border-color: ...; box-shadow: 0 0 0 3px ... })."
                        : "Add focus-visible:outline-2 focus-visible:outline-offset-2 or focus-visible:ring-2 (or for borderless inputs inside a framed <label>/wrapper, style a single :focus-within ring on the outer wrapper instead of adding an inner double outline).",
                    },
                  });
                }
              }
            }

            // Dual-render glyph-mask contrast check (skip value-text contrast on empty placeholder-only inputs)
            if (!opts.checkContrast || !cand.hasRenderedValueText) continue;

            const stateStyle = await page.evaluate<{
              color: string;
              isSvgText: boolean;
              bgColor: string;
              bgStack: string[];
              canUseMathFastPath: boolean;
              bgImage: string;
              bgClipText: boolean;
              backdropFilter: string;
              hasFilterOrBlend: boolean;
              hasDifferentChildColor: boolean;
              fontSizePx: number;
              fontWeight: number;
              effectiveOpacity: number;
            } | null>(`(() => {
              const el = document.querySelector(${JSON.stringify(cand.selector)});
              if (!el) return null;
              // If an interactive button has no direct text node (e.g. wraps an icon badge + label),
              // measure text color/size from the exact child owning the sampled glyph box!
              let textOwner = el;
              const tagLow = el.tagName.toLowerCase();
              const isNativeFormControl = tagLow === "select" || tagLow === "input" || tagLow === "textarea";
              let hasDirectTxt = false;
              for (const n of Array.from(el.childNodes)) {
                if (n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0) { hasDirectTxt = true; break; }
              }
              if (!hasDirectTxt && !isNativeFormControl) {
                const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                let tn;
                while ((tn = tw.nextNode())) {
                  if (tn.textContent && tn.textContent.trim().length > 0 && tn.parentElement) {
                    textOwner = tn.parentElement;
                    break;
                  }
                }
              }
              const cs = getComputedStyle(textOwner);
              const elCs = getComputedStyle(el);
              const isSvgText = textOwner instanceof SVGElement && (textOwner.tagName.toLowerCase() === "text" || textOwner.tagName.toLowerCase() === "tspan");
              const isOpaqueColor = (raw) => {
                if (!raw || raw === "transparent") return false;
                if (raw.startsWith("rgba(")) {
                  const parts = raw.slice(5, -1).split(",");
                  return parts.length >= 4 ? parseFloat(parts[3]) >= 0.999 : true;
                }
                if (raw.includes("/")) {
                  const alphaRaw = (raw.split("/")[1] || "1").replace(")", "").trim();
                  const a = alphaRaw.endsWith("%") ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
                  return a >= 0.999;
                }
                return raw.startsWith("rgb(") || raw.startsWith("oklch(") || raw.startsWith("oklab(") || raw.startsWith("color(") || raw.startsWith("hsl(");
              };
              let effectiveOpacity = 1;
              let hasFilterOrBlend = false;
              let hasComplexAncestorBg = false;
              let bgOccluded = false;
              const bgStack = [];
              let cur = textOwner;
              while (cur) {
                const ccs = getComputedStyle(cur);
                const parsedOp = parseFloat(ccs.opacity);
                effectiveOpacity *= Number.isNaN(parsedOp) ? 1 : parsedOp;
                if ((ccs.filter && ccs.filter !== "none") || (ccs.mixBlendMode && ccs.mixBlendMode !== "normal")) {
                  hasFilterOrBlend = true;
                }
                if (!bgOccluded) {
                  if ((ccs.backgroundImage && ccs.backgroundImage !== "none") || (ccs.backdropFilter && ccs.backdropFilter !== "none")) {
                    hasComplexAncestorBg = true;
                  }
                  if (ccs.backgroundColor && ccs.backgroundColor !== "rgba(0, 0, 0, 0)" && ccs.backgroundColor !== "transparent") {
                    bgStack.push(ccs.backgroundColor);
                    if (!hasComplexAncestorBg && isOpaqueColor(ccs.backgroundColor)) {
                      bgOccluded = true;
                    }
                  }
                }
                cur = cur.parentElement;
              }
              bgStack.reverse();
              const rect = textOwner.getBoundingClientRect();
              const hit = rect.width > 0 && rect.height > 0 ? document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) : null;
              const hitInChain = Boolean(hit && (hit === el || el.contains(hit) || hit.contains(el)));
              const bgClip = (cs.backgroundClip || cs.webkitBackgroundClip || "").toLowerCase();
              const bgClipText = bgClip.includes("text");
              let hasDifferentChildColor = false;
              for (const child of textOwner.querySelectorAll("span, strong, em, small, code")) {
                if (getComputedStyle(child).color !== cs.color) {
                  hasDifferentChildColor = true;
                  break;
                }
              }
              const textPaint = isSvgText && cs.fill && cs.fill !== "none" ? cs.fill : cs.color;
              return {
                color: textPaint,
                isSvgText,
                bgColor: textOwner === el ? elCs.backgroundColor : cs.backgroundColor,
                bgStack,
                canUseMathFastPath: !isSvgText && !hasComplexAncestorBg && !hasFilterOrBlend && !hasDifferentChildColor && effectiveOpacity >= 0.98 && hitInChain,
                bgImage: textOwner === el ? (elCs.backgroundImage || "none") : (cs.backgroundImage || "none"),
                bgClipText,
                backdropFilter: textOwner === el ? (elCs.backdropFilter || "none") : (cs.backdropFilter || "none"),
                hasFilterOrBlend,
                hasDifferentChildColor,
                fontSizePx: parseFloat(cs.fontSize) || 14,
                fontWeight: parseInt(cs.fontWeight, 10) || 400,
                effectiveOpacity,
              };
            })()`);

            if (!stateStyle) continue;
            // Skip gradient-clipped text (bg-clip-text text-transparent) whose CSS color is transparent by design
            if (stateStyle.bgClipText) continue;

            const curStyleSig = `${stateStyle.color}|${stateStyle.bgColor}|${stateStyle.bgImage}|${stateStyle.bgStack.join(",")}`;
            if (st.name === "rest") {
              restStyleSig = curStyleSig;
            } else if (restFailed && curStyleSig === restStyleSig) {
              // Skip duplicate focus-visible / active / hover reports when the state did not change colors from an already-failing rest state!
              continue;
            }

            const parsedFg = parseCssColor(stateStyle.color);
            if (!parsedFg) continue;
            const fgWithOpacity: RGBA = {
              ...parsedFg,
              a: parsedFg.a * stateStyle.effectiveOpacity,
            };

            // Fast exact mathematical path: composite ancestor solid/translucent bgStack whenever
            // there are no gradients/images/backdrop-filters/blend-modes/SVG text/overlapping siblings!
            const resolvedSolidBg = stateStyle.canUseMathFastPath
              ? compositeBgStack(stateStyle.bgStack, scheme)
              : null;

            let sample: GlyphSampleResult | null = null;
            let bgOnlyPng: PNG | null = null;

            if (resolvedSolidBg) {
              const fgComp =
                fgWithOpacity.a < 0.999
                  ? compositeOver(fgWithOpacity, resolvedSolidBg)
                  : fgWithOpacity;
              const lc = Math.abs(apcaContrast(fgComp, resolvedSolidBg));
              const wcag = wcagContrastRatio(fgComp, resolvedSolidBg);
              sample = {
                glyphPixelCount: 100,
                worstBg: resolvedSolidBg,
                medianBg: resolvedSolidBg,
                fgColor: fgComp,
                minApcaLc: lc,
                medianApcaLc: lc,
                minWcag: wcag,
                medianWcag: wcag,
              };
            } else {
              const normalPng = await page.captureClipPng(clip);

              // Temporarily hide text paint ONLY on this element (keep backgrounds/borders/shadows intact!)
              await page.evaluate(`(() => {
                const el = document.querySelector(${JSON.stringify(cand.selector)});
                if (!el) return;
                el.dataset.__creakPrevColor = el.style.getPropertyValue("color");
                el.dataset.__creakPrevFill = el.style.getPropertyValue("-webkit-text-fill-color");
                el.dataset.__creakPrevSvgFill = el.style.getPropertyValue("fill");
                el.dataset.__creakPrevShadow = el.style.getPropertyValue("text-shadow");
                el.dataset.__creakPrevSvgVis = el.style.getPropertyValue("visibility");
                el.style.setProperty("color", "transparent", "important");
                el.style.setProperty("-webkit-text-fill-color", "transparent", "important");
                if (${JSON.stringify(stateStyle.isSvgText)}) {
                  el.style.setProperty("fill", "transparent", "important");
                  el.style.setProperty("visibility", "hidden", "important");
                }
                el.style.setProperty("text-shadow", "none", "important");
                for (const child of el.querySelectorAll("span, strong, em, small, code")) {
                  child.dataset.__creakPrevFill = child.style.getPropertyValue("-webkit-text-fill-color");
                  child.style.setProperty("-webkit-text-fill-color", "transparent", "important");
                }
              })()`);

              try {
                await page.waitFrames(1);
                bgOnlyPng = await page.captureClipPng(clip);
              } finally {
                await page.evaluate(`(() => {
                  const el = document.querySelector(${JSON.stringify(cand.selector)});
                  if (!el) return;
                  const restore = (node, prop, val) => {
                    if (val) node.style.setProperty(prop, val);
                    else node.style.removeProperty(prop);
                  };
                  restore(el, "color", el.dataset.__creakPrevColor);
                  restore(el, "-webkit-text-fill-color", el.dataset.__creakPrevFill);
                  restore(el, "fill", el.dataset.__creakPrevSvgFill);
                  restore(el, "visibility", el.dataset.__creakPrevSvgVis);
                  restore(el, "text-shadow", el.dataset.__creakPrevShadow);
                  delete el.dataset.__creakPrevColor;
                  delete el.dataset.__creakPrevFill;
                  delete el.dataset.__creakPrevSvgFill;
                  delete el.dataset.__creakPrevSvgVis;
                  delete el.dataset.__creakPrevShadow;
                  for (const child of el.querySelectorAll("span, strong, em, small, code")) {
                    if ("__creakPrevFill" in child.dataset) {
                      restore(child, "-webkit-text-fill-color", child.dataset.__creakPrevFill);
                      delete child.dataset.__creakPrevFill;
                    }
                  }
                })()`);
              }

              sample = sampleGlyphContrast(normalPng, bgOnlyPng, fgWithOpacity, {
                usePaintedFg: stateStyle.hasFilterOrBlend,
                isSvgText: stateStyle.isSvgText,
              });
            }
            if (!sample) continue;

            if (st.name === "rest") {
              restMinApcaLc = sample.minApcaLc;
            }

            const thresholds = requiredContrastThresholds({
              fontSizePx: stateStyle.fontSizePx,
              fontWeight: stateStyle.fontWeight,
              disabled: st.name === "disabled",
              strictA11y: opts.strictA11y,
            });

            // Detect either genuinely unreadable contrast OR a sharp contrast collapse on :hover/:focus/:active.
            // Require BOTH APCA & WCAG to agree so brand accent links (e.g. blue-400 at 6.97:1) pass cleanly,
            // while genuinely dim text (e.g. zinc-500 on zinc-900 at 3.67:1 / Lc 27) reliably fails!
            const sharpStateDrop =
              st.name !== "rest" &&
              st.name !== "disabled" &&
              restMinApcaLc !== null &&
              restMinApcaLc - sample.minApcaLc >= 25 &&
              sample.minApcaLc < 45;

            const failed =
              sharpStateDrop ||
              (opts.strictA11y
                ? sample.minWcag < thresholds.minWcag || sample.minApcaLc < thresholds.minApcaLc
                : sample.minWcag < 3.0 ||
                  (sample.minApcaLc < thresholds.minApcaLc && sample.minWcag < thresholds.minWcag));

            if (!failed) continue;
            if (st.name === "rest") restFailed = true;

            const conds = [st.name, scheme];
            const dedupeKey = `state-contrast:${sourceOrSelectorKey(cand.ref.source, cand.selector)}:${st.name}:${scheme}`;
            if (seenKeys.has(dedupeKey)) continue;
            seenKeys.add(dedupeKey);

            // Counterfactual fix verification: test nearest passing shade of current foreground live!
            const suggestedHex = suggestContrastingTextHex(sample.medianBg, sample.fgColor, {
              minApcaLc: thresholds.minApcaLc,
              minWcag: thresholds.minWcag,
            });
            let verifiedFix = false;
            let afterLc = 0;
            let afterWcag = 0;

            try {
              const suggestedRgba = parseCssColor(suggestedHex)!;
              if (resolvedSolidBg) {
                afterLc = Math.abs(apcaContrast(suggestedRgba, resolvedSolidBg));
                afterWcag = wcagContrastRatio(suggestedRgba, resolvedSolidBg);
                verifiedFix = afterLc >= thresholds.minApcaLc || afterWcag >= thresholds.minWcag;
              } else if (bgOnlyPng) {
                const cssProp = stateStyle.isSvgText ? "fill" : "color";
                await page.evaluate(`(() => {
                  const el = document.querySelector(${JSON.stringify(cand.selector)});
                  if (!el) return;
                  el.dataset.__creakFixPrev = el.style.getPropertyValue(${JSON.stringify(cssProp)});
                  el.style.setProperty(${JSON.stringify(cssProp)}, ${JSON.stringify(suggestedHex)}, "important");
                })()`);
                await page.waitFrames(1);
                const fixedPng = await page.captureClipPng(clip);
                const afterSample = sampleGlyphContrast(fixedPng, bgOnlyPng, suggestedRgba, {
                  usePaintedFg: stateStyle.hasFilterOrBlend,
                });
                if (afterSample) {
                  afterLc = afterSample.minApcaLc;
                  afterWcag = afterSample.minWcag;
                  verifiedFix =
                    afterSample.minApcaLc >= thresholds.minApcaLc ||
                    afterSample.minWcag >= thresholds.minWcag;
                }
              }
            } finally {
              if (!resolvedSolidBg) {
                const cssProp = stateStyle.isSvgText ? "fill" : "color";
                await page.evaluate(`(() => {
                  const el = document.querySelector(${JSON.stringify(cand.selector)});
                  if (!el) return;
                  if (el.dataset.__creakFixPrev) el.style.setProperty(${JSON.stringify(cssProp)}, el.dataset.__creakFixPrev);
                  else el.style.removeProperty(${JSON.stringify(cssProp)});
                  delete el.dataset.__creakFixPrev;
                })()`);
              }
            }

            const fgHex = formatHex(sample.fgColor);
            const bgHex = formatHex(sample.worstBg);
            const stateLabel = st.name === "rest" ? "at rest" : `on :${st.name}`;
            const hash = simpleHash(dedupeKey);
            const id = makeFindingId("state-contrast", cand.selector, conds, hash);

            const hintPrefix =
              st.name === "hover"
                ? `Set hover text color (e.g. hover:text-[${suggestedHex}] / color: ${suggestedHex})`
                : st.name === "focus-visible"
                  ? `Set focus-visible text color to ${suggestedHex}`
                  : st.name === "active"
                    ? `Set active text color to ${suggestedHex}`
                    : `Change text color from ${fgHex} to ${suggestedHex}`;

            findings.push({
              id,
              rule: "state-contrast",
              severity: st.name === "disabled" ? "warn" : "error",
              confidence: "measured",
              conditions: conds,
              trigger: `${st.name} + ${scheme}`,
              where: cand.ref,
              instances: cand.instances,
              symptom: `Text "${(cand.ref.text ?? "").slice(0, 36)}" has low contrast ${stateLabel} (APCA Lc ${sample.minApcaLc.toFixed(1)}, WCAG ${sample.minWcag.toFixed(2)}:1; need Lc ≥ ${thresholds.minApcaLc}).`,
              cause: `Foreground ${fgHex} over composited background ${bgHex} ${stateLabel} (${stateStyle.fontSizePx}px/${stateStyle.fontWeight}) does not separate perceptually.`,
              evidence: {
                state: st.name,
                colorScheme: scheme,
                fg: fgHex,
                bgWorst: bgHex,
                bgMedian: formatHex(sample.medianBg),
                apcaLc: Number(sample.minApcaLc.toFixed(1)),
                requiredApcaLc: thresholds.minApcaLc,
                wcag: Number(sample.minWcag.toFixed(2)),
                requiredWcag: thresholds.minWcag,
              },
              fix: {
                verified: verifiedFix,
                hint: verifiedFix
                  ? `${hintPrefix} → Lc ${afterLc.toFixed(1)} (${afterWcag.toFixed(1)}:1)`
                  : hintPrefix,
                after: verifiedFix
                  ? { apcaLc: Number(afterLc.toFixed(1)), wcag: Number(afterWcag.toFixed(2)) }
                  : undefined,
              },
            });
          } finally {
            await page.forcePseudoState(nodeId, []);
          }
        }
      }
    }
  } finally {
    await page.setColorScheme("light");
    await page.dispatchMouseMove(0, 0);
    await page.evaluate(`(() => {
      window.scrollTo(0, 0);
      const html = document.documentElement;
      html.classList.toggle("dark", ${JSON.stringify(origThemeState.hadDarkClass)});
      const ar = ${JSON.stringify(origThemeState.appRootSelector)} ? document.querySelector(${JSON.stringify(origThemeState.appRootSelector)}) : null;
      if (ar) ar.classList.toggle("dark", ${JSON.stringify(origThemeState.appRootHadDark)});
      if (${JSON.stringify(origThemeState.origDataTheme)} === null) {
        html.removeAttribute("data-theme");
      } else {
        html.setAttribute("data-theme", ${JSON.stringify(origThemeState.origDataTheme)});
      }
      // Flush layout while transitions are still frozen so restoring light mode does not start a mid-flight fade
      void document.documentElement.offsetHeight;
      if (typeof document.getAnimations === "function") {
        for (const a of document.getAnimations()) { try { a.finish(); } catch {} }
      }
      document.getElementById("__creak-freeze-transitions")?.remove();
      if (window.__creakOrigRAF) {
        const orig = window.__creakOrigRAF;
        const queued = Array.isArray(window.__creakPausedRAF) ? window.__creakPausedRAF.slice(0, 20) : [];
        window.requestAnimationFrame = orig;
        delete window.__creakOrigRAF;
        delete window.__creakPausedRAF;
        for (const cb of queued) {
          try { orig(cb); } catch {}
        }
      }
    })()`);
  }

  return findings;
}

function clampClip(
  clip: { x: number; y: number; width: number; height: number },
  vw: number,
  vh: number,
): { x: number; y: number; width: number; height: number } | null {
  const x = Math.max(0, Math.floor(clip.x));
  const y = Math.max(0, Math.floor(clip.y));
  const maxW = vw - x;
  const maxH = vh - y;
  const width = Math.min(Math.ceil(clip.width), maxW);
  const height = Math.min(Math.ceil(clip.height), maxH);
  if (width < 4 || height < 4) return null;
  return { x, y, width, height };
}

function simpleHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function sourceOver(src: RGBA, dst: RGBA): RGBA {
  const sa = Math.max(0, Math.min(1, src.a));
  const da = Math.max(0, Math.min(1, dst.a));
  const outA = sa + da * (1 - sa);
  if (outA <= 0.0001) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (src.r * sa + dst.r * da * (1 - sa)) / outA,
    g: (src.g * sa + dst.g * da * (1 - sa)) / outA,
    b: (src.b * sa + dst.b * da * (1 - sa)) / outA,
    a: outA,
  };
}

interface PaintLayer {
  bg: string;
  opacity: number;
}

function compositeFgBgWithLayers(
  fgOwn: RGBA,
  layers: PaintLayer[],
  defaultScheme: "light" | "dark",
): { fg: RGBA; bg: RGBA } {
  const canvas: RGBA =
    defaultScheme === "dark" ? { r: 9, g: 9, b: 11, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };

  const evalGroup = (idx: number, backdrop: RGBA): { fg: RGBA; bg: RGBA } => {
    if (idx >= layers.length) {
      return {
        bg: backdrop,
        fg: sourceOver(fgOwn, backdrop),
      };
    }
    const layer = layers[idx]!;
    const bgCol = parseCssColor(layer.bg);
    const hasBg = Boolean(bgCol && bgCol.a > 0.001);
    const op = Number.isFinite(layer.opacity) ? Math.max(0, Math.min(1, layer.opacity)) : 1;
    if (op >= 0.999) {
      const nextBg = hasBg && bgCol ? sourceOver(bgCol, backdrop) : backdrop;
      return evalGroup(idx + 1, nextBg);
    }
    const groupStart: RGBA = hasBg && bgCol ? bgCol : { r: 0, g: 0, b: 0, a: 0 };
    const inner = evalGroup(idx + 1, groupStart);
    return {
      fg: sourceOver({ ...inner.fg, a: inner.fg.a * op }, backdrop),
      bg: sourceOver({ ...inner.bg, a: inner.bg.a * op }, backdrop),
    };
  };

  return evalGroup(0, canvas);
}

function compositeBgStack(bgStrings: string[], defaultScheme: "light" | "dark"): RGBA | null {
  let cur: RGBA =
    defaultScheme === "dark" ? { r: 9, g: 9, b: 11, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  // bgStrings are ordered from outermost (html/body) to innermost (element)
  for (const raw of bgStrings) {
    const parsed = parseCssColor(raw);
    if (!parsed || parsed.a <= 0.001) continue;
    cur = parsed.a >= 0.999 ? { ...parsed, a: 1 } : compositeOver(parsed, cur);
  }
  return cur;
}

function sampleCenterBgFromPng(png: PNG): RGBA | null {
  if (png.width < 2 || png.height < 2) return null;
  const cx = Math.floor(png.width / 2);
  const cy = Math.floor(png.height / 2);
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = Math.max(0, Math.min(png.width - 1, cx + dx));
      const y = Math.max(0, Math.min(png.height - 1, cy + dy));
      const idx = (y * png.width + x) * 4;
      rs.push(png.data[idx]!);
      gs.push(png.data[idx + 1]!);
      bs.push(png.data[idx + 2]!);
    }
  }
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  return { r: rs[mid]!, g: gs[mid]!, b: bs[mid]!, a: 1 };
}

async function sampleInputBgPixel(
  page: PageSession,
  selector: string,
  hideValueText = false,
): Promise<RGBA | null> {
  const geom = await page.evaluate<{
    x: number;
    y: number;
    width: number;
    height: number;
    docW: number;
    docH: number;
  } | null>(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return null;
    // Hide placeholder/value glyphs via CSS ONLY so :placeholder-shown stays true (preserving gradient rules)!
    let st = document.getElementById("__creak-ph-sample-style");
    if (!st) {
      st = document.createElement("style");
      st.id = "__creak-ph-sample-style";
      st.textContent = "[data-creak-ph-sample]::placeholder { color: transparent !important; opacity: 0 !important; } [data-creak-val-sample] { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }";
      document.head.appendChild(st);
    }
    el.setAttribute(${JSON.stringify(hideValueText ? "data-creak-val-sample" : "data-creak-ph-sample")}, "1");
    return {
      x: r.x + window.scrollX + Math.min(8, r.width * 0.2),
      y: r.y + window.scrollY + Math.min(4, r.height * 0.2),
      width: Math.max(4, Math.min(64, r.width - 16)),
      height: Math.max(4, Math.min(24, r.height - 8)),
      docW: document.documentElement.scrollWidth,
      docH: document.documentElement.scrollHeight,
    };
  })()`);
  if (!geom) return null;
  try {
    await page.waitFrames(1);
    const clip = clampClip(
      { x: geom.x, y: geom.y, width: geom.width, height: geom.height },
      geom.docW,
      geom.docH,
    );
    if (!clip) return null;
    const png = await page.captureClipPng(clip);
    return sampleCenterBgFromPng(png);
  } catch {
    return null;
  } finally {
    await page.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (el) {
        el.removeAttribute("data-creak-ph-sample");
        el.removeAttribute("data-creak-val-sample");
      }
      document.getElementById("__creak-ph-sample-style")?.remove();
    })()`).catch(() => {});
  }
}

async function runPlaceholderAndColorSchemeChecks(
  page: PageSession,
  opts: { scheme: "light" | "dark"; strictA11y: boolean; seenKeys: Set<string> },
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const data = await page.evaluate<{
    placeholders: Array<{
      selector: string;
      ref: ElementRef;
      placeholderText: string;
      phColor: string;
      phOwnOpacity: number;
      effOpacity: number;
      fontSizePx: number;
      fontWeight: number;
      layers: PaintLayer[] | null;
    }>;
    rootBgStack: string[];
    rootColorScheme: string;
    hasNativeControl: boolean;
    firstNativeRef: ElementRef | null;
  }>(`(() => {
    const B = window.__creak;
    const pickTopmostVisibleDialog = () => {
      const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"]')).filter(d => B.isVisible(d));
      if (dialogs.length === 0) return null;
      const getZ = (el) => {
        let cur = el;
        while (cur && cur !== document.documentElement) {
          const z = parseInt(getComputedStyle(cur).zIndex, 10);
          if (Number.isFinite(z)) return z;
          cur = cur.parentElement;
        }
        return 0;
      };
      let best = dialogs[0];
      let bestZ = -Infinity;
      for (const d of dialogs) {
        const z = getZ(d);
        if (z >= bestZ) { bestZ = z; best = d; }
      }
      return best;
    };
    const isOpaqueColor = (raw) => {
      if (!raw || raw === "transparent") return false;
      if (raw.startsWith("rgba(")) {
        const parts = raw.slice(5, -1).split(",");
        return parts.length >= 4 ? parseFloat(parts[3]) >= 0.999 : true;
      }
      if (raw.includes("/")) {
        const alphaRaw = (raw.split("/")[1] || "1").replace(")", "").trim();
        const a = alphaRaw.endsWith("%") ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
        return a >= 0.999;
      }
      return raw.startsWith("rgb(") || raw.startsWith("oklch(") || raw.startsWith("oklab(") || raw.startsWith("color(") || raw.startsWith("hsl(");
    };
    const collectLayers = (el) => {
      const layers = [];
      let cur = el;
      let occluded = false;
      while (cur) {
        const cs = getComputedStyle(cur);
        const parsedOp = parseFloat(cs.opacity);
        const op = Number.isFinite(parsedOp) ? parsedOp : 1;
        if (!occluded) {
          if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
          if (cs.backdropFilter && cs.backdropFilter !== "none") return null;
        }
        const bg = cs.backgroundColor || "transparent";
        layers.unshift({ bg: occluded ? "transparent" : bg, opacity: op });
        if (!occluded && isOpaqueColor(bg)) occluded = true;
        cur = cur.parentElement;
      }
      return layers;
    };
    const getEffectiveOpacity = (el) => {
      let op = 1;
      let cur = el;
      while (cur) {
        const parsed = parseFloat(getComputedStyle(cur).opacity);
        if (Number.isFinite(parsed)) op *= parsed;
        cur = cur.parentElement;
      }
      return op;
    };

    const placeholders = [];
    const scopeRoot = pickTopmostVisibleDialog() || document;
    const fields = Array.from(scopeRoot.querySelectorAll('input[placeholder], textarea[placeholder]'));
    for (const el of fields) {
      if (!B.isVisible(el)) continue;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
      // Only check placeholders the browser actually renders (:placeholder-shown)
      try {
        if (!el.matches(":placeholder-shown")) continue;
      } catch {
        if ("value" in el && String(el.value || "").length > 0) continue;
      }
      const phText = (el.getAttribute("placeholder") || "").trim();
      if (phText.length < 2) continue;
      const layers = collectLayers(el);
      const phCs = getComputedStyle(el, "::placeholder");
      const elCs = getComputedStyle(el);
      if (!phCs || !phCs.color) continue;
      const parsedRestOp = parseFloat(phCs.opacity);
      const phOwnOpacity = Number.isFinite(parsedRestOp) ? parsedRestOp : 1;
      const phFontSize = parseFloat(phCs.fontSize) || parseFloat(elCs.fontSize) || 14;
      const phFontWeight = parseInt(phCs.fontWeight, 10) || parseInt(elCs.fontWeight, 10) || 400;

      placeholders.push({
        selector: B.getSelector(el),
        ref: B.getElementRef(el),
        placeholderText: phText.slice(0, 36),
        phColor: phCs.color,
        phOwnOpacity,
        effOpacity: getEffectiveOpacity(el),
        fontSizePx: phFontSize,
        fontWeight: phFontWeight,
        layers,
      });
      if (placeholders.length >= 25) break;
    }

    const rootBgStack = [];
    const htmlCs = getComputedStyle(document.documentElement);
    const bodyCs = getComputedStyle(document.body);
    if (htmlCs.backgroundColor) rootBgStack.push(htmlCs.backgroundColor);
    if (bodyCs.backgroundColor) rootBgStack.push(bodyCs.backgroundColor);

    const nativeControls = Array.from(document.querySelectorAll('select, input:not([type="hidden"]), textarea')).filter(el => B.isVisible(el));
    const combinedScheme = ((htmlCs.colorScheme || "") + " " + (bodyCs.colorScheme || "")).trim() || "normal";
    return {
      placeholders,
      rootBgStack,
      rootColorScheme: combinedScheme,
      hasNativeControl: nativeControls.length > 0,
      firstNativeRef: nativeControls[0] ? B.getElementRef(nativeControls[0]) : null,
    };
  })()`);

  // 1. Check ::placeholder contrast at rest and on :focus (scaled by ::placeholder's own font size/weight)
  const evalPlaceholder = async (
    ph: (typeof data.placeholders)[number],
    state: "rest" | "focus",
    color: string,
    ownOpacity: number,
    effOpacity: number,
    fontSizePx: number,
    fontWeight: number,
    layers: PaintLayer[] | null,
  ): Promise<boolean> => {
    const fgRaw = parseCssColor(color);
    if (!fgRaw) return false;
    let fgComp: RGBA;
    let bg: RGBA;
    if (layers) {
      const fgOwn: RGBA = { ...fgRaw, a: Math.max(0, Math.min(1, fgRaw.a * ownOpacity)) };
      const res = compositeFgBgWithLayers(fgOwn, layers, opts.scheme);
      fgComp = res.fg;
      bg = res.bg;
    } else {
      const sampledBg = await sampleInputBgPixel(page, ph.selector, false);
      if (!sampledBg) return false;
      const fg: RGBA = { ...fgRaw, a: Math.max(0, Math.min(1, fgRaw.a * ownOpacity * effOpacity)) };
      fgComp = fg.a < 0.999 ? compositeOver(fg, sampledBg) : fg;
      bg = sampledBg;
    }
    const lc = Math.abs(apcaContrast(fgComp, bg));
    const wcag = wcagContrastRatio(fgComp, bg);
    const isLarge = fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
    const minWcag = opts.strictA11y ? (isLarge ? 3.0 : 4.5) : 3.0;
    const minLc = opts.strictA11y ? 45 : 35;
    const failed = opts.strictA11y
      ? wcag < minWcag || lc < minLc
      : wcag < 3.0 || (lc < minLc && wcag < minWcag);
    if (failed) {
      const dedupeKey = `state-contrast:placeholder:${sourceOrSelectorKey(ph.ref.source, ph.selector)}:${opts.scheme}`;
      if (opts.seenKeys.has(dedupeKey)) return true;
      opts.seenKeys.add(dedupeKey);
      const suggestedHex = suggestContrastingTextHex(bg, fgComp, { minApcaLc: minLc, minWcag });
      const hash = simpleHash(dedupeKey);
      const conds = state === "focus" ? ["placeholder", "focus", opts.scheme] : ["placeholder", opts.scheme];
      findings.push({
        id: makeFindingId("state-contrast", ph.selector, conds, hash),
        rule: "state-contrast",
        severity: "warn",
        confidence: "measured",
        conditions: conds,
        trigger: state === "focus" ? `placeholder:focus + ${opts.scheme}` : `placeholder + ${opts.scheme}`,
        where: ph.ref,
        instances: 1,
        symptom: `Placeholder "${ph.placeholderText}" has low contrast${state === "focus" ? " on :focus" : ""} (APCA Lc ${lc.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1; need ${opts.strictA11y ? `WCAG ≥ ${minWcag}:1` : `WCAG ≥ 3.0:1`}).`,
        cause: `::placeholder color ${formatHex(fgComp)} over ${formatHex(bg)} (${fontSizePx}px) is too faint to read.`,
        evidence: {
          state: state === "focus" ? "placeholder:focus" : "placeholder",
          colorScheme: opts.scheme,
          fg: formatHex(fgComp),
          bg: formatHex(bg),
          apcaLc: Number(lc.toFixed(1)),
          wcag: Number(wcag.toFixed(2)),
        },
        fix: {
          verified: false,
          hint: `Set placeholder color to ${suggestedHex} (e.g. ${opts.scheme === "dark" ? "dark:placeholder:text-zinc-400" : "placeholder:text-zinc-500"}).`,
        },
      });
      return true;
    }
    return false;
  };

  for (const ph of data.placeholders) {
    if (await evalPlaceholder(ph, "rest", ph.phColor, ph.phOwnOpacity, ph.effOpacity, ph.fontSizePx, ph.fontWeight, ph.layers)) continue;
    const nodeId = await page.queryNodeId(ph.selector).catch(() => null);
    if (!nodeId) continue;
    for (const pseudo of [["focus"], ["focus", "focus-visible"]]) {
      try {
        await page.forcePseudoState(nodeId, pseudo);
        const focusSample = await page.evaluate<{
          phColor: string;
          phOwnOpacity: number;
          effOpacity: number;
          fontSizePx: number;
          fontWeight: number;
          layers: PaintLayer[] | null;
        } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(ph.selector)});
          if (!el) return null;
          try { if (!el.matches(":placeholder-shown")) return null; } catch {}
          const isOpaqueColor = (raw) => {
            if (!raw || raw === "transparent") return false;
            if (raw.startsWith("rgba(")) {
              const parts = raw.slice(5, -1).split(",");
              return parts.length >= 4 ? parseFloat(parts[3]) >= 0.999 : true;
            }
            if (raw.includes("/")) {
              const alphaRaw = (raw.split("/")[1] || "1").replace(")", "").trim();
              const a = alphaRaw.endsWith("%") ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
              return a >= 0.999;
            }
            return raw.startsWith("rgb(") || raw.startsWith("oklch(") || raw.startsWith("oklab(") || raw.startsWith("color(") || raw.startsWith("hsl(");
          };
          const collectLayers = (node) => {
            const layers = [];
            let cur = node;
            let occluded = false;
            while (cur) {
              const cs = getComputedStyle(cur);
              const parsedOp = parseFloat(cs.opacity);
              const op = Number.isFinite(parsedOp) ? parsedOp : 1;
              if (!occluded) {
                if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
                if (cs.backdropFilter && cs.backdropFilter !== "none") return null;
              }
              const bg = cs.backgroundColor || "transparent";
              layers.unshift({ bg: occluded ? "transparent" : bg, opacity: op });
              if (!occluded && isOpaqueColor(bg)) occluded = true;
              cur = cur.parentElement;
            }
            return layers;
          };
          let effOp = 1;
          let anc = el;
          while (anc) {
            const p = parseFloat(getComputedStyle(anc).opacity);
            if (Number.isFinite(p)) effOp *= p;
            anc = anc.parentElement;
          }
          const phCs = getComputedStyle(el, "::placeholder");
          const elCs = getComputedStyle(el);
          if (!phCs || !phCs.color) return null;
          const parsedOp = parseFloat(phCs.opacity);
          return {
            phColor: phCs.color,
            phOwnOpacity: Number.isFinite(parsedOp) ? parsedOp : 1,
            effOpacity: effOp,
            fontSizePx: parseFloat(phCs.fontSize) || parseFloat(elCs.fontSize) || 14,
            fontWeight: parseInt(phCs.fontWeight, 10) || parseInt(elCs.fontWeight, 10) || 400,
            layers: collectLayers(el),
          };
        })()`);
        if (
          focusSample &&
          (await evalPlaceholder(
            ph,
            "focus",
            focusSample.phColor,
            focusSample.phOwnOpacity,
            focusSample.effOpacity,
            focusSample.fontSizePx,
            focusSample.fontWeight,
            focusSample.layers,
          ))
        ) {
          break;
        }
      } finally {
        await page.forcePseudoState(nodeId, []).catch(() => {});
      }
    }
  }

  // 2. Check missing `color-scheme: dark` on dark-themed pages with native form controls
  if (opts.scheme === "dark" && data.hasNativeControl && data.firstNativeRef) {
    const rootBg = compositeBgStack(data.rootBgStack, "light");
    if (rootBg && relativeLuminance(rootBg) < 0.12 && !/\bdark\b/i.test(data.rootColorScheme)) {
      const dedupeKey = `state-contrast:color-scheme-dark`;
      if (!opts.seenKeys.has(dedupeKey)) {
        opts.seenKeys.add(dedupeKey);
        const hash = simpleHash(dedupeKey);
        findings.push({
          id: makeFindingId("state-contrast", "html", ["color-scheme", "dark"], hash),
          rule: "state-contrast",
          severity: "warn",
          confidence: "measured",
          conditions: ["color-scheme", "dark"],
          trigger: "dark mode root color-scheme",
          where: data.firstNativeRef,
          instances: 1,
          symptom: `Dark-mode page lacks CSS color-scheme: dark on <html> (computed: "${data.rootColorScheme}"), leaving native <select> menus and scrollbars bright light.`,
          cause: "Browser renders native form popups and scrollbars in light chrome unless color-scheme: dark is declared in dark mode.",
          evidence: {
            computedColorScheme: data.rootColorScheme,
            pageBackground: formatHex(rootBg),
          },
          fix: {
            verified: false,
            hint: "Add color-scheme: dark to html.dark / [data-theme='dark'] (or dark:[color-scheme:dark]).",
          },
        });
      }
    }
  }

  return findings;
}

/**
 * Fast DOM-composited rest-state contrast & placeholder check used by state-crawl
 * across secondary views and opened dialogs (catches dark-mode muted text & placeholders
 * in tabs/modals without re-running full screenshot hover loops).
 */
export async function runRestContrastQuickProbe(
  page: PageSession,
  opts: { colorSchemes: Array<"light" | "dark">; strictA11y?: boolean },
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const seenKeys = new Set<string>();

  const env = await ensureDarkModeStrategy(page, opts.colorSchemes);

  const activeSchemes =
    env.strategy === "none" ? opts.colorSchemes.filter((s) => s === "light") : opts.colorSchemes;
  if (activeSchemes.length === 0) return findings;

  try {
    // Freeze CSS transitions/animations so toggling light/dark does not sample mid-transition colors
    await page.evaluate(`(() => {
      let style = document.getElementById("__creak-freeze-transitions");
      if (!style) {
        style = document.createElement("style");
        style.id = "__creak-freeze-transitions";
        style.textContent = "*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }";
        document.head.appendChild(style);
      }
    })()`);

    for (const scheme of activeSchemes) {
      await page.setColorScheme(scheme);
      await page.evaluate(`(() => {
        const html = document.documentElement;
        const strategy = ${JSON.stringify(env.strategy)};
        const ar = ${JSON.stringify(env.appRootSelector)} ? document.querySelector(${JSON.stringify(env.appRootSelector)}) : null;
        if (strategy === "class") {
          html.classList.toggle("dark", ${JSON.stringify(scheme === "dark")});
        } else if (strategy === "app-class") {
          if (ar) ar.classList.toggle("dark", ${JSON.stringify(scheme === "dark")});
        } else if (strategy === "data-theme") {
          if (${JSON.stringify(scheme === "dark")}) html.setAttribute("data-theme", "dark");
          else html.setAttribute("data-theme", "light");
        }
        // Force synchronous style recalc and snap any in-flight CSS transitions to their final state
        void document.documentElement.offsetHeight;
        if (typeof document.getAnimations === "function") {
          for (const anim of document.getAnimations()) {
            try { anim.finish(); } catch {}
          }
        }
      })()`);
      await page.waitFrames(1);

      findings.push(
        ...(await runPlaceholderAndColorSchemeChecks(page, {
          scheme,
          strictA11y: Boolean(opts.strictA11y),
          seenKeys,
        })),
      );

      const samples = await page.evaluate<
        Array<{
          selector: string;
          ref: ElementRef;
          text: string;
          fg: string;
          opacity: number;
          fontSizePx: number;
          fontWeight: number;
          isDisabled: boolean;
          layers: PaintLayer[] | null;
          isFormControl?: boolean;
          hasFilterOrBlend?: boolean;
        }>
      >(`(() => {
        const B = window.__creak;
        const DECORATIVE_PUNCT = /^[\\p{P}\\p{S}\\s]+$/u;
        const pickTopmostVisibleDialog = () => {
          const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], aside[class*="inspector"], [class*="drawer-backdrop"] > *, [class*="modal-backdrop"] > *, form.modal, div.modal')).filter(d => B.isVisible(d));
          if (dialogs.length === 0) return null;
          const getZ = (el) => {
            let cur = el;
            while (cur && cur !== document.documentElement) {
              const z = parseInt(getComputedStyle(cur).zIndex, 10);
              if (Number.isFinite(z)) return z;
              cur = cur.parentElement;
            }
            return 0;
          };
          let best = dialogs[0];
          let bestZ = -Infinity;
          for (const d of dialogs) {
            const z = getZ(d);
            if (z >= bestZ) { bestZ = z; best = d; }
          }
          return best;
        };
        const isOpaqueColor = (raw) => {
          if (!raw || raw === "transparent") return false;
          if (raw.startsWith("rgba(")) {
            const parts = raw.slice(5, -1).split(",");
            return parts.length >= 4 ? parseFloat(parts[3]) >= 0.999 : true;
          }
          if (raw.includes("/")) {
            const alphaRaw = (raw.split("/")[1] || "1").replace(")", "").trim();
            const a = alphaRaw.endsWith("%") ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
            return a >= 0.999;
          }
          return raw.startsWith("rgb(") || raw.startsWith("oklch(") || raw.startsWith("oklab(") || raw.startsWith("color(") || raw.startsWith("hsl(");
        };
        const collectLayers = (el) => {
          const layers = [];
          let cur = el;
          let occluded = false;
          while (cur) {
            const cs = getComputedStyle(cur);
            const parsedOp = parseFloat(cs.opacity);
            const op = Number.isFinite(parsedOp) ? parsedOp : 1;
            if (!occluded) {
              if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
              if (cs.backdropFilter && cs.backdropFilter !== "none") return null;
              if (cs.mixBlendMode && cs.mixBlendMode !== "normal") return null;
            }
            if (cs.filter && cs.filter !== "none") return null;
            const bg = cs.backgroundColor || "transparent";
            layers.unshift({ bg: occluded ? "transparent" : bg, opacity: op });
            if (!occluded && isOpaqueColor(bg)) occluded = true;
            cur = cur.parentElement;
          }
          return layers;
        };

        const out = [];
        const seenSigs = new Set();
        let pixelSampledCount = 0;
        const scopeRoot = pickTopmostVisibleDialog() || document.body;
        const walker = document.createTreeWalker(scopeRoot, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const txt = (node.textContent || "").replace(/\\s+/g, " ").trim();
          if (!txt || (Array.from(txt).length <= 2 && DECORATIVE_PUNCT.test(txt))) continue;
          const el = node.parentElement;
          if (!el || !B.isVisible(el)) continue;
          if (el.closest("svg")) continue;
          const cs = getComputedStyle(el);
          if (cs.webkitBackgroundClip === "text" || cs.backgroundClip === "text") continue;
          const sig = B.getStyleSignature(el);
          if (seenSigs.has(sig)) continue;
          seenSigs.add(sig);

          const layers = collectLayers(el);
          let hasFilterOrBlend = false;
          if (!layers) {
            if (pixelSampledCount >= 20) continue;
            pixelSampledCount++;
            let cur = el;
            while (cur && cur !== document.documentElement) {
              const ccs = getComputedStyle(cur);
              if ((ccs.filter && ccs.filter !== "none") || (ccs.mixBlendMode && ccs.mixBlendMode !== "normal")) {
                hasFilterOrBlend = true;
                break;
              }
              cur = cur.parentElement;
            }
          }

          let effOp = 1;
          let anc = el;
          while (anc) {
            const op = parseFloat(getComputedStyle(anc).opacity);
            if (!Number.isNaN(op)) effOp *= op;
            anc = anc.parentElement;
          }

          out.push({
            selector: B.getSelector(el),
            ref: B.getElementRef(el),
            text: txt.slice(0, 36),
            fg: cs.color,
            opacity: effOp,
            fontSizePx: parseFloat(cs.fontSize) || 14,
            fontWeight: parseInt(cs.fontWeight, 10) || 400,
            isDisabled: Boolean(el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest("[disabled], [aria-disabled='true']")),
            layers,
            hasFilterOrBlend,
          });
          if (out.length >= 250) break;
        }

        // Also include populated visible native form controls (<input>, <select>, <textarea>) — no rest-style dedupe, gradient-capable!
        const formEls = Array.from(scopeRoot.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]), select, textarea'));
        for (const el of formEls) {
          if (!B.isVisible(el)) continue;
          const tagLow = el.tagName.toLowerCase();
          const hasValue =
            tagLow === "select"
              ? Boolean(el.options && el.options[el.selectedIndex] && el.options[el.selectedIndex].text.trim().length > 0)
              : String(el.value || "").trim().length > 0;
          if (!hasValue) continue;
          const layers = collectLayers(el);
          let effOp = 1;
          let anc = el;
          while (anc) {
            const op = parseFloat(getComputedStyle(anc).opacity);
            if (!Number.isNaN(op)) effOp *= op;
            anc = anc.parentElement;
          }
          const cs = getComputedStyle(el);
          const label = (el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.id || el.tagName.toLowerCase()).slice(0, 36);
          out.push({
            selector: B.getSelector(el),
            ref: B.getElementRef(el),
            text: label,
            fg: cs.color,
            opacity: effOp,
            fontSizePx: parseFloat(cs.fontSize) || 14,
            fontWeight: parseInt(cs.fontWeight, 10) || 400,
            isDisabled: Boolean(el.disabled || el.getAttribute("aria-disabled") === "true" || el.closest("[disabled], [aria-disabled='true']")),
            layers,
            isFormControl: true,
          });
        }
        return out;
      })()`);

      for (const s of samples) {
        if (s.isDisabled && !opts.strictA11y) continue;
        const evalQuick = async (stateName: "rest" | "focus", fgStr: string, layers: PaintLayer[] | null, op: number): Promise<boolean> => {
          const fgRaw = parseCssColor(fgStr);
          if (!fgRaw) return false;
          let fgComp: RGBA;
          let bg: RGBA;
          if (layers) {
            const res = compositeFgBgWithLayers(fgRaw, layers, scheme);
            fgComp = res.fg;
            bg = res.bg;
          } else if (s.isFormControl) {
            const sampledBg = await sampleInputBgPixel(page, s.selector, true);
            if (!sampledBg) return false;
            const fg: RGBA = { ...fgRaw, a: Math.max(0, Math.min(1, fgRaw.a * op)) };
            fgComp = fg.a < 0.999 ? compositeOver(fg, sampledBg) : fg;
            bg = sampledBg;
          } else {
            const geom = await page.evaluate<{
              x: number;
              y: number;
              width: number;
              height: number;
              docW: number;
              docH: number;
            } | null>(`(() => {
              const el = document.querySelector(${JSON.stringify(s.selector)});
              if (!el || !window.__creak.isVisible(el)) return null;
              el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
              const r = el.getBoundingClientRect();
              if (r.width < 4 || r.height < 4) return null;
              return {
                x: r.x + window.scrollX,
                y: r.y + window.scrollY,
                width: Math.min(r.width, 320),
                height: Math.min(r.height, 80),
                docW: document.documentElement.scrollWidth,
                docH: document.documentElement.scrollHeight,
              };
            })()`);
            if (!geom) return false;
            const clip = clampClip(
              { x: geom.x, y: geom.y, width: geom.width, height: geom.height },
              geom.docW,
              geom.docH,
            );
            if (!clip) return false;
            await page.waitFrames(1);
            const normalPng = await page.captureClipPng(clip);
            let bgOnlyPng: typeof normalPng;
            await page.evaluate(`(() => {
              const el = document.querySelector(${JSON.stringify(s.selector)});
              if (!el) return;
              el.dataset.__creakPrevColor = el.style.getPropertyValue("color");
              el.dataset.__creakPrevFill = el.style.getPropertyValue("-webkit-text-fill-color");
              el.dataset.__creakPrevShadow = el.style.getPropertyValue("text-shadow");
              el.style.setProperty("color", "transparent", "important");
              el.style.setProperty("-webkit-text-fill-color", "transparent", "important");
              el.style.setProperty("text-shadow", "none", "important");
            })()`);
            try {
              await page.waitFrames(1);
              bgOnlyPng = await page.captureClipPng(clip);
            } finally {
              await page.evaluate(`(() => {
                const el = document.querySelector(${JSON.stringify(s.selector)});
                if (!el) return;
                const restore = (prop, val) => {
                  if (val) el.style.setProperty(prop, val);
                  else el.style.removeProperty(prop);
                };
                restore("color", el.dataset.__creakPrevColor);
                restore("-webkit-text-fill-color", el.dataset.__creakPrevFill);
                restore("text-shadow", el.dataset.__creakPrevShadow);
                delete el.dataset.__creakPrevColor;
                delete el.dataset.__creakPrevFill;
                delete el.dataset.__creakPrevShadow;
              })()`);
            }
            const fgWithOp: RGBA = { ...fgRaw, a: Math.max(0, Math.min(1, fgRaw.a * op)) };
            const sampled = sampleGlyphContrast(normalPng, bgOnlyPng, fgWithOp, {
              usePaintedFg: Boolean(s.hasFilterOrBlend),
            });
            if (!sampled) return false;
            fgComp = sampled.fgColor;
            bg = sampled.worstBg;
          }
          const lc = Math.abs(apcaContrast(fgComp, bg));
          const wcag = wcagContrastRatio(fgComp, bg);
          const thresholds = requiredContrastThresholds({
            fontSizePx: s.fontSizePx,
            fontWeight: s.fontWeight,
            disabled: s.isDisabled,
            strictA11y: opts.strictA11y,
          });
          const failed = opts.strictA11y
            ? wcag < thresholds.minWcag || lc < thresholds.minApcaLc
            : wcag < 3.0 || (lc < thresholds.minApcaLc && wcag < thresholds.minWcag);
          if (!failed) return false;
          const dedupeKey = `state-contrast:${sourceOrSelectorKey(s.ref.source, s.selector)}:${stateName}:${scheme}`;
          if (seenKeys.has(dedupeKey)) return true;
          seenKeys.add(dedupeKey);
          const suggestedHex = suggestContrastingTextHex(bg, fgComp, {
            minApcaLc: thresholds.minApcaLc,
            minWcag: thresholds.minWcag,
          });
          const hash = simpleHash(dedupeKey);
          findings.push({
            id: makeFindingId("state-contrast", s.selector, [stateName, scheme], hash),
            rule: "state-contrast",
            severity: s.isDisabled ? "warn" : "error",
            confidence: "measured",
            conditions: [stateName, scheme],
            trigger: `${stateName} + ${scheme}`,
            where: s.ref,
            instances: 1,
            symptom: `Text "${s.text}" has low contrast${stateName === "focus" ? " on :focus" : " at rest"} (APCA Lc ${lc.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1; need ${opts.strictA11y ? `WCAG ≥ ${thresholds.minWcag}:1` : `Lc ≥ ${thresholds.minApcaLc}`}).`,
            cause: `Foreground ${formatHex(fgComp)} over composited background ${formatHex(bg)} (${s.fontSizePx}px/${s.fontWeight}) does not separate perceptually.`,
            evidence: {
              state: stateName,
              colorScheme: scheme,
              fg: formatHex(fgComp),
              bg: formatHex(bg),
              apcaLc: Number(lc.toFixed(1)),
              requiredApcaLc: thresholds.minApcaLc,
              wcag: Number(wcag.toFixed(2)),
              requiredWcag: thresholds.minWcag,
            },
            fix: {
              verified: false,
              hint: `Change text color from ${formatHex(fgComp)} to ${suggestedHex}.`,
            },
          });
          return true;
        };

        const restFailed = await evalQuick("rest", s.fg, s.layers, s.opacity);
        if (!restFailed && s.isFormControl && !s.isDisabled) {
          const nodeId = await page.queryNodeId(s.selector).catch(() => null);
          if (nodeId) {
            for (const pseudo of [["focus"], ["focus", "focus-visible"]]) {
              try {
                await page.forcePseudoState(nodeId, pseudo);
                const fSample = await page.evaluate<{ fg: string; layers: PaintLayer[] | null; opacity: number } | null>(`(() => {
                  const el = document.querySelector(${JSON.stringify(s.selector)});
                  if (!el) return null;
                  const isOpaqueColor = (raw) => {
                    if (!raw || raw === "transparent") return false;
                    if (raw.startsWith("rgba(")) {
                      const parts = raw.slice(5, -1).split(",");
                      return parts.length >= 4 ? parseFloat(parts[3]) >= 0.999 : true;
                    }
                    if (raw.includes("/")) {
                      const alphaRaw = (raw.split("/")[1] || "1").replace(")", "").trim();
                      const a = alphaRaw.endsWith("%") ? parseFloat(alphaRaw) / 100 : parseFloat(alphaRaw);
                      return a >= 0.999;
                    }
                    return raw.startsWith("rgb(") || raw.startsWith("oklch(") || raw.startsWith("oklab(") || raw.startsWith("color(") || raw.startsWith("hsl(");
                  };
                  const collectLayers = (node) => {
                    const layers = [];
                    let cur = node;
                    let occluded = false;
                    while (cur) {
                      const cs = getComputedStyle(cur);
                      const parsedOp = parseFloat(cs.opacity);
                      const op = Number.isFinite(parsedOp) ? parsedOp : 1;
                      if (!occluded) {
                        if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
                        if (cs.backdropFilter && cs.backdropFilter !== "none") return null;
                      }
                      const bg = cs.backgroundColor || "transparent";
                      layers.unshift({ bg: occluded ? "transparent" : bg, opacity: op });
                      if (!occluded && isOpaqueColor(bg)) occluded = true;
                      cur = cur.parentElement;
                    }
                    return layers;
                  };
                  let effOp = 1;
                  let anc = el;
                  while (anc) {
                    const op = parseFloat(getComputedStyle(anc).opacity);
                    if (!Number.isNaN(op)) effOp *= op;
                    anc = anc.parentElement;
                  }
                  return { fg: getComputedStyle(el).color, layers: collectLayers(el), opacity: effOp };
                })()`);
                if (fSample && (await evalQuick("focus", fSample.fg, fSample.layers, fSample.opacity))) {
                  break;
                }
              } finally {
                await page.forcePseudoState(nodeId, []).catch(() => {});
              }
            }
          }
        }
      }
    }
  } finally {
    await page.setColorScheme("light");
    await page.evaluate(`(() => {
      const html = document.documentElement;
      html.classList.toggle("dark", ${JSON.stringify(env.hadDarkClass)});
      const ar = ${JSON.stringify(env.appRootSelector)} ? document.querySelector(${JSON.stringify(env.appRootSelector)}) : null;
      if (ar) ar.classList.toggle("dark", ${JSON.stringify(env.appRootHadDark)});
      if (${JSON.stringify(env.origDataTheme)} === null) html.removeAttribute("data-theme");
      else html.setAttribute("data-theme", ${JSON.stringify(env.origDataTheme)});
      void document.documentElement.offsetHeight;
      if (typeof document.getAnimations === "function") {
        for (const a of document.getAnimations()) { try { a.finish(); } catch {} }
      }
      const style = document.getElementById("__creak-freeze-transitions");
      if (style) style.remove();
    })()`);
  }

  return findings;
}

/**
 * Checks visible interactive controls inside the topmost visible dialog/modal for `missing-focus-indicator`
 * across all requested color schemes (light and dark).
 */
export async function runDialogFocusIndicatorCheck(
  page: PageSession,
  opts: { colorSchemes: Array<"light" | "dark"> },
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const env = await ensureDarkModeStrategy(page, opts.colorSchemes);

  const activeSchemes =
    env.strategy === "none" ? opts.colorSchemes.filter((s) => s === "light") : opts.colorSchemes;
  if (activeSchemes.length === 0) return findings;

  try {
    for (const scheme of activeSchemes) {
      await page.setColorScheme(scheme);
      await page.evaluate(`(() => {
        const html = document.documentElement;
        const strategy = ${JSON.stringify(env.strategy)};
        const isDark = ${JSON.stringify(scheme === "dark")};
        const ar = ${JSON.stringify(env.appRootSelector)} ? document.querySelector(${JSON.stringify(env.appRootSelector)}) : null;
        if (strategy === "class") {
          html.classList.toggle("dark", isDark);
        } else if (strategy === "app-class") {
          if (ar) ar.classList.toggle("dark", isDark);
        } else if (strategy === "data-theme") {
          html.setAttribute("data-theme", isDark ? "dark" : "light");
        }
        void document.documentElement.offsetHeight;
      })()`);
      await page.waitFrames(1);

      const controls = await page.evaluate<
        Array<{
          selector: string;
          ref: ElementRef;
          clip: { x: number; y: number; width: number; height: number };
          docW: number;
          docH: number;
          restOutline: string;
          restBoxShadow: string;
          restBorderColor: string;
          restBg: string;
        }>
      >(`(() => {
        const B = window.__creak;
        const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"]')).filter(d => B.isVisible(d));
        if (dialogs.length === 0) return [];
        const getZ = (el) => {
          let cur = el;
          while (cur && cur !== document.documentElement) {
            const z = parseInt(getComputedStyle(cur).zIndex, 10);
            if (Number.isFinite(z)) return z;
            cur = cur.parentElement;
          }
          return 0;
        };
        let dialog = dialogs[0];
        let bestZ = -Infinity;
        for (const d of dialogs) {
          const z = getZ(d);
          if (z >= bestZ) { bestZ = z; dialog = d; }
        }
        // Blur auto-focused dialog control before reading rest styles so rest != focus!
        const active = document.activeElement;
        if (active instanceof HTMLElement && dialog.contains(active)) {
          try { active.blur(); } catch {}
        }
        const sel = 'button:not([disabled]), a[href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
        const els = Array.from(dialog.querySelectorAll(sel));
        const out = [];
        const seen = new Set();
        for (const el of els) {
          if (!B.isVisible(el)) continue;
          const selector = B.getSelector(el);
          if (seen.has(selector)) continue;
          seen.add(selector);
          const r = el.getBoundingClientRect();
          if (r.width < 12 || r.height < 12) continue;
          if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) continue;
          const cs = getComputedStyle(el);
          out.push({
            selector,
            ref: B.getElementRef(el),
            clip: { x: r.x + window.scrollX - 10, y: r.y + window.scrollY - 10, width: Math.min(r.width + 20, 440), height: Math.min(r.height + 20, 120) },
            docW: Math.max(document.documentElement.scrollWidth, window.innerWidth),
            docH: Math.max(document.documentElement.scrollHeight, window.innerHeight),
            restOutline: cs.outlineStyle + ":" + cs.outlineWidth + ":" + cs.outlineColor,
            restBoxShadow: cs.boxShadow,
            restBorderColor: cs.borderColor,
            restBg: cs.backgroundColor,
          });
          if (out.length >= 16) break;
        }
        return out;
      })()`);

      for (const c of controls) {
        const nodeId = await page.queryNodeId(c.selector).catch(() => null);
        if (!nodeId) continue;
        const clip = clampClip(c.clip, c.docW, c.docH);
        if (!clip) continue;
        try {
          await page.forcePseudoState(nodeId, []);
          await page.waitFrames(1);
          const restPng = await page.captureClipPng(clip);
          await page.forcePseudoState(nodeId, ["focus", "focus-visible"]);
          await page.evaluate(`(() => {
            const el = document.querySelector(${JSON.stringify(c.selector)});
            if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
          })()`).catch(() => {});
          await page.waitFrames(1);
          const focusPng = await page.captureClipPng(clip);
          const focusStyles = await page.evaluate<{
            outline: string;
            outlineStyle: string;
            outlineWidth: string;
            boxShadow: string;
            borderColor: string;
            bg: string;
            parentFocusWithin: boolean;
          } | null>(`(() => {
            const el = document.querySelector(${JSON.stringify(c.selector)});
            if (!el) return null;
            const cs = getComputedStyle(el);
            const p = el.parentElement;
            const pcs = p ? getComputedStyle(p) : null;
            const parentFocusWithin = Boolean(
              p && pcs && p.matches(":focus-within") &&
              (pcs.boxShadow !== "none" || pcs.outlineStyle !== "none")
            );
            return {
              outline: cs.outlineStyle + ":" + cs.outlineWidth + ":" + cs.outlineColor,
              outlineStyle: cs.outlineStyle,
              outlineWidth: cs.outlineWidth,
              boxShadow: cs.boxShadow,
              borderColor: cs.borderColor,
              bg: cs.backgroundColor,
              parentFocusWithin,
            };
          })()`);
          await page.evaluate(`(() => {
            const el = document.querySelector(${JSON.stringify(c.selector)});
            if (el && typeof el.blur === "function") el.blur();
          })()`).catch(() => {});
          if (!focusStyles) continue;
          const outlineSuppressed =
            focusStyles.outlineStyle === "none" || parseFloat(focusStyles.outlineWidth) === 0;
          const styleChanged =
            focusStyles.parentFocusWithin ||
            focusStyles.outline !== c.restOutline ||
            focusStyles.boxShadow !== c.restBoxShadow ||
            focusStyles.borderColor !== c.restBorderColor ||
            focusStyles.bg !== c.restBg;
          const pixelDelta = pngDiffRatio(restPng, focusPng);
          if (outlineSuppressed && !styleChanged && pixelDelta < 0.0025) {
            const dedupeKey = `missing-focus-indicator:${sourceOrSelectorKey(c.ref.source, c.selector)}:${scheme}`;
            const hash = simpleHash(dedupeKey);
            findings.push({
              id: makeFindingId("missing-focus-indicator", c.selector, ["focus-visible", scheme], hash),
              rule: "missing-focus-indicator",
              severity: "error",
              confidence: "measured",
              conditions: ["focus-visible", scheme],
              trigger: `focus-visible + ${scheme}`,
              where: c.ref,
              instances: 1,
              symptom: `Interactive <${c.ref.tag}> has zero visual change on :focus-visible (pixel delta ${(pixelDelta * 100).toFixed(2)}%).`,
              cause: "Outline was removed or suppressed (outline-none) without adding a visible focus-visible ring, border, or background change.",
              evidence: {
                pixelDeltaRatio: Number(pixelDelta.toFixed(4)),
                outlineStyle: focusStyles.outlineStyle,
                colorScheme: scheme,
              },
              fix: {
                verified: false,
                hint: "Add focus-visible:outline-2 focus-visible:outline-offset-2 or focus-visible:ring-2 (or for borderless inputs inside a framed <label>/wrapper, style a single :focus-within ring on the outer wrapper instead of adding an inner double outline).",
              },
            });
          }
        } finally {
          await page.forcePseudoState(nodeId, []).catch(() => {});
        }
      }
    }
  } finally {
    await page.setColorScheme("light");
    await page.evaluate(`(() => {
      const html = document.documentElement;
      html.classList.toggle("dark", ${JSON.stringify(env.hadDarkClass)});
      const ar = ${JSON.stringify(env.appRootSelector)} ? document.querySelector(${JSON.stringify(env.appRootSelector)}) : null;
      if (ar) ar.classList.toggle("dark", ${JSON.stringify(env.appRootHadDark)});
      if (${JSON.stringify(env.origDataTheme)} === null) html.removeAttribute("data-theme");
      else html.setAttribute("data-theme", ${JSON.stringify(env.origDataTheme)});
      void document.documentElement.offsetHeight;
    })()`);
  }
  return findings;
}
