import type { Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";

export interface ViewportTouchProbeOptions {
  viewportName: string;
  isMobile: boolean;
  strictA11y?: boolean;
  checkHorizontalOverflow: boolean;
  checkMobileInputZoom: boolean;
  checkHitTarget: boolean;
  checkTouchHover: boolean;
  checkNestedInteractive?: boolean;
}

/**
 * Mobile, touch, and viewport physics probe:
 *  - horizontal-overflow: elements bleeding past viewport width (excluding intentional overflow-x scroll containers)
 *  - mobile-input-zoom: <input>/<textarea>/<select> computed font-size < 16px on mobile
 *  - hit-target: <44px touch targets on coarse pointer AND 5-point elementFromPoint click occlusion
 *  - touch-hover: CSSOM scan for :hover rules outside @media (hover: hover)
 */
export async function runViewportTouchProbe(
  page: PageSession,
  opts: ViewportTouchProbeOptions,
): Promise<Finding[]> {
  if (
    !opts.checkHorizontalOverflow &&
    !opts.checkMobileInputZoom &&
    !opts.checkHitTarget &&
    !opts.checkTouchHover &&
    !opts.checkNestedInteractive
  ) {
    return [];
  }

  return page.evaluate<Finding[]>(`(() => {
    const B = window.__creak;
    const findings = [];
    const seen = new Set();
    const vpName = ${JSON.stringify(opts.viewportName)};
    const isMobile = ${JSON.stringify(opts.isMobile)};
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const vpLabel = vpName + " (" + vw + "x" + vh + ")";

    // ------------------------------------------------------------------
    // 1. horizontal-overflow (deduplicated to distinct root overflowing containers + app-shell main panes)
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkHorizontalOverflow)}) {
      const docOverflow = document.documentElement.scrollWidth - vw;
      if (docOverflow > 2) {
        const isInsideScrollContainer = (el) => {
          let cur = el.parentElement;
          while (cur && cur !== document.body && cur !== document.documentElement) {
            const cs = getComputedStyle(cur);
            if (cs.overflowX === "auto" || cs.overflowX === "scroll") {
              if (cur.getBoundingClientRect().right <= vw + 2) return true;
            }
            cur = cur.parentElement;
          }
          return false;
        };

        const offenders = [];
        for (const el of Array.from(document.querySelectorAll("*"))) {
          if (el === document.documentElement || el === document.body) continue;
          if (!B.isVisible(el)) continue;
          if (isInsideScrollContainer(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.right > vw + 2 && r.width > 10) {
            offenders.push({ el, bleed: r.right - vw, width: r.width });
          }
        }

        // Prefer compact root culprits: walk up from overflowing leaves to the highest non-layout-shell ancestor
        // that causes the overflow. If NO visible offenders matched (e.g. an absolute sr-only span escaped an
        // overflow container!), scan ALL elements ignoring visibility/width so docOverflow > 2 NEVER emits 0 findings!
        const rootCulprits = [];
        const sorted = offenders.sort((a, b) => b.bleed - a.bleed);
        for (const off of sorted) {
          if (off.el.tagName === "MAIN" || off.el.id === "root") continue;
          if (rootCulprits.some(rc => rc.el.contains(off.el) || off.el.contains(rc.el))) continue;
          rootCulprits.push(off);
          if (rootCulprits.length >= 3) break;
        }
        let list = rootCulprits.length ? rootCulprits : sorted.slice(0, 2);

        if (list.length === 0) {
          let worstHidden = null;
          for (const el of Array.from(document.querySelectorAll("*"))) {
            if (el === document.documentElement || el === document.body) continue;
            const r = el.getBoundingClientRect();
            const bleed = r.right - vw;
            if (bleed > 2 && (!worstHidden || bleed > worstHidden.bleed)) {
              worstHidden = { el, bleed, width: r.width, hiddenEscape: true };
            }
          }
          if (worstHidden) list = [worstHidden];
        }

        for (const off of list) {
          const ref = B.getElementRef(off.el);
          const key = "horizontal-overflow:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (seen.has(key)) continue;
          seen.add(key);

          const hash = B.stableHash(key);
          const offCs = getComputedStyle(off.el);
          const isAbsEscape = Boolean(off.hiddenEscape) && (offCs.position === "absolute" || offCs.position === "fixed");
          const parentHint = off.el.parentElement ? B.getSelector(off.el.parentElement) : "parent";
          // Detect when an element is ALREADY inside an overflow-x: auto|scroll container whose OWN box expanded past vw (missing min-w-0 on grid/flex parent!)
          let expandedScroller = null;
          let curAnc = off.el.parentElement;
          while (curAnc && curAnc !== document.body) {
            const acs = getComputedStyle(curAnc);
            if ((acs.overflowX === "auto" || acs.overflowX === "scroll") && curAnc.getBoundingClientRect().right > vw + 2) {
              expandedScroller = curAnc;
              break;
            }
            curAnc = curAnc.parentElement;
          }
          const scrollerParentHint = expandedScroller?.parentElement ? B.getSelector(expandedScroller.parentElement) : parentHint;
          findings.push({
            id: "horizontal-overflow:" + ref.selector.replace(/\\s+/g, "").slice(0, 24) + "@" + vpName + ":" + hash,
            rule: "horizontal-overflow",
            severity: "error",
            confidence: "measured",
            conditions: [vpName, "overflow"],
            trigger: vpLabel,
            where: ref,
            instances: 1,
            symptom: isAbsEscape
              ? "Absolute/sr-only <" + ref.tag + "> escapes its container and forces +" + Math.round(docOverflow) + "px horizontal page scroll (page scrollWidth " + document.documentElement.scrollWidth + "px vs " + vw + "px)."
              : expandedScroller
                ? "<" + ref.tag + "> is inside an overflow-x scroll container that itself expanded +" + Math.round(docOverflow) + "px past the " + vw + "px viewport (page scrollWidth " + document.documentElement.scrollWidth + "px)."
                : "<" + ref.tag + "> bleeds +" + Math.round(off.bleed) + "px past the " + vw + "px viewport (page scrollWidth " + document.documentElement.scrollWidth + "px).",
            cause: isAbsEscape
              ? "Positioned element lacks a position: relative containing block inside its scroll/table container."
              : expandedScroller
                ? "A flex/grid ancestor (" + scrollerParentHint + ") lacks min-w-0 (min-width: 0) or an absolute child escaped the scroll container, preventing the scroll box from constraining to viewport width."
                : "Fixed width, wide unbreakable child, or missing responsive constraint exceeds viewport width.",
            evidence: {
              bleedPx: Math.round(off.bleed),
              elementWidthPx: Math.round(off.width),
              viewportWidthPx: vw,
              documentScrollWidthPx: document.documentElement.scrollWidth,
            },
            fix: {
              verified: false,
              hint: isAbsEscape
                ? "Add position: relative (Tailwind: relative) to its containing element (" + parentHint + ") so the absolute/sr-only element stays clipped."
                : expandedScroller
                  ? "Add min-width: 0 (min-w-0) / max-width: 100% to the grid/flex parent (" + scrollerParentHint + ") and ensure any sr-only/absolute children inside the table have a position: relative ancestor."
                  : "Use max-w-full / responsive width or wrap horizontal lists in overflow-x-auto.",
            },
          });
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. mobile-input-zoom (<16px font-size on mobile text inputs/textareas triggers iOS Safari auto-zoom)
    //    Note: excludes <select> because modern iOS Safari (15+) renders native UIMenu pull-downs without zooming.
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkMobileInputZoom)} && isMobile) {
      const inputs = Array.from(
        document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea')
      );
      const zoomByGroup = new Map();
      for (const el of inputs) {
        // Disabled inputs cannot receive focus, so iOS Safari never zooms on them
        if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);

        const fontSize = parseFloat(cs.fontSize);
        if (fontSize > 0 && fontSize < 16) {
          const ref = B.getElementRef(el);
          const clsKey = typeof el.className === "string" && el.className.trim()
            ? el.className.trim().split(/\\s+/).sort().join(" ")
            : "";
          const groupKey = clsKey
            ? "mobile-input-zoom:cls:" + el.tagName + ":" + clsKey + ":" + fontSize.toFixed(1)
            : "mobile-input-zoom:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector);
          const existing = zoomByGroup.get(groupKey);
          if (existing) {
            existing.instances = (existing.instances || 1) + 1;
            continue;
          }

          const hash = B.stableHash(groupKey);
          const finding = {
            id: "mobile-input-zoom:" + ref.selector.replace(/\\s+/g, "").slice(0, 24) + "@mobile:" + hash,
            rule: "mobile-input-zoom",
            severity: "warn",
            confidence: "measured",
            conditions: ["mobile", "touch"],
            trigger: vpLabel,
            where: ref,
            instances: 1,
            symptom: "<" + ref.tag + "> has computed font-size " + fontSize.toFixed(1) + "px (<16px), which triggers iOS Safari auto-zoom on focus.",
            cause: "Mobile form control text size is below iOS Safari's 16px zoom threshold.",
            evidence: {
              fontSizePx: Number(fontSize.toFixed(1)),
              requiredFontSizePx: 16,
              viewport: vpLabel,
            },
            fix: {
              verified: false,
              hint: "Set text-base (16px) on mobile (e.g. text-base sm:text-sm).",
            },
          };
          zoomByGroup.set(groupKey, finding);
          findings.push(finding);
        }
      }
    }

    // ------------------------------------------------------------------
    // 3. hit-target: WCAG 2.5.8 target size (with spacing + user-agent exceptions) & occluded click targets
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkHitTarget)}) {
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
      const scopeRoot = pickTopmostVisibleDialog() || document;
      const interactiveSel = 'button, a[href], input:not([type="hidden"]), select, [role="button"], [role="tab"]';
      const controls = Array.from(scopeRoot.querySelectorAll(interactiveSel));

      // Pre-compute interactive target boxes for WCAG 2.5.8 24px spacing exception
      const allTargetBoxes = [];
      for (const c of controls) {
        if (!B.isVisible(c)) continue;
        if (c.disabled || c.getAttribute("aria-disabled") === "true") continue;
        const cr = c.getBoundingClientRect();
        if (cr.width < 4 || cr.height < 4) continue;
        allTargetBoxes.push({
          el: c,
          left: cr.left,
          top: cr.top,
          right: cr.right,
          bottom: cr.bottom,
          width: cr.width,
          height: cr.height,
          cx: (cr.left + cr.right) / 2,
          cy: (cr.top + cr.bottom) / 2,
        });
      }

      const passesWcagSpacingException = (el, r) => {
        const cx = (r.left + r.right) / 2;
        const cy = (r.top + r.bottom) / 2;
        const radius = 12; // 24px diameter circle centered on the undersized target
        for (const other of allTargetBoxes) {
          if (other.el === el || el.contains(other.el) || other.el.contains(el)) continue;
          // Check if our 24px circle touches the other target's bounding box
          const dx = Math.max(other.left - cx, 0, cx - other.right);
          const dy = Math.max(other.top - cy, 0, cy - other.bottom);
          if (Math.hypot(dx, dy) < radius) return false;
          // If the other target is also undersized (<24px), its 24px circle cannot intersect ours (<24px center-to-center)
          if ((other.width < 24 || other.height < 24) && Math.hypot(cx - other.cx, cy - other.cy) < 24) {
            return false;
          }
        }
        return true;
      };

      for (const el of controls) {
        if (!B.isVisible(el)) continue;
        if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;

        const r = el.getBoundingClientRect();
        const elCs = getComputedStyle(el);
        // WCAG 2.5.8 Inline exception: inline links inside running paragraph prose
        const isInlineProseLink =
          el.tagName === "A" && elCs.display === "inline" && Boolean(el.closest("p"));
        // WCAG 2.5.8 User Agent Control exception: native browser checkboxes, radios & range sliders at default UA sizing
        const isNativeCheckboxOrRadio =
          el.tagName === "INPUT" &&
          (elCs.appearance || elCs.webkitAppearance || "auto").toLowerCase() !== "none" &&
          (((el.type === "checkbox" || el.type === "radio") && r.width <= 20 && r.height <= 20) ||
            (el.type === "range" && r.height <= 24));

        // Account for ::before / ::after touch-target expanders AND enclosing <label> / clickable pill wrappers!
        const checkPseudoSize = (pseudo) => {
          const pcs = getComputedStyle(el, pseudo);
          if (!pcs || pcs.content === "none" || pcs.position !== "absolute") return { w: 0, h: 0 };
          return { w: parseFloat(pcs.width) || 0, h: parseFloat(pcs.height) || 0 };
        };
        const beforeSz = checkPseudoSize("::before");
        const afterSz = checkPseudoSize("::after");
        let effW = Math.max(r.width, beforeSz.w, afterSz.w);
        let effH = Math.max(r.height, beforeSz.h, afterSz.h);

        // Account for <label for="..."> or enclosing <label> on inputs AND role="checkbox"|"switch" buttons
        const role = el.getAttribute("role");
        const isToggleControl =
          el.tagName === "INPUT" ||
          el.tagName === "SELECT" ||
          el.tagName === "TEXTAREA" ||
          role === "checkbox" ||
          role === "switch" ||
          role === "radio";

        if (isToggleControl) {
          const enclosingLabel = el.closest("label");
          const forLabel = el.id ? document.querySelector('label[for="' + el.id.replace(/"/g, '\\\\"') + '"]') : null;
          const assocLabel = enclosingLabel || forLabel;
          if (assocLabel) {
            const lr = assocLabel.getBoundingClientRect();
            effW = Math.max(effW, lr.width);
            effH = Math.max(effH, lr.height);
          } else if (el.parentElement && (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA")) {
            const pr = el.parentElement.getBoundingClientRect();
            const pcs = getComputedStyle(el.parentElement);
            const looksLikeInputPill =
              (parseFloat(pcs.borderTopWidth) > 0 || pcs.backgroundColor !== "rgba(0, 0, 0, 0)") &&
              pr.height >= r.height &&
              pr.height <= 72 &&
              el.parentElement.querySelectorAll("input, button, a").length <= 2;
            if (looksLikeInputPill) {
              effW = Math.max(effW, pr.width);
              effH = Math.max(effH, pr.height);
            }
          }
        }

        // Check if an ancestor clickable <tr>/<li>/card already provides a generous >= 36px touch target
        const hasClickableRowAncestor = () => {
          let anc = el.parentElement;
          let depth = 0;
          while (anc && anc !== document.body && depth < 4) {
            if (anc.tagName === "TR" || anc.tagName === "LI" || anc.tagName === "ARTICLE") {
              const ar = anc.getBoundingClientRect();
              const acs = getComputedStyle(anc);
              const fKey = Object.keys(anc).find(k => k.startsWith("__reactProps$") || k.startsWith("__reactFiber$"));
              const hasReactClick = Boolean(
                fKey && (
                  (fKey.startsWith("__reactProps$") && typeof anc[fKey]?.onClick === "function") ||
                  (fKey.startsWith("__reactFiber$") && typeof anc[fKey]?.memoizedProps?.onClick === "function")
                ),
              );
              if ((hasReactClick || acs.cursor === "pointer") && ar.height >= 36 && ar.width >= 44) {
                return true;
              }
            }
            anc = anc.parentElement;
            depth++;
          }
          return false;
        };

        // If a compact button sits inside a tight segmented control track (e.g. Board | Table with 2-4px track padding),
        // measure the track height as the effective vertical tap zone.
        if (el.tagName === "BUTTON" && el.parentElement) {
          const pr = el.parentElement.getBoundingClientRect();
          const pcs = getComputedStyle(el.parentElement);
          const padY = (parseFloat(pcs.paddingTop) || 0) + (parseFloat(pcs.paddingBottom) || 0);
          const looksLikeSegmentedTrack =
            (parseFloat(pcs.borderTopWidth) > 0 || (pcs.backgroundColor !== "rgba(0, 0, 0, 0)" && pcs.backgroundColor !== "transparent")) &&
            padY > 0 &&
            padY <= 10 &&
            pr.height >= r.height &&
            pr.height <= 48 &&
            el.parentElement.querySelectorAll("button").length >= 2 &&
            el.parentElement.querySelectorAll("button").length <= 6;
          if (looksLikeSegmentedTrack) {
            effH = Math.max(effH, pr.height);
          }
        }

        // 3a. Small touch target on mobile:
        // Default mode enforces WCAG 2.5.8 (24px minimum WITH spacing, inline, and user-agent exceptions)
        // so sleek compact controls, native checkboxes, and spaced lone buttons/links are NEVER flagged!
        // strictA11y mode flags everything below 40px.
        const strictA11y = ${JSON.stringify(Boolean(opts.strictA11y))};
        const minTouchPx = strictA11y ? 40 : 24;
        const isCompactToggle = (role === "switch" || role === "checkbox") && effW >= 16 && effH >= 16;
        const passesSpacing = !strictA11y && passesWcagSpacingException(el, r);
        if (
          isMobile &&
          !isInlineProseLink &&
          !isNativeCheckboxOrRadio &&
          !isCompactToggle &&
          !passesSpacing &&
          !hasClickableRowAncestor() &&
          (effW < minTouchPx || effH < minTouchPx)
        ) {
          const ref = B.getElementRef(el);
          const key = "hit-target-size:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector);
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            findings.push({
              id: "hit-target:" + ref.selector.replace(/\\s+/g, "").slice(0, 24) + "@mobile-size:" + hash,
              rule: "hit-target",
              severity: "warn",
              confidence: "measured",
              conditions: ["mobile", "touch", "size"],
              trigger: vpLabel,
              where: ref,
              instances: 1,
              symptom: "Interactive <" + ref.tag + "> hit target is " + Math.round(effW) + "x" + Math.round(effH) + "px on mobile and crowded within 24px of a sibling target.",
              cause: "Crowded undersized control lacks an invisible ::after touch-target expander or 24px spacing.",
              evidence: {
                widthPx: Math.round(effW),
                heightPx: Math.round(effH),
                minimumPx: minTouchPx,
              },
              fix: {
                verified: false,
                hint: "Preserve visual compactness with an invisible ::after hit-area expander (relative after:absolute after:-inset-2) or increase spacing/size to at least " + minTouchPx + "px.",
              },
            });
          }
        }

        // 3b. Click occlusion via 5-point elementFromPoint grid (skip elements scrolled outside an overflow ancestor!)
        const isClippedByAncestor = () => {
          const cr = el.getBoundingClientRect();
          let cur = el.parentElement;
          while (cur && cur !== document.body && cur !== document.documentElement) {
            const pcs = getComputedStyle(cur);
            if (
              pcs.overflow === "hidden" || pcs.overflowX === "hidden" || pcs.overflowY === "hidden" ||
              pcs.overflow === "clip" || pcs.overflowX === "auto" || pcs.overflowX === "scroll" ||
              pcs.overflowY === "auto" || pcs.overflowY === "scroll"
            ) {
              const pr = cur.getBoundingClientRect();
              if (pr.width < 4 || pr.height < 4 || cr.right <= pr.left + 1 || cr.left >= pr.right - 1 || cr.bottom <= pr.top + 1 || cr.top >= pr.bottom - 1) {
                return true;
              }
            }
            cur = cur.parentElement;
          }
          return false;
        };
        if (isClippedByAncestor()) continue;

        // Skip elements inside a sticky/fixed hero section that gets intentionally covered on scroll
        let inStickySection = false;
        let sc = el.parentElement;
        while (sc && sc !== document.body) {
          if (getComputedStyle(sc).position === "sticky") {
            inStickySection = true;
            break;
          }
          sc = sc.parentElement;
        }
        if (inStickySection) {
          window.scrollTo(0, 0);
        } else {
          el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
        }
        const sr = el.getBoundingClientRect();
        if (sr.width >= 10 && sr.height >= 10 && sr.top >= 0 && sr.bottom <= vh && sr.left >= 0 && sr.right <= vw) {
          const pts = [
            [sr.left + sr.width * 0.5, sr.top + sr.height * 0.5],
            [sr.left + sr.width * 0.25, sr.top + sr.height * 0.25],
            [sr.left + sr.width * 0.75, sr.top + sr.height * 0.25],
            [sr.left + sr.width * 0.25, sr.top + sr.height * 0.75],
            [sr.left + sr.width * 0.75, sr.top + sr.height * 0.75],
          ];
          let blockedCount = 0;
          let blocker = null;
          for (const [px, py] of pts) {
            const hit = document.elementFromPoint(px, py);
            if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
              if (hit.closest('[role="status"], [aria-live]')) continue;
              // Ignore fixed/sticky navbars that only overlap because scrollIntoView moved the element underneath them
              let isStickyBar = false;
              let bc = hit;
              while (bc && bc !== document.body) {
                const bpos = getComputedStyle(bc).position;
                if ((bpos === "fixed" || bpos === "sticky") && window.scrollY > 0) {
                  isStickyBar = true;
                  break;
                }
                bc = bc.parentElement;
              }
              if (!isStickyBar) {
                blockedCount++;
                blocker = blocker || hit;
              }
            }
          }
          if (blockedCount >= 3 && blocker) {
            const ref = B.getElementRef(el);
            const blockerRef = B.getElementRef(blocker);
            const key = "hit-target-occluded:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              findings.push({
                id: "hit-target:" + ref.selector.replace(/\\s+/g, "").slice(0, 24) + "@occluded:" + hash,
                rule: "hit-target",
                severity: "error",
                confidence: "measured",
                conditions: [vpName, "occluded"],
                trigger: "elementFromPoint 5-point probe @ " + vpLabel,
                where: ref,
                instances: 1,
                symptom: "Interactive <" + ref.tag + "> is occluded at " + blockedCount + "/5 click points by <" + blockerRef.tag + "> (" + blockerRef.selector + ").",
                cause: "An overlapping layer or higher stacking context intercepts pointer events over this control.",
                evidence: {
                  blockedPoints: blockedCount,
                  totalPoints: 5,
                  blockerSelector: blockerRef.selector,
                  blockerZIndex: getComputedStyle(blocker).zIndex,
                },
                fix: {
                  verified: false,
                  hint: "Adjust z-index / stacking context or add pointer-events-none to decorative overlays (" + blockerRef.selector + ").",
                },
              });
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 4. touch-hover: CSSOM scan for :hover rules outside @media (hover: hover)
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkTouchHover)} && isMobile) {
      const unguardedHoverSelectors = [];

      const walkRules = (rules, inHoverGuard) => {
        for (const rule of Array.from(rules || [])) {
          if (rule.type === CSSRule.MEDIA_RULE) {
            const cond = (rule.conditionText || "").toLowerCase();
            const guarded = inHoverGuard || cond.includes("hover: hover") || cond.includes("hover:hover");
            walkRules(rule.cssRules, guarded);
          } else if (rule.type === CSSRule.SUPPORTS_RULE || rule.type === CSSRule.LAYER_BLOCK_RULE) {
            walkRules(rule.cssRules, inHoverGuard);
          } else if (rule.type === CSSRule.STYLE_RULE && rule.selectorText) {
            if (!inHoverGuard && rule.selectorText.includes(":hover")) {
              // Ignore pure cursor: pointer hover rules (no visual sticky highlight)
              const st = rule.style;
              const changesVisual = Boolean(
                st.backgroundColor || st.background || st.color || st.borderColor || st.opacity || st.boxShadow || st.transform
              );
              if (changesVisual) {
                unguardedHoverSelectors.push({
                  rawSelector: rule.selectorText,
                  baseSelector: rule.selectorText.replace(/:hover\\b/g, "").trim(),
                });
              }
            }
          }
        }
      };

      for (const sheet of Array.from(document.styleSheets)) {
        try {
          walkRules(sheet.cssRules, false);
        } catch {
          // cross-origin stylesheet
        }
      }

      // Deduplicate by CSS rule selector so 62 footer links collapse into 1 finding (×62 instances)!
      const matchedByRule = new Map();
      for (const entry of unguardedHoverSelectors) {
        if (!entry.baseSelector) continue;
        try {
          const els = Array.from(document.querySelectorAll(entry.baseSelector));
          for (const el of els) {
            if (!B.isVisible(el)) continue;
            const key = "touch-hover:" + entry.rawSelector.trim();
            if (!matchedByRule.has(key)) {
              matchedByRule.set(key, { ref: B.getElementRef(el), ruleSelector: entry.rawSelector, instances: 1 });
            } else {
              matchedByRule.get(key).instances++;
            }
          }
        } catch {
          // complex selector with pseudo-elements
        }
      }

      for (const [key, item] of matchedByRule.entries()) {
        if (seen.has(key)) continue;
        seen.add(key);
        const hash = B.stableHash(key);
        findings.push({
          id: "touch-hover:" + item.ref.selector.replace(/\\s+/g, "").slice(0, 24) + "@touch:" + hash,
          rule: "touch-hover",
          severity: "warn",
          confidence: "inferred",
          conditions: ["mobile", "touch", "hover"],
          trigger: "CSSOM audit @ " + vpLabel,
          where: item.ref,
          instances: item.instances,
          symptom: "Visual :hover rule (" + item.ruleSelector.slice(0, 60) + ") is not wrapped in @media (hover: hover) and will stick after taps on touch devices.",
          cause: "Author CSS applies visual hover styles unconditionally on coarse/touch pointers.",
          evidence: {
            cssSelector: item.ruleSelector.slice(0, 100),
          },
          fix: {
            verified: false,
            hint: "Wrap :hover rules in @media (hover: hover) and (pointer: fine) (or enable Tailwind hoverOnlyWhenSupported / v4 default hover variant).",
          },
        });
      }
    }

    // ------------------------------------------------------------------
    // 5. nested-interactive: invalid HTML5 interactive inside <button>/<a>
    //    AND decorative <svg> chevrons blocking clicks on sibling <select>
    // ------------------------------------------------------------------
    if (${JSON.stringify(Boolean(opts.checkNestedInteractive))}) {
      const pickTopmostDialogForNested = () => {
        const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], aside[class*="inspector"], [class*="drawer-backdrop"] > *, [class*="modal-backdrop"] > *, form.modal, div.modal')).filter(d => B.isVisible(d));
        if (dialogs.length === 0) return null;
        let best = dialogs[0];
        let bestZ = -Infinity;
        for (const d of dialogs) {
          let cur = d;
          let z = 0;
          while (cur && cur !== document.documentElement) {
            const parsed = parseInt(getComputedStyle(cur).zIndex, 10);
            if (Number.isFinite(parsed)) { z = parsed; break; }
            cur = cur.parentElement;
          }
          if (z >= bestZ) { bestZ = z; best = d; }
        }
        return best;
      };
      const nestedScope = pickTopmostDialogForNested() || document;
      const nestedSel = "button button, button a[href], button select, button input, button textarea, a[href] button, a[href] a[href], a[href] select, a[href] input, a[href] textarea";
      const flaggedSelects = new Set();
      for (const el of Array.from(nestedScope.querySelectorAll(nestedSel))) {
        if (!B.isVisible(el)) continue;
        const outer = el.parentElement?.closest("button, a[href]");
        if (!outer || !B.isVisible(outer)) continue;
        if (el.tagName === "SELECT") flaggedSelects.add(el);
        const ref = B.getElementRef(el);
        const outerRef = B.getElementRef(outer);
        const loc = (ref.source && ref.source.file !== "unknown" && ref.source.line > 0)
          ? (ref.source.file + ":" + ref.source.line)
          : ref.selector;
        const key = "nested-interactive:" + loc;
        if (seen.has(key)) continue;
        seen.add(key);
        const hash = B.stableHash(key);
        findings.push({
          id: "nested-interactive:" + ref.selector.replace(/\\s+/g, "").slice(0, 24) + ":" + hash,
          rule: "nested-interactive",
          severity: "error",
          confidence: "measured",
          conditions: [vpName],
          trigger: vpLabel,
          where: ref,
          instances: 1,
          symptom: "Interactive <" + ref.tag + "> is nested inside <" + outerRef.tag + "> (" + outerRef.selector + "), violating HTML5 and breaking clicks/chevrons.",
          cause: "Nesting a <select>, <input>, <button>, or <a> inside another <button> or <a> makes clicks on the wrapper padding or sibling icons hit the outer element instead of the inner control.",
          evidence: {
            outerTag: outerRef.tag,
            outerSelector: outerRef.selector,
            innerTag: ref.tag,
          },
          fix: {
            verified: false,
            hint: "Replace the outer <" + outerRef.tag + "> with a non-interactive <div> or <label> wrapper, make the <" + ref.tag + "> span the full hit area, and set pointer-events: none on decorative sibling icons/chevrons.",
          },
        });
      }

      // 5b. Blocked <select> chevron/icon: clicking a sibling <svg> chevron inside a compact <select> wrapper must target the <select>
      for (const sel of Array.from(nestedScope.querySelectorAll("select"))) {
        if (flaggedSelects.has(sel) || !B.isVisible(sel) || sel.disabled) continue;
        const parent = sel.parentElement;
        if (!parent || parent === document.body) continue;
        const pr = parent.getBoundingClientRect();
        const sr = sel.getBoundingClientRect();
        if (pr.height > 56 || pr.width > 460 || sr.width < 20 || sr.height < 8) continue;
        const pcs = getComputedStyle(parent);
        const hasFrame =
          (parseFloat(pcs.borderTopWidth) >= 1 && pcs.borderTopStyle !== "none") ||
          (pcs.backgroundColor !== "rgba(0, 0, 0, 0)" && pcs.backgroundColor !== "transparent");
        if (!hasFrame) continue;
        if (parent.querySelectorAll("button, a, input, select, textarea").length !== 1) continue;

        const svgs = Array.from(parent.children).filter(c => c.tagName && c.tagName.toLowerCase() === "svg" && B.isVisible(c));
        for (const svg of svgs) {
          const ir = svg.getBoundingClientRect();
          if (ir.width < 6 || ir.height < 6) continue;
          const cx = ir.left + ir.width / 2;
          const cy = ir.top + ir.height / 2;
          if (cx < 0 || cx >= vw || cy < 0 || cy >= vh) continue;
          const hit = document.elementFromPoint(cx, cy);
          if (hit && hit !== sel && !sel.contains(hit)) {
            const ref = B.getElementRef(sel);
            const loc = (ref.source && ref.source.file !== "unknown" && ref.source.line > 0)
              ? (ref.source.file + ":" + ref.source.line)
              : ref.selector;
            const key = "blocked-select-chevron:" + loc;
            if (seen.has(key)) break;
            seen.add(key);
            const hash = B.stableHash(key);
            findings.push({
              id: "nested-interactive:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@chevron:" + hash,
              rule: "nested-interactive",
              severity: "error",
              confidence: "measured",
              conditions: [vpName],
              trigger: vpLabel,
              where: ref,
              instances: 1,
              symptom: "Clicking the icon/chevron inside " + B.getSelector(parent) + " hits <" + hit.tagName.toLowerCase() + "> instead of <select>, so clicking the chevron does not open the dropdown.",
              cause: "Decorative sibling <svg> lacks pointer-events: none or the <select> does not extend under the chevron hit area.",
              evidence: {
                wrapperSelector: B.getSelector(parent),
                interceptedBy: hit.tagName.toLowerCase(),
                svgPointerEvents: getComputedStyle(svg).pointerEvents,
              },
              fix: {
                verified: false,
                hint: "Position the decorative chevron/icon with pointer-events: none inside a position: relative wrapper and make the <select> span width: 100%; height: 100% (with padding-right for the chevron) so clicking anywhere on the pill opens the native dropdown.",
              },
            });
            break;
          }
        }
      }
    }

    return findings;
  })()`);
}
