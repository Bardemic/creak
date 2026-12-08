import type { ElementRef, Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";
import { sourceOrSelectorKey } from "../source-map.ts";

export interface ClippingMotionOptions {
  viewportName: string;
  checkClippedFocus: boolean;
  checkNestedFocusRing?: boolean;
  checkMissingCompositeFocus?: boolean;
  checkLayoutAnimation: boolean;
}

/**
 * Probes visual clipping & motion craft bugs:
 *  - clipped-focus: focus rings/outlines/box-shadows cut off by an ancestor with overflow: hidden | clip
 *  - nested-focus-ring: wrapped <input>/<select>/<textarea> painting an inner outline/ring inside a bordered composite shell
 *  - layout-animation: transition: all or transitions targeting layout properties (width, height, top, left, margin, padding)
 */
export async function runClippingMotionProbe(
  page: PageSession,
  opts: ClippingMotionOptions,
): Promise<Finding[]> {
  if (!opts.checkClippedFocus && !opts.checkNestedFocusRing && !opts.checkMissingCompositeFocus && !opts.checkLayoutAnimation) return [];

  const findings: Finding[] = [];
  const seen = new Set<string>();

  // ------------------------------------------------------------------
  // 1. layout-animation
  // ------------------------------------------------------------------
  if (opts.checkLayoutAnimation) {
    const motionFindings = await page.evaluate<Finding[]>(`(() => {
      const B = window.__creak;
      const out = [];
      const localSeen = new Set();
      const LAYOUT_PROPS = new Set([
        "width", "height", "min-width", "max-width", "min-height", "max-height",
        "top", "left", "right", "bottom",
        "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
        "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
        "font-size", "border-width", "gap"
      ]);

      for (const el of Array.from(document.querySelectorAll("*"))) {
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);
        const durStr = cs.transitionDuration || "0s";
        const durations = durStr.split(",").map(s => parseFloat(s.trim()) || 0);
        const hasDuration = durations.some(d => d > 0);
        if (!hasDuration) continue;

        const props = (cs.transitionProperty || "").split(",").map(s => s.trim().toLowerCase());
        const badProps = props.filter(p => p === "all" || LAYOUT_PROPS.has(p));
        if (badProps.length === 0) continue;

        // Exempt thin progress/meter fill bars (height <= 12px inside overflow-hidden or role="progressbar") transitioning width
        const er = el.getBoundingClientRect();
        const par = el.parentElement;
        const parClips = par && (getComputedStyle(par).overflowX === "hidden" || getComputedStyle(par).overflow === "hidden");
        const isProgressFill =
          el.getAttribute("role") === "progressbar" ||
          (par && par.getAttribute("role") === "progressbar") ||
          (er.height <= 12 && parClips && (el.style.width || badProps.every(p => p === "width" || p === "all")));
        if (isProgressFill) continue;

        const ref = B.getElementRef(el);
        const key = "layout-animation:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + badProps.join(",");
        if (localSeen.has(key)) continue;
        localSeen.add(key);

        const isAll = badProps.includes("all");
        const hash = B.stableHash(key);
        out.push({
          id: "layout-animation:" + ref.selector.replace(/\\s+/g, "").slice(0, 24) + ":" + hash,
          rule: "layout-animation",
          severity: "warn",
          confidence: "inferred",
          conditions: ["motion", ${JSON.stringify(opts.viewportName)}],
          trigger: "computed transition audit @ " + ${JSON.stringify(opts.viewportName)},
          where: ref,
          instances: 1,
          symptom: isAll
            ? "<" + ref.tag + "> uses transition-property: all (" + durStr + "), which animates unexpected layout properties."
            : "<" + ref.tag + "> transitions layout-thrashing property [" + badProps.join(", ") + "] (" + durStr + ").",
          cause: "Animating layout properties forces main-thread layout recalculation on every frame instead of running on the compositor.",
          evidence: {
            transitionProperty: cs.transitionProperty,
            transitionDuration: durStr,
            flaggedProperties: badProps.join(", "),
          },
          fix: {
            verified: false,
            hint: isAll
              ? "Replace transition-all with specific properties like transition-colors, transition-opacity, or transition-transform."
              : "Animate transform/opacity instead of " + badProps.join(", ") + ".",
          },
        });
      }
      return out;
    })()`);

    findings.push(...motionFindings);
  }

  // ------------------------------------------------------------------
  // 2. clipped-focus: force :focus-visible and check outline/ring bounds against overflow-hidden ancestors
  // ------------------------------------------------------------------
  if (opts.checkClippedFocus) {
    const focusables = await page.evaluate<Array<{ selector: string; ref: ElementRef }>>(`(() => {
      const B = window.__creak;
      const sel = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"])';
      const sigs = new Set();
      const list = [];
      for (const el of Array.from(document.querySelectorAll(sel))) {
        if (!B.isVisible(el)) continue;
        if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
        const sig = B.getStyleSignature(el);
        if (sigs.has(sig)) continue;
        sigs.add(sig);
        list.push({ selector: B.getSelector(el), ref: B.getElementRef(el) });
        if (list.length >= 35) break;
      }
      return list;
    })()`);

    for (const item of focusables) {
      const nodeId = await page.queryNodeId(item.selector);
      if (!nodeId) continue;

      try {
        const restState = await page.evaluate<{ outline: string; boxShadow: string } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(item.selector)});
          if (!el) return null;
          const cs = getComputedStyle(el);
          return { outline: cs.outline, boxShadow: cs.boxShadow };
        })()`);
        await page.forcePseudoState(nodeId, ["focus", "focus-visible"]);
        await page.waitFrames(1);

        const clipInfo = await page.evaluate<{
          clippedByPx: number;
          ringExpandPx: number;
          ancestorSelector: string;
          ancestorOverflow: string;
          sides: string[];
        } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(item.selector)});
          if (!el) return null;
          const cs = getComputedStyle(el);
          const rest = ${JSON.stringify(restState)};

          let expandLeft = 0;
          let expandRight = 0;
          let expandTop = 0;
          let expandBottom = 0;
          if (cs.outlineStyle && cs.outlineStyle !== "none") {
            const ow = parseFloat(cs.outlineWidth) || 0;
            const oo = parseFloat(cs.outlineOffset) || 0;
            // Negative outline-offset draws inset inside the border box (e.g. 2px width + -2px offset = 0px outward)
            const outward = Math.max(0, ow + oo);
            if (outward > 0) {
              expandLeft = Math.max(expandLeft, outward);
              expandRight = Math.max(expandRight, outward);
              expandTop = Math.max(expandTop, outward);
              expandBottom = Math.max(expandBottom, outward);
            }
          }
          // Parse offset/blur/spread from outer box-shadow focus rings (SKIP inset shadows AND unchanged rest shadows!)
          if (cs.boxShadow && cs.boxShadow !== "none" && (!rest || cs.boxShadow !== rest.boxShadow)) {
            const layers = cs.boxShadow.split(/,(?![^(]*\\))/);
            for (const layer of layers) {
              if (/\\binset\\b/i.test(layer)) continue;
              const m = layer.match(/(?:rgba?\\([^)]+\\)|oklch\\([^)]+\\)|#[0-9a-fA-F]+)?\\s*(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+([\\d.]+)px(?:\\s+(-?[\\d.]+)px)?/);
              if (m) {
                const ox = parseFloat(m[1]) || 0;
                const oy = parseFloat(m[2]) || 0;
                const blur = parseFloat(m[3]) || 0;
                const spread = parseFloat(m[4]) || 0;
                const blurReach = blur * 0.5;
                if (spread > 0 || blur > 0 || Math.abs(ox) >= 1.5 || Math.abs(oy) >= 1.5) {
                  expandLeft = Math.max(expandLeft, Math.max(0, -ox + spread + blurReach));
                  expandRight = Math.max(expandRight, Math.max(0, ox + spread + blurReach));
                  expandTop = Math.max(expandTop, Math.max(0, -oy + spread + blurReach));
                  expandBottom = Math.max(expandBottom, Math.max(0, oy + spread + blurReach));
                }
              }
            }
          }

          const expand = Math.max(expandLeft, expandRight, expandTop, expandBottom);
          if (expand < 1.5) return null;

          const r = el.getBoundingClientRect();
          const paintLeft = r.left - expandLeft;
          const paintRight = r.right + expandRight;
          const paintTop = r.top - expandTop;
          const paintBottom = r.bottom + expandBottom;

          let cur = el.parentElement;
          while (cur && cur !== document.body && cur !== document.documentElement) {
            const pcs = getComputedStyle(cur);
            const clipsX = pcs.overflowX === "hidden" || pcs.overflowX === "clip" || pcs.overflowX === "auto" || pcs.overflowX === "scroll";
            const clipsY = pcs.overflowY === "hidden" || pcs.overflowY === "clip" || pcs.overflowY === "auto" || pcs.overflowY === "scroll";
            if (clipsX || clipsY) {
              const pr = cur.getBoundingClientRect();
              const bwL = parseFloat(pcs.borderLeftWidth) || 0;
              const bwR = parseFloat(pcs.borderRightWidth) || 0;
              const bwT = parseFloat(pcs.borderTopWidth) || 0;
              const bwB = parseFloat(pcs.borderBottomWidth) || 0;
              const padBoxLeft = pr.left + bwL;
              const padBoxRight = pr.right - bwR;
              const padBoxTop = pr.top + bwT;
              const padBoxBottom = pr.bottom - bwB;

              const rawOcm = (pcs.overflowClipMargin || "").trim().toLowerCase();
              const cmMatch = rawOcm.match(/([\\d.]+)px/);
              const clipMargin = cmMatch ? parseFloat(cmMatch[1]) : 0;
              const clipMarginX = pcs.overflowX === "clip" ? clipMargin : 0;
              const clipMarginY = pcs.overflowY === "clip" ? clipMargin : 0;

              const useBorderBox = pcs.overflowX === "clip" && rawOcm.includes("border-box");
              const useContentBox = pcs.overflowX === "clip" && rawOcm.includes("content-box");
              const useBorderBoxY = pcs.overflowY === "clip" && rawOcm.includes("border-box");
              const useContentBoxY = pcs.overflowY === "clip" && rawOcm.includes("content-box");

              const baseLeft = useBorderBox ? pr.left : useContentBox ? padBoxLeft + (parseFloat(pcs.paddingLeft) || 0) : padBoxLeft;
              const baseRight = useBorderBox ? pr.right : useContentBox ? padBoxRight - (parseFloat(pcs.paddingRight) || 0) : padBoxRight;
              const baseTop = useBorderBoxY ? pr.top : useContentBoxY ? padBoxTop + (parseFloat(pcs.paddingTop) || 0) : padBoxTop;
              const baseBottom = useBorderBoxY ? pr.bottom : useContentBoxY ? padBoxBottom - (parseFloat(pcs.paddingBottom) || 0) : padBoxBottom;

              const clipLeft = baseLeft - clipMarginX;
              const clipRight = baseRight + clipMarginX;
              const clipTop = baseTop - clipMarginY;
              const clipBottom = baseBottom + clipMarginY;

              // Only flag ring clipping when the element's OWN border box is inside the ancestor's padding box
              // (prevents false positives when an element is scrolled past a scroll container's edge!)
              const elInsideX = r.left >= padBoxLeft - 1 && r.right <= padBoxRight + 1;
              const elInsideY = r.top >= padBoxTop - 1 && r.bottom <= padBoxBottom + 1;
              const sides = [];
              let maxClip = 0;
              if (clipsX && elInsideX && paintLeft < clipLeft - 1.5) {
                sides.push("left");
                maxClip = Math.max(maxClip, clipLeft - paintLeft);
              }
              if (clipsX && elInsideX && paintRight > clipRight + 1.5) {
                sides.push("right");
                maxClip = Math.max(maxClip, paintRight - clipRight);
              }
              if (clipsY && elInsideY && paintTop < clipTop - 1.5) {
                sides.push("top");
                maxClip = Math.max(maxClip, clipTop - paintTop);
              }
              if (clipsY && elInsideY && paintBottom > clipBottom + 1.5) {
                sides.push("bottom");
                maxClip = Math.max(maxClip, paintBottom - clipBottom);
              }
              if (maxClip >= 1.5) {
                return {
                  clippedByPx: Number(maxClip.toFixed(1)),
                  ringExpandPx: Number(expand.toFixed(1)),
                  ancestorSelector: window.__creak.getSelector(cur),
                  ancestorOverflow: pcs.overflow,
                  sides,
                };
              }
            }
            cur = cur.parentElement;
          }
          return null;
        })()`);

        if (clipInfo) {
          const key = `clipped-focus:${sourceOrSelectorKey(item.ref.source, item.selector)}`;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = simpleHash(key);
            findings.push({
              id: `clipped-focus:${item.selector.replace(/\s+/g, "").slice(0, 24)}:${hash}`,
              rule: "clipped-focus",
              severity: "warn",
              confidence: "measured",
              conditions: ["focus-visible", opts.viewportName],
              trigger: `:focus-visible @ ${opts.viewportName}`,
              where: item.ref,
              instances: 1,
              symptom: `Focus ring (${clipInfo.ringExpandPx}px) is clipped on [${clipInfo.sides.join(", ")}] by ${clipInfo.clippedByPx}px inside ancestor ${clipInfo.ancestorSelector}.`,
              cause: `Ancestor has overflow: ${clipInfo.ancestorOverflow} without inner padding to accommodate focus outlines/rings.`,
              evidence: {
                clippedByPx: clipInfo.clippedByPx,
                ringExpandPx: clipInfo.ringExpandPx,
                sides: clipInfo.sides.join(", "),
                clippingAncestor: clipInfo.ancestorSelector,
              },
              fix: {
                verified: false,
                hint: `Add inner padding (e.g. p-1) to ${clipInfo.ancestorSelector}, switch to focus-visible:ring-inset, or remove unnecessary overflow-hidden.`,
              },
            });
          }
        }
      } finally {
        await page.forcePseudoState(nodeId, []);
      }
    }
  }

  // ------------------------------------------------------------------
  // 3. nested-focus-ring: wrapped <input>/<select>/<textarea> painting an inner
  //    outline/box-shadow inside a bordered composite shell (e.g. [🔍 <input> ⌘K] or [<input> Copy key])
  // ------------------------------------------------------------------
  if (opts.checkNestedFocusRing || opts.checkMissingCompositeFocus) {
    const wrappedTargets = await page.evaluate<
      Array<{
        selector: string;
        ref: ElementRef;
        parentSelector: string;
        restBoxShadow: string;
        parentRestBorder: string;
        parentRestShadow: string;
        parentRestOutline: string;
      }>
    >(`(() => {
      const B = window.__creak;
      const out = [];
      const seenSel = new Set();
      const els = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="submit"]):not([type="button"]), select, textarea'));
      for (const el of els) {
        if (!B.isVisible(el) || el.disabled) continue;
        const parent = el.parentElement;
        if (!parent || parent === document.body || parent === document.documentElement) continue;
        if (parent.tagName === "FORM" || parent.tagName === "SECTION" || parent.tagName === "MAIN") continue;
        // Composite input shells wrap a SINGLE input/select with icon/prefix/kbd/action button, not multi-field form rows
        if (parent.querySelectorAll('input:not([type="hidden"]), select, textarea').length > 1) continue;
        const cs = getComputedStyle(el);
        const elHasOwnBorder =
          (parseFloat(cs.borderTopWidth) >= 1 || parseFloat(cs.borderBottomWidth) >= 1) &&
          cs.borderTopStyle !== "none" &&
          cs.borderTopColor !== "rgba(0, 0, 0, 0)" &&
          cs.borderTopColor !== "transparent";
        if (elHasOwnBorder) continue;
        const r = el.getBoundingClientRect();
        const pr = parent.getBoundingClientRect();
        if (r.width < 20 || r.height < 12 || pr.height > 64 || pr.width < r.width + 8) continue;

        const pcs = getComputedStyle(parent);
        const hasVisibleBorder =
          (parseFloat(pcs.borderTopWidth) >= 1 || parseFloat(pcs.borderBottomWidth) >= 1) &&
          pcs.borderTopStyle !== "none" &&
          pcs.borderTopColor !== "rgba(0, 0, 0, 0)" &&
          pcs.borderTopColor !== "transparent";
        const gpcs = parent.parentElement ? getComputedStyle(parent.parentElement) : null;
        const hasDistinctBg =
          pcs.backgroundColor !== "rgba(0, 0, 0, 0)" &&
          pcs.backgroundColor !== "transparent" &&
          (!gpcs || pcs.backgroundColor !== gpcs.backgroundColor) &&
          parseFloat(pcs.borderTopLeftRadius) >= 4;
        if (!hasVisibleBorder && !hasDistinctBg) continue;

        // Must be a horizontal composite shell (at least one visible sibling shares vertical band with the control)
        const visibleSiblings = Array.from(parent.children).filter(c => c !== el && B.isVisible(c));
        const hasHorizontalSibling = visibleSiblings.some(sib => {
          const sr = sib.getBoundingClientRect();
          const overlapY = Math.min(sr.bottom, r.bottom) - Math.max(sr.top, r.top);
          return overlapY >= 4 && sr.width >= 6 && sr.height >= 6;
        });
        if (!hasHorizontalSibling) continue;

        const sel = B.getSelector(el);
        if (seenSel.has(sel)) continue;
        seenSel.add(sel);
        out.push({
          selector: sel,
          ref: B.getElementRef(el),
          parentSelector: B.getSelector(parent),
          restBoxShadow: cs.boxShadow,
          parentRestBorder: pcs.borderTopColor + "|" + pcs.borderRightColor + "|" + pcs.borderBottomColor + "|" + pcs.borderLeftColor,
          parentRestShadow: pcs.boxShadow,
          parentRestOutline: pcs.outlineStyle + ":" + pcs.outlineWidth + ":" + pcs.outlineColor,
        });
        if (out.length >= 25) break;
      }
      return out;
    })()`);

    const seenNested = new Set<string>();
    for (const item of wrappedTargets) {
      const nodeId = await page.queryNodeId(item.selector);
      if (!nodeId) continue;

      try {
        await page.forcePseudoState(nodeId, ["focus", "focus-visible"]);
        await page.evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(item.selector)});
          if (el && typeof el.focus === "function") el.focus({ preventScroll: true });
        })()`).catch(() => {});
        await page.waitFrames(1);

        const nestedInfo = await page.evaluate<{
          hasInnerRing: boolean;
          ringKind: string;
          parentAlsoFocused: boolean;
          outline: string;
          boxShadow: string;
        } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(item.selector)});
          if (!el || !el.parentElement) return null;
          const cs = getComputedStyle(el);
          const pcs = getComputedStyle(el.parentElement);

          const hasOutline =
            cs.outlineStyle &&
            cs.outlineStyle !== "none" &&
            (parseFloat(cs.outlineWidth) || 0) >= 1 &&
            cs.outlineColor !== "rgba(0, 0, 0, 0)" &&
            cs.outlineColor !== "transparent";
          const hasFocusShadow =
            Boolean(cs.boxShadow && cs.boxShadow !== "none" && cs.boxShadow !== ${JSON.stringify(item.restBoxShadow)});

          const curParentBorder = pcs.borderTopColor + "|" + pcs.borderRightColor + "|" + pcs.borderBottomColor + "|" + pcs.borderLeftColor;
          const curParentOutline = pcs.outlineStyle + ":" + pcs.outlineWidth + ":" + pcs.outlineColor;
          const parentAlsoFocused =
            curParentBorder !== ${JSON.stringify(item.parentRestBorder)} ||
            pcs.boxShadow !== ${JSON.stringify(item.parentRestShadow)} ||
            curParentOutline !== ${JSON.stringify(item.parentRestOutline)};

          return {
            hasInnerRing: Boolean(hasOutline || hasFocusShadow),
            ringKind: hasOutline ? ("outline (" + cs.outlineWidth + " " + cs.outlineStyle + ")") : "box-shadow ring",
            parentAlsoFocused,
            outline: cs.outlineStyle + " " + cs.outlineWidth + " " + cs.outlineColor,
            boxShadow: cs.boxShadow,
          };
        })()`);

        if (nestedInfo && nestedInfo.hasInnerRing && opts.checkNestedFocusRing) {
          const key = `nested-focus-ring:${sourceOrSelectorKey(item.ref.source, item.selector)}`;
          if (!seenNested.has(key)) {
            seenNested.add(key);
            const hash = simpleHash(key);
            findings.push({
              id: `nested-focus-ring:${item.selector.replace(/\s+/g, "").slice(0, 24)}:${hash}`,
              rule: "nested-focus-ring",
              severity: "warn",
              confidence: "measured",
              conditions: ["focus-visible", opts.viewportName],
              trigger: `:focus-visible @ ${opts.viewportName}`,
              where: item.ref,
              instances: 1,
              symptom: nestedInfo.parentAlsoFocused
                ? `Double focus ring: wrapped <${item.ref.tag}> paints an inner ${nestedInfo.ringKind} inside composite wrapper ${item.parentSelector} which also styles :focus-within.`
                : `Box-in-box focus ring: wrapped <${item.ref.tag}> paints an inner ${nestedInfo.ringKind} inside bordered composite wrapper ${item.parentSelector} instead of highlighting the outer shell.`,
              cause: `Applying outline/ring directly to a borderless <${item.ref.tag}> inside a framed multi-part control (icon/prefix/kbd/button) creates an awkward nested rectangle or double border.`,
              evidence: {
                wrapperSelector: item.parentSelector,
                innerOutline: nestedInfo.outline,
                innerBoxShadow: nestedInfo.boxShadow,
                parentAlsoFocused: nestedInfo.parentAlsoFocused,
              },
              fix: {
                verified: false,
                hint: `Set outline: none; box-shadow: none on the wrapped <${item.ref.tag}> inside ${item.parentSelector} and apply a single focus ring on ${item.parentSelector}:focus-within (e.g. border-color + box-shadow).`,
              },
            });
          }
        } else if (nestedInfo && !nestedInfo.hasInnerRing && !nestedInfo.parentAlsoFocused && opts.checkMissingCompositeFocus) {
          const key = `missing-composite-focus:${sourceOrSelectorKey(item.ref.source, item.selector)}`;
          if (!seenNested.has(key)) {
            seenNested.add(key);
            const hash = simpleHash(key);
            findings.push({
              id: `missing-focus-indicator:${item.selector.replace(/\s+/g, "").slice(0, 24)}@wrapper:${hash}`,
              rule: "missing-focus-indicator",
              severity: "error",
              confidence: "measured",
              conditions: ["focus-visible", opts.viewportName],
              trigger: `:focus-visible @ ${opts.viewportName}`,
              where: item.ref,
              instances: 1,
              symptom: `Composite control <${item.ref.tag}> inside ${item.parentSelector} has no visible focus indicator (inner outline removed and parent lacks :focus-within ring).`,
              cause: `Inner <${item.ref.tag}> suppresses outline without styling a replacement :focus-within border/ring on ${item.parentSelector}.`,
              evidence: {
                wrapperSelector: item.parentSelector,
                innerOutline: nestedInfo.outline,
              },
              fix: {
                verified: false,
                hint: `Keep outline: none on the inner <${item.ref.tag}> and add a clean :focus-within ring on ${item.parentSelector} (e.g. ${item.parentSelector}:focus-within { border-color: ...; box-shadow: 0 0 0 2px ... }).`,
              },
            });
          }
        }
      } finally {
        await page.evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(item.selector)});
          if (el && typeof el.blur === "function") el.blur();
        })()`).catch(() => {});
        await page.forcePseudoState(nodeId, []);
      }
    }
  }

  return findings;
}

function simpleHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}
