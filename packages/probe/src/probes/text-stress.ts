import type { Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";

export interface TextStressOptions {
  viewportName: string;
  checkFlexTruncate: boolean;
  checkFlexSquish: boolean;
  checkControlWrap: boolean;
}

/**
 * Slot-aware reversible text stress probe:
 *  - flex-truncate-min-w: stresses dynamic text inside flex rows, walks up to the exact
 *    flex item with `min-width: auto`, and counterfactually verifies `min-width: 0`.
 *  - flex-item-squish: detects avatars/icons/badges shrinking under sibling text stress,
 *    and counterfactually verifies `flex-shrink: 0`.
 *  - control-text-wrap: detects compact buttons/badges splitting awkwardly across lines.
 */
export async function runTextStressProbe(
  page: PageSession,
  opts: TextStressOptions,
): Promise<Finding[]> {
  if (!opts.checkFlexTruncate && !opts.checkFlexSquish && !opts.checkControlWrap) {
    return [];
  }

  const rawFindings = await page.evaluate<Finding[]>(`(() => {
    const B = window.__creak;
    const findings = [];
    const seen = new Set();
    const vpName = ${JSON.stringify(opts.viewportName)};
    const vpLabel = vpName + " (" + window.innerWidth + "x" + window.innerHeight + ")";

    // ------------------------------------------------------------------
    // 1. control-text-wrap: compact buttons / badges / tabs wrapping to 2+ lines
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkControlWrap)}) {
      const controlSel = 'button, a[role="button"], [role="tab"], [data-creak-control="pill"], span.badge, span[class*="rounded-full"]';
      const controls = Array.from(document.querySelectorAll(controlSel));
      for (const el of controls) {
        if (!B.isVisible(el)) continue;
        // Skip multi-block rich card buttons or buttons with explicit block children
        if (el.querySelector("p, div, h1, h2, h3, h4, ul, ol")) continue;
        // Exempt full-width accordion/disclosure triggers whose questions intentionally wrap on mobile
        if (el.hasAttribute("aria-controls") && el.getBoundingClientRect().width >= 180) continue;
        const cs = getComputedStyle(el);
        if (cs.whiteSpace === "nowrap") continue;
        // Exempt borderless, transparent text-link buttons inside tables/cards, block title buttons, or line-clamped text
        const clamp = cs.webkitLineClamp || cs.getPropertyValue("-webkit-line-clamp");
        if (clamp && clamp !== "none" && clamp !== "0") continue;
        const isFramelessTitleLink =
          (cs.borderTopWidth === "0px" || cs.borderTopStyle === "none") &&
          (cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.backgroundColor === "transparent") &&
          (Boolean(el.closest("td, article, [data-card]")) || cs.display === "block");
        if (isFramelessTitleLink) continue;

        const text = (el.innerText || "").trim();
        if (text.length < 3 || text.length > 48) continue;

        // Only flag when a SINGLE text node wraps onto 2+ lines (not when a button intentionally stacks
        // two separate child spans like a Workspace Title + Subtitle!)
        let maxSingleNodeLines = 0;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (!node.textContent || !node.textContent.trim()) continue;
          const pEl = node.parentElement;
          if (pEl && pEl !== el) {
            if (!B.isVisible(pEl)) continue;
            if (pEl.tagName === "SUP" || pEl.tagName === "SUB") continue;
            const pr = pEl.getBoundingClientRect();
            const pcs = getComputedStyle(pEl);
            if (pr.height <= 18 && pr.width <= 24 && /^\\d+$/.test(node.textContent.trim()) && parseFloat(pcs.fontSize) < parseFloat(cs.fontSize)) {
              continue;
            }
          }
          const nodeTops = [];
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            if (r.width < 2 || r.height < 2) continue;
            if (!nodeTops.some(top => Math.abs(top - r.top) < Math.max(4, r.height * 0.45))) {
              nodeTops.push(r.top);
            }
          }
          if (nodeTops.length > maxSingleNodeLines) maxSingleNodeLines = nodeTops.length;
        }

        if (maxSingleNodeLines >= 2) {
          const ref = B.getElementRef(el);
          const key = "control-text-wrap:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (seen.has(key)) continue;
          seen.add(key);

          const rect = el.getBoundingClientRect();
          const hash = B.stableHash(key);
          findings.push({
            id: "control-text-wrap:" + ref.selector.replace(/\\s+/g, "").slice(0, 28) + "@" + vpName + ":" + hash,
            rule: "control-text-wrap",
            severity: "warn",
            confidence: "measured",
            conditions: [vpName, "wrap"],
            trigger: vpLabel,
            where: ref,
            instances: 1,
            symptom: '<' + ref.tag + '> "' + text.slice(0, 36) + '" wraps onto ' + maxSingleNodeLines + ' lines (width ' + Math.round(rect.width) + 'px).',
            cause: "Control lacks whitespace-nowrap or its parent container is too narrow for the label.",
            evidence: {
              lineCount: maxSingleNodeLines,
              widthPx: Math.round(rect.width),
              heightPx: Math.round(rect.height),
              viewport: vpLabel,
            },
            fix: {
              verified: false,
              hint: "Add whitespace-nowrap (or widen the parent container / shorten the label).",
            },
          });
        }
      }
    }

    // ------------------------------------------------------------------
    // 1b. Already-collapsed <svg> icons (0px or <=4px width inside visible flex controls)
    //     and empty visible <button> elements with neither text nor a non-zero icon!
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkFlexSquish)}) {
      for (const svg of Array.from(document.querySelectorAll("svg"))) {
        const parent = svg.parentElement;
        if (!parent || !B.isVisible(parent)) continue;
        const scs = getComputedStyle(svg);
        if (scs.display === "none" || scs.visibility === "hidden" || parseFloat(scs.opacity) === 0) continue;
        const sr = svg.getBoundingClientRect();
        const pr = parent.getBoundingClientRect();
        const pcs = getComputedStyle(parent);
        const inFlex = pcs.display === "flex" || pcs.display === "inline-flex";
        if (pr.width >= 20 && pr.height >= 16 && (sr.width <= 3 || sr.height <= 3)) {
          const ref = B.getElementRef(parent);
          const key = "flex-item-squish:collapsed-svg:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            findings.push({
              id: "flex-item-squish:" + ref.selector.replace(/\\s+/g, "").slice(0, 24) + "@svg+" + vpName + ":" + hash,
              rule: "flex-item-squish",
              severity: "error",
              confidence: "measured",
              conditions: ["squish", "svg", vpName],
              trigger: vpLabel,
              where: ref,
              instances: 1,
              symptom: '<svg> icon inside <' + ref.tag + '> collapsed to ' + Math.round(sr.width) + '×' + Math.round(sr.height) + 'px' + (inFlex ? ' inside a flex row.' : '.'),
              cause: "Inline <svg> lacks explicit width/height or flex-shrink: 0 and gets crushed to 0px by sibling controls.",
              evidence: {
                svgWidthPx: Math.round(sr.width),
                svgHeightPx: Math.round(sr.height),
                parentWidthPx: Math.round(pr.width),
                viewport: vpLabel,
              },
              fix: {
                verified: false,
                hint: "Give the <svg> explicit width/height (e.g. w-4 h-4 shrink-0) and remove oversized fixed min-width on sibling controls.",
              },
            });
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2 & 3. Reversible slot-aware text stress inside flex rows
    //        -> flex-truncate-min-w + flex-item-squish (both counterfactually verified!)
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkFlexTruncate || opts.checkFlexSquish)}) {
      const STRESS_STRING = "bartholomew.van.der.bergen.longname@enterprise-subdomain.example.com";

      const isConstrainedSlot = (el, text) => {
        if (!text) return true;
        if (el.closest("kbd, code, pre, svg")) return true;
        // Skip 1-2 char avatar monograms ("JP", "BP") or pure numeric counters
        if (text.length <= 2) return true;
        if (/^[\\d.,$€£%:+\\-\\s]+$/.test(text)) return true;
        return false;
      };

      // Find flex-row containers (not flex-wrap) that hold multiple children or truncatable text
      const allEls = Array.from(document.querySelectorAll("*"));
      const flexRows = [];
      for (const el of allEls) {
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);
        if (
          (cs.display === "flex" || cs.display === "inline-flex") &&
          cs.flexDirection.startsWith("row") &&
          cs.flexWrap === "nowrap" &&
          el.children.length >= 1
        ) {
          const rect = el.getBoundingClientRect();
          if (rect.width >= 16 && rect.width <= window.innerWidth) {
            flexRows.push(el);
          }
        }
      }

      // Pass 1 (at-rest): Check ALL flex rows outside testedRowSigs & textTargets for square controls
      // (checkboxes, radios, icons, icon-only buttons) ALREADY squished horizontally at rest.
      // Zero layout flushes on healthy controls (only mutates flex-shrink when cr.width < cr.height - 1.5).
      if (${JSON.stringify(opts.checkFlexSquish)}) {
        for (const row of flexRows) {
          for (const child of Array.from(row.children)) {
            const ccs = getComputedStyle(child);
            if (ccs.display === "none" || ccs.visibility === "hidden" || parseFloat(ccs.opacity) < 0.05) continue;
            if (child.hasAttribute("hidden") || child.getAttribute("aria-hidden") === "true") continue;
            const origFlexShrink = ccs.flexShrink;
            if (origFlexShrink === "0") continue;
            const cr = child.getBoundingClientRect();
            if (cr.width >= 1 && !B.isVisible(child)) continue;
            if (cr.height < 12 || cr.height > 68 || cr.width < 0 || cr.width >= cr.height - 1.5) continue;
            const tagLow = child.tagName.toLowerCase();
            const isCheckOrRadio = tagLow === "input" && (child.type === "checkbox" || child.type === "radio");
            const isIconButton =
              tagLow === "button" &&
              Boolean(child.querySelector("svg, img")) &&
              (child.innerText || "").trim().length === 0;
            if (!(isCheckOrRadio || tagLow === "img" || tagLow === "svg" || isIconButton)) continue;

            const prevShrink = child.style.getPropertyValue("flex-shrink");
            const prevShrinkPriority = child.style.getPropertyPriority("flex-shrink");
            const docOverflowBefore = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
            const rowOverflowBefore = Math.max(0, row.scrollWidth - row.clientWidth);
            let widthFixed = cr.width;
            let docOverflowAfter = docOverflowBefore;
            let rowOverflowAfter = rowOverflowBefore;
            try {
              child.style.setProperty("flex-shrink", "0", "important");
              void row.offsetWidth;
              widthFixed = child.getBoundingClientRect().width;
              docOverflowAfter = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
              rowOverflowAfter = Math.max(0, row.scrollWidth - row.clientWidth);
            } finally {
              if (prevShrink) child.style.setProperty("flex-shrink", prevShrink, prevShrinkPriority);
              else child.style.removeProperty("flex-shrink");
            }
            if (widthFixed >= cr.width + 1.5 && Math.abs(widthFixed - cr.height) <= 2.5) {
              const verified =
                docOverflowAfter <= docOverflowBefore + 1 &&
                rowOverflowAfter <= rowOverflowBefore + 1;
              const ref = B.getElementRef(child);
              const key = "flex-item-squish:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
              if (!seen.has(key)) {
                seen.add(key);
                const hash = B.stableHash(key);
                findings.push({
                  id: "flex-item-squish:" + ref.selector.replace(/\\s+/g, "").slice(0, 26) + "@" + vpName + ":" + hash,
                  rule: "flex-item-squish",
                  severity: "error",
                  confidence: "measured",
                  conditions: ["rest", vpName],
                  trigger: "rest @ " + vpLabel,
                  where: ref,
                  instances: 1,
                  symptom: "Square control <" + ref.tag + "> is squished at rest to " + Math.round(cr.width) + "×" + Math.round(cr.height) + "px (restores to " + Math.round(widthFixed) + "×" + Math.round(cr.height) + "px with flex-shrink: 0).",
                  cause: "Flex item has flex-shrink: " + origFlexShrink + " instead of 0.",
                  evidence: {
                    baselineWidthPx: Math.round(widthFixed),
                    stressedWidthPx: Math.round(cr.width),
                    heightPx: Math.round(cr.height),
                    flexShrink: origFlexShrink,
                    overflowAfterPx: docOverflowAfter,
                    viewport: vpLabel,
                  },
                  fix: {
                    verified,
                    hint: verified
                      ? "Add shrink-0 (flex-shrink: 0) to <" + ref.tag + ">."
                      : "Add shrink-0 (flex-shrink: 0) to <" + ref.tag + "> and allow sibling text/container to wrap or shrink (min-w-0) so the row does not overflow.",
                    after: verified ? { widthPx: Math.round(widthFixed) } : undefined,
                  },
                });
              }
            }
          }
        }
      }

      // Pass 2 (synthetic text-stress): Inspect up to 40 distinct flex rows with stressable text targets
      const testedRowSigs = new Set();

      for (const row of flexRows) {
        if (row.getBoundingClientRect().width < 100) continue;
        const rowSig = B.getStyleSignature(row);
        if (testedRowSigs.has(rowSig)) continue;
        if (testedRowSigs.size >= 40) break;

        // Locate direct or nested single-line / truncatable text nodes inside this flex row
        const textTargets = [];
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        let tNode;
        while ((tNode = walker.nextNode())) {
          const raw = (tNode.textContent || "").trim();
          const parent = tNode.parentElement;
          if (!parent || !B.isVisible(parent)) continue;
          if (isConstrainedSlot(parent, raw)) continue;
          // Prioritize truncatable text (ellipsis / nowrap / overflow-hidden) or emails/names inside flex rows
          const pcs = getComputedStyle(parent);
          const wantsTruncate =
            pcs.textOverflow === "ellipsis" ||
            pcs.whiteSpace === "nowrap" ||
            pcs.overflowX === "hidden" ||
            pcs.overflowX === "clip";
          const looksDynamic =
            raw.includes("@") ||
            raw.includes("://") ||
            Boolean(parent.closest("td, li, article")) ||
            raw.length >= 22;
          if (wantsTruncate || looksDynamic) {
            textTargets.push({ node: tNode, el: parent, wantsTruncate, isStaticShort: !wantsTruncate && raw.length < 18, original: tNode.textContent });
          }
        }

        if (textTargets.length === 0) continue;
        testedRowSigs.add(rowSig);

        // Measure baseline geometry of row, clipping container, and fixed-size siblings (avatars/icons/badges)
        const rowRectBefore = row.getBoundingClientRect();
        const squishCandidates = [];
        for (const child of Array.from(row.children)) {
          if (!B.isVisible(child)) continue;
          const ccs = getComputedStyle(child);
          const cr = child.getBoundingClientRect();
          const tagLow = child.tagName.toLowerCase();
          const isCheckOrRadio = tagLow === "input" && (child.type === "checkbox" || child.type === "radio");
          const isSquareControl =
            isCheckOrRadio ||
            tagLow === "img" ||
            tagLow === "svg" ||
            (cr.height >= 14 && cr.height <= 68 && Math.abs(cr.width - cr.height) <= 4 && parseFloat(ccs.borderRadius) >= 4) ||
            (child.querySelector("svg, img") && cr.height >= 14 && cr.height <= 68 && cr.width <= 68);

          if (isSquareControl && cr.width >= 10) {
            squishCandidates.push({
              el: child,
              baseWidth: cr.width,
              baseHeight: cr.height,
              flexShrink: ccs.flexShrink,
            });
          }
        }

        // Stress the first relevant text slot (prefer one with truncate/ellipsis)
        const target = textTargets.find(t => t.wantsTruncate) || textTargets[0];
        const originalText = target.original;

        try {
          target.node.textContent = STRESS_STRING;
          // Force synchronous layout flush
          void row.offsetWidth;

          const rowRectAfter = row.getBoundingClientRect();
          const rowOverflow = row.scrollWidth - row.clientWidth;
          const targetRectAfter = target.el.getBoundingClientRect();
          const bleedRight = targetRectAfter.right - rowRectBefore.right;
          const rowExpanded = rowRectAfter.width - rowRectBefore.width;

          // --- Check A: flex-truncate-min-w ---
          if (
            ${JSON.stringify(opts.checkFlexTruncate)} &&
            target.wantsTruncate &&
            (rowOverflow > 4 || bleedRight > 4 || rowExpanded > 8)
          ) {
            // Walk up from target.el and test EVERY non-scroll-container flex/grid ancestor
            // (per Flexbox §4.5, overflow:hidden scroll containers already don't have automatic min-width:auto!)
            const candidateAncestors = [];
            let cur = target.el;
            while (cur && cur !== document.body) {
              const parent = cur.parentElement;
              if (parent) {
                const pcs = getComputedStyle(parent);
                const ccs = getComputedStyle(cur);
                const isFlexRowParent =
                  (pcs.display === "flex" || pcs.display === "inline-flex") &&
                  pcs.flexDirection.startsWith("row");
                const isGridParent = pcs.display === "grid" || pcs.display === "inline-grid";
                const isScrollContainer =
                  ccs.overflowX === "hidden" ||
                  ccs.overflowX === "clip" ||
                  ccs.overflowX === "auto" ||
                  ccs.overflowX === "scroll";
                if (
                  (isFlexRowParent || isGridParent) &&
                  !isScrollContainer &&
                  (ccs.minWidth === "auto" || ccs.minWidth === "")
                ) {
                  candidateAncestors.push(cur);
                }
              }
              if (cur === row) break;
              cur = parent;
            }

            let culprit = null;
            let verified = false;
            let overflowAfter = rowOverflow;
            for (const cand of candidateAncestors) {
              const prevMinW = cand.style.getPropertyValue("min-width");
              const prevMinWPriority = cand.style.getPropertyPriority("min-width");
              try {
                cand.style.setProperty("min-width", "0px", "important");
                void row.offsetWidth;
                const ovAfter = row.scrollWidth - row.clientWidth;
                const bleedAfter = target.el.getBoundingClientRect().right - rowRectBefore.right;
                const expandedAfter = row.getBoundingClientRect().width - rowRectBefore.width;
                if (ovAfter <= 2 && bleedAfter <= 2 && expandedAfter <= 4) {
                  culprit = cand;
                  verified = true;
                  overflowAfter = ovAfter;
                  break;
                }
              } finally {
                if (prevMinW) cand.style.setProperty("min-width", prevMinW, prevMinWPriority);
                else cand.style.removeProperty("min-width");
              }
            }

            if (culprit && verified) {
                const culpritRef = B.getElementRef(culprit);
                const targetRef = B.getElementRef(target.el);
                const key = "flex-truncate-min-w:" + (culpritRef.source ? culpritRef.source.file + ":" + culpritRef.source.line : culpritRef.selector) + ":" + vpName;
                if (!seen.has(key)) {
                  seen.add(key);
                  const hash = B.stableHash(key);
                  const overflowPx = Math.round(Math.max(rowOverflow, bleedRight, rowExpanded));
                  findings.push({
                    id: "flex-truncate-min-w:" + culpritRef.selector.replace(/\\s+/g, "").slice(0, 26) + "@" + vpName + ":" + hash,
                    rule: "flex-truncate-min-w",
                    severity: "error",
                    confidence: "measured",
                    conditions: ["text-stress", vpName],
                    trigger: "text-stress (unbroken email) @ " + vpLabel,
                    where: culpritRef,
                    instances: 1,
                    symptom: "Child <" + targetRef.tag + "> failed to truncate under long text and overflowed by +" + overflowPx + "px.",
                    cause: "Flex-row item wrapper <" + culpritRef.tag + "> has computed min-width: auto, preventing flex shrinking below intrinsic content width.",
                    evidence: {
                      overflowBeforePx: overflowPx,
                      overflowAfterPx: Math.max(0, Math.round(overflowAfter)),
                      childSelector: targetRef.selector,
                      viewport: vpLabel,
                    },
                    fix: {
                      verified: true,
                      hint: "Add min-w-0 (min-width: 0) to <" + culpritRef.tag + "> (" + (culpritRef.source ? culpritRef.source.file + ":" + culpritRef.source.line : culpritRef.selector) + ").",
                      after: { overflowPx: Math.max(0, Math.round(overflowAfter)) },
                    },
                  });
                }
            }
          }

          // --- Check B: flex-item-squish ---
          if (${JSON.stringify(opts.checkFlexSquish)}) {
            for (const cand of squishCandidates) {
              if (cand.el.contains(target.el)) continue;
              const crAfter = cand.el.getBoundingClientRect();
              if (crAfter.width < cand.baseWidth * 0.92 && cand.flexShrink !== "0") {
                // Counterfactual verification: apply flex-shrink: 0 live and re-measure
                const prevShrink = cand.el.style.getPropertyValue("flex-shrink");
                const prevShrinkPriority = cand.el.style.getPropertyPriority("flex-shrink");
                const docOverflowBefore = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
                const rowOverflowBefore = Math.max(0, row.scrollWidth - row.clientWidth);
                let verified = false;
                let widthFixed = crAfter.width;
                let docOverflowAfter = docOverflowBefore;
                let rowOverflowAfter = rowOverflowBefore;
                try {
                  cand.el.style.setProperty("flex-shrink", "0", "important");
                  void row.offsetWidth;
                  widthFixed = cand.el.getBoundingClientRect().width;
                  docOverflowAfter = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
                  rowOverflowAfter = Math.max(0, row.scrollWidth - row.clientWidth);
                  verified =
                    widthFixed >= cand.baseWidth * 0.98 &&
                    docOverflowAfter <= docOverflowBefore + 1 &&
                    rowOverflowAfter <= rowOverflowBefore + 1;
                } finally {
                  if (prevShrink) cand.el.style.setProperty("flex-shrink", prevShrink, prevShrinkPriority);
                  else cand.el.style.removeProperty("flex-shrink");
                }

                const ref = B.getElementRef(cand.el);
                const key = "flex-item-squish:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
                if (!seen.has(key)) {
                  seen.add(key);
                  const hash = B.stableHash(key);
                  findings.push({
                    id: "flex-item-squish:" + ref.selector.replace(/\\s+/g, "").slice(0, 26) + "@" + vpName + ":" + hash,
                    rule: "flex-item-squish",
                    severity: "error",
                    confidence: "measured",
                    conditions: ["text-stress", vpName],
                    trigger: "text-stress (long sibling) @ " + vpLabel,
                    where: ref,
                    instances: 1,
                    symptom: "Fixed-size <" + ref.tag + "> squished from " + Math.round(cand.baseWidth) + "px to " + Math.round(crAfter.width) + "px when sibling text grew.",
                    cause: "Flex item has flex-shrink: " + cand.flexShrink + " instead of 0.",
                    evidence: {
                      baselineWidthPx: Math.round(cand.baseWidth),
                      stressedWidthPx: Math.round(crAfter.width),
                      flexShrink: cand.flexShrink,
                      overflowAfterPx: docOverflowAfter,
                      viewport: vpLabel,
                    },
                    fix: {
                      verified,
                      hint: verified
                        ? "Add shrink-0 (flex-shrink: 0) to <" + ref.tag + ">."
                        : "Add shrink-0 (flex-shrink: 0) to <" + ref.tag + "> and allow sibling text/container to wrap or shrink (min-w-0) so the row does not overflow.",
                      after: verified ? { widthPx: Math.round(widthFixed) } : undefined,
                    },
                  });
                }
              }
            }
          }
        } finally {
          target.node.textContent = originalText;
        }
      }
    }

    return findings;
  })()`);

  return rawFindings;
}
