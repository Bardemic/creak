import type { Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";

export interface VisualRhythmOptions {
  viewportName: string;
  checkRowColumnAlignment: boolean;
  checkIconTextAlignment: boolean;
  checkControlInsetAlignment?: boolean;
  checkSiblingControls: boolean;
  checkRaggedCards: boolean;
  checkNestedRadius: boolean;
  checkTruncatedTooltip: boolean;
}

/**
 * Geometric Visual Craft & Alignment Probe (100% deterministic DOM geometry + computed styles):
 *  1. row-column-misalignment: repeated list/feed rows whose inner columns jag horizontally across rows
 *     (catches BOTH flex-row lists AND per-row CSS grids with an `auto` track stealing width from `fr` columns!)
 *  2. icon-text-misalignment: inline SVG icon vertically off-center from its adjacent single-line text label
 *  3. inconsistent-sibling-controls: framed buttons/inputs/selects in the same toolbar row with mismatched heights
 *  4. ragged-card-heights: side-by-side equal-width cards with uneven heights or jagged bottom CTA buttons
 *  5. nested-border-radius: non-concentric nested corners (innerRadius >= outerRadius inside a padded container)
 *  6. truncated-without-tooltip: ellipsis-truncated data text lacking a `title` / tooltip to reveal full content
 */
export async function runVisualRhythmProbe(
  page: PageSession,
  opts: VisualRhythmOptions,
): Promise<Finding[]> {
  if (
    !opts.checkRowColumnAlignment &&
    !opts.checkIconTextAlignment &&
    !opts.checkControlInsetAlignment &&
    !opts.checkSiblingControls &&
    !opts.checkRaggedCards &&
    !opts.checkNestedRadius &&
    !opts.checkTruncatedTooltip
  ) {
    return [];
  }

  return page.evaluate<Finding[]>(`(() => {
    const B = window.__creak;
    const out = [];
    const seen = new Set();
    const vpName = ${JSON.stringify(opts.viewportName)};
    const vpLabel = vpName + " (" + window.innerWidth + "x" + window.innerHeight + ")";

    const hasFrame = (el, cs) => {
      const hasBorder = (parseFloat(cs.borderTopWidth) || 0) >= 1 && cs.borderTopStyle !== "none";
      const hasBg = Boolean(cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent");
      return hasBorder || hasBg;
    };

    // ------------------------------------------------------------------
    // 1. row-column-misalignment: repeated multi-column list/feed rows jagging horizontally
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkRowColumnAlignment)}) {
      const containers = Array.from(document.querySelectorAll("ul, ol, div, section"));
      for (const container of containers) {
        if (!B.isVisible(container)) continue;
        const rows = Array.from(container.children).filter(c => B.isVisible(c));
        if (rows.length < 3 || rows.length > 60) continue;

        const firstTag = rows[0].tagName;
        if (!rows.every(r => r.tagName === firstTag)) continue;

        const rowRects = rows.map(r => r.getBoundingClientRect());
        // Must be a vertical stack of equal-width rows aligned on the left
        const baseLeft = rowRects[0].left;
        const baseWidth = rowRects[0].width;
        if (baseWidth < 420) continue;
        let isVerticalStack = true;
        for (let i = 0; i < rowRects.length; i++) {
          if (Math.abs(rowRects[i].left - baseLeft) > 3 || Math.abs(rowRects[i].width - baseWidth) > 5) {
            isVerticalStack = false;
            break;
          }
          if (i > 0 && rowRects[i].top < rowRects[i - 1].bottom - 4) {
            isVerticalStack = false;
            break;
          }
        }
        if (!isVerticalStack) continue;

        // Rows must share the same direct visible child count (>= 3 columns) laid out horizontally
        const rowChildren = rows.map(r => Array.from(r.children).filter(ch => B.isVisible(ch)));
        const colCount = rowChildren[0].length;
        if (colCount < 3 || colCount > 8) continue;
        if (!rowChildren.every(ch => ch.length === colCount)) continue;

        // Confirm EVERY row's children sit horizontally left-to-right (wrapped rows are a wrap issue, not column misalignment)
        // AND require columns to fill the row (CSS grid OR last child within 24px of row's right content edge — skips activity feeds!)
        const rowCs = getComputedStyle(rows[0]);
        const isPerRowGrid = rowCs.display === "grid" || rowCs.display === "inline-grid";
        let isHorizontalCols = true;
        let spansRow = isPerRowGrid;
        let allSpanRow = true;
        for (let r = 0; r < rows.length; r++) {
          const rRects = rowChildren[r].map(ch => ch.getBoundingClientRect());
          for (let c = 1; c < colCount; c++) {
            if (rRects[c].left < rRects[c - 1].right - 4) {
              isHorizontalCols = false;
              break;
            }
          }
          if (!isHorizontalCols) break;
          if (!isPerRowGrid) {
            const rcs = getComputedStyle(rows[r]);
            const contentRight = rowRects[r].right - (parseFloat(rcs.paddingRight) || 0) - (parseFloat(rcs.borderRightWidth) || 0);
            if (contentRight - rRects[colCount - 1].right > 24) {
              allSpanRow = false;
            }
          }
        }
        if (!isHorizontalCols) continue;
        if (!isPerRowGrid) spansRow = allSpanRow;
        if (!spansRow) continue;

        // Measure horizontal jitter across rows for each inner column.
        // Skip columns that are cleanly right-aligned (rightSpread < 4) or center-aligned (centerSpread < 4)!
        let worstCol = -1;
        let worstSpread = 0;
        let worstMin = 0;
        let worstMax = 0;

        for (let c = 1; c < colCount; c++) {
          let minL = Infinity, maxL = -Infinity;
          let minR = Infinity, maxR = -Infinity;
          let minC = Infinity, maxC = -Infinity;
          for (let r = 0; r < rows.length; r++) {
            const cr = rowChildren[r][c].getBoundingClientRect();
            const mid = (cr.left + cr.right) / 2;
            if (cr.left < minL) minL = cr.left;
            if (cr.left > maxL) maxL = cr.left;
            if (cr.right < minR) minR = cr.right;
            if (cr.right > maxR) maxR = cr.right;
            if (mid < minC) minC = mid;
            if (mid > maxC) maxC = mid;
          }
          const leftSpread = maxL - minL;
          const rightSpread = maxR - minR;
          const centerSpread = maxC - minC;
          if (rightSpread < 4 || centerSpread < 4) continue;
          if (leftSpread >= 6 && leftSpread <= 220 && leftSpread > worstSpread) {
            worstSpread = leftSpread;
            worstCol = c;
            worstMin = minL;
            worstMax = maxL;
          }
        }

        if (worstCol !== -1) {
          // Measure the widest variable-width column across rows so the fix hint gives an exact minimum px width
          // (preventing agents from picking a track that wraps multi-badge cells!).
          let varColIdx = -1;
          let varColWidthSpread = 0;
          let varColMaxW = 0;
          for (let c = 0; c < colCount; c++) {
            let minW = Infinity, maxW = 0;
            for (let r = 0; r < rows.length; r++) {
              const w = rowChildren[r][c].getBoundingClientRect().width;
              if (w < minW) minW = w;
              if (w > maxW) maxW = w;
            }
            const wSpread = maxW - minW;
            if (wSpread > varColWidthSpread) {
              varColWidthSpread = wSpread;
              varColIdx = c;
              varColMaxW = maxW;
            }
          }
          const recommendedTrackPx = varColMaxW > 0 ? Math.ceil((varColMaxW + 8) / 4) * 4 : 0;

          // Blame the row element itself (not a shared child component like <Badge /> in ui.tsx!)
          const ref = B.getElementRef(rows[0]);
          const containerRef = B.getElementRef(container);
          const key = "row-column-misalignment:" + (containerRef.source ? containerRef.source.file + ":" + containerRef.source.line : containerRef.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            out.push({
              id: "row-column-misalignment:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@" + vpName + ":" + hash,
              rule: "row-column-misalignment",
              severity: "warn",
              confidence: "measured",
              conditions: ["alignment", vpName],
              trigger: vpLabel,
              where: ref,
              instances: rows.length,
              symptom: "Column " + (worstCol + 1) + " of " + colCount + " jags horizontally by " + Math.round(worstSpread) + "px across " + rows.length + " rows (x=" + Math.round(worstMin) + "px–" + Math.round(worstMax) + "px).",
              cause: isPerRowGrid
                ? "Each row defines an independent CSS grid with a content-sized track (e.g. auto), causing fr columns to shift width per row."
                : "Repeated list rows use flex/content-sized tracks instead of fixed/shared column tracks, breaking vertical scan alignment.",
              evidence: {
                columnIndex: worstCol + 1,
                totalColumns: colCount,
                rowCount: rows.length,
                horizontalSpreadPx: Math.round(worstSpread),
                variableColumnIndex: varColIdx >= 0 ? varColIdx + 1 : undefined,
                recommendedMinTrackPx: recommendedTrackPx || undefined,
                rowDisplay: rowCs.display,
                gridTemplateColumns: isPerRowGrid ? rowCs.gridTemplateColumns : undefined,
              },
              fix: {
                verified: false,
                hint: isPerRowGrid
                  ? "Size variable column " + (varColIdx >= 0 ? varColIdx + 1 : colCount) + " to >= " + (recommendedTrackPx || 240) + "px (so badges/chips never wrap; keep uniform trailing action tracks auto), or use a shared <table> / CSS subgrid."
                  : "Use a CSS grid with fixed/consistent track widths" + (recommendedTrackPx ? " (>= " + recommendedTrackPx + "px for variable column " + (varColIdx + 1) + ")" : "") + " or a semantic <table> so columns align cleanly across rows.",
              },
            });
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. icon-text-misalignment: inline SVG icon vertically off-center from single-line text
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkIconTextAlignment)}) {
      const els = Array.from(document.querySelectorAll('button, a[href], [role="tab"], h1, h2, h3, h4, span, div'));
      let checked = 0;
      for (const el of els) {
        if (checked > 120) break;
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);
        const isFlexRow = (cs.display === "flex" || cs.display === "inline-flex") && cs.flexDirection.startsWith("row");
        if (!isFlexRow && cs.display !== "inline" && cs.display !== "inline-block") continue;
        if (el.children.length > 4) continue;

        const svg = Array.from(el.children).find(c => c.tagName.toLowerCase() === "svg" && B.isVisible(c));
        if (!svg) continue;
        const sr = svg.getBoundingClientRect();
        if (sr.width < 10 || sr.height < 10 || sr.width > 28 || sr.height > 28) continue;

        // Find single-line adjacent text rect inside this element
        let textRect = null;
        let multiLine = false;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = walker.nextNode())) {
          if (!n.textContent || n.textContent.trim().length < 2) continue;
          if (n.parentElement && n.parentElement.closest("svg")) continue;
          const r = document.createRange();
          r.selectNodeContents(n);
          const rects = Array.from(r.getClientRects()).filter(x => x.width >= 4 && x.height >= 6);
          if (rects.length > 1) {
            // Check if genuinely multi-line
            const tops = [];
            for (const rr of rects) {
              if (!tops.some(t => Math.abs(t - rr.top) < 5)) tops.push(rr.top);
            }
            if (tops.length > 1) { multiLine = true; break; }
          }
          if (rects.length >= 1 && !textRect) textRect = rects[0];
        }
        if (multiLine || !textRect) continue;

        // Must be horizontally adjacent on the same line (not stacked above/below!)
        const horizGap = Math.max(textRect.left - sr.right, sr.left - textRect.right);
        if (horizGap < -2 || horizGap > 24) continue;
        const svgMidY = (sr.top + sr.bottom) / 2;
        const textMidY = (textRect.top + textRect.bottom) / 2;
        const vertDiff = Math.abs(svgMidY - textMidY);
        if (vertDiff >= Math.max(sr.height, textRect.height)) continue;

        if (vertDiff >= 3.5) {
          checked++;
          let verified = false;
          let afterDiff = vertDiff;
          if (isFlexRow && cs.alignItems !== "center") {
            const prevAlign = el.style.getPropertyValue("align-items");
            try {
              el.style.setProperty("align-items", "center", "important");
              void el.offsetHeight;
              const srAfter = svg.getBoundingClientRect();
              const walker2 = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              let trAfter = null;
              let n2;
              while ((n2 = walker2.nextNode())) {
                if (n2.textContent && n2.textContent.trim().length >= 2 && !n2.parentElement?.closest("svg")) {
                  const r2 = document.createRange();
                  r2.selectNodeContents(n2);
                  trAfter = Array.from(r2.getClientRects()).find(x => x.width >= 4 && x.height >= 6);
                  if (trAfter) break;
                }
              }
              if (trAfter) {
                afterDiff = Math.abs((srAfter.top + srAfter.bottom) / 2 - (trAfter.top + trAfter.bottom) / 2);
                verified = afterDiff <= 1.5;
              }
            } finally {
              if (prevAlign) el.style.setProperty("align-items", prevAlign);
              else el.style.removeProperty("align-items");
            }
          }

          if (verified || (!isFlexRow && vertDiff >= 4.5)) {
            const ref = B.getElementRef(el);
            const key = "icon-text-misalignment:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "icon-text-misalignment:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@" + vpName + ":" + hash,
                rule: "icon-text-misalignment",
                severity: "warn",
                confidence: "measured",
                conditions: ["alignment", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: "Icon inside <" + ref.tag + "> is vertically off-center from its label by " + vertDiff.toFixed(1) + "px.",
                cause: isFlexRow
                  ? "Flex row uses align-items: " + cs.alignItems + " instead of center."
                  : "Inline <svg> sits on the text baseline instead of vertically centering with its label.",
                evidence: {
                  verticalOffsetPx: Number(vertDiff.toFixed(1)),
                  afterOffsetPx: verified ? Number(afterDiff.toFixed(1)) : undefined,
                  alignItems: cs.alignItems,
                },
                fix: {
                  verified,
                  hint: isFlexRow
                    ? "Add items-center (align-items: center) to <" + ref.tag + ">."
                    : "Wrap icon and label in inline-flex items-center gap-1.5.",
                  after: verified ? { verticalOffsetPx: Number(afterDiff.toFixed(1)) } : undefined,
                },
              });
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2b. control-inset-alignment: custom-styled native <select> chevron jammed against right border
    //     OR positioned icon/chevron hugging border / vertically off-center inside a framed control
    // ------------------------------------------------------------------
    if (${JSON.stringify(Boolean(opts.checkControlInsetAlignment))}) {
      // Case A: Custom-styled native <select> still using appearance: auto / menulist
      for (const selEl of Array.from(document.querySelectorAll("select"))) {
        if (!B.isVisible(selEl)) continue;
        // Skip multi-select listboxes (<select multiple> or size > 1), which have no dropdown chevron
        if (selEl.multiple || (selEl.size && selEl.size > 1)) continue;
        const cs = getComputedStyle(selEl);
        const app = (cs.appearance || cs.webkitAppearance || "auto").toLowerCase();
        if (app === "none") continue;
        // Only flag custom-styled selects (author gave it custom border, radius, and horizontal padding)
        const hasBorder = (parseFloat(cs.borderRightWidth) || 0) >= 1 && cs.borderRightStyle !== "none";
        const rad = parseFloat(cs.borderTopRightRadius) || 0;
        const padL = parseFloat(cs.paddingLeft) || 0;
        const r = selEl.getBoundingClientRect();
        if (hasBorder && rad >= 4 && padL >= 8 && r.height >= 26 && r.width >= 60) {
          const ref = B.getElementRef(selEl);
          const key = "control-inset-alignment:native-select:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            out.push({
              id: "control-inset-alignment:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@select:" + hash,
              rule: "control-inset-alignment",
              severity: "warn",
              confidence: "measured",
              conditions: ["alignment", "select", vpName],
              trigger: vpLabel,
              where: ref,
              instances: 1,
              symptom: "Custom-styled <select> uses native browser appearance (" + app + "), pinning its dropdown chevron ~2px against the right border (unbalanced with " + Math.round(padL) + "px left padding).",
              cause: "Native <select> ignores right padding for its OS chevron unless appearance: none is set with a custom positioned chevron.",
              evidence: {
                appearance: app,
                paddingLeftPx: Math.round(padL),
                paddingRightPx: Math.round(parseFloat(cs.paddingRight) || 0),
                borderRadiusPx: Math.round(rad),
              },
              fix: {
                verified: false,
                hint: "Add appearance-none pr-8 to <select> inside a relative wrapper and place a pointer-events-none chevron icon at right-" + (padL >= 11 ? "3" : "2.5") + " (matching left padding).",
              },
            });
          }
        }
      }

      // Case B: Positioned custom <svg> icon/chevron hugging a control's border or vertically off-center
      const wrappers = Array.from(document.querySelectorAll("div, label, button"));
      for (const wrap of wrappers) {
        if (!B.isVisible(wrap)) continue;
        const wcs = getComputedStyle(wrap);
        // Support both framed wrappers AND unframed position:relative wrappers around a framed <select>/<input>
        const innerControl = !hasFrame(wrap, wcs)
          ? wrap.querySelector(":scope > select, :scope > input:not([type='hidden'])")
          : null;
        const frameEl = hasFrame(wrap, wcs)
          ? wrap
          : innerControl && B.isVisible(innerControl) && hasFrame(innerControl, getComputedStyle(innerControl))
            ? innerControl
            : null;
        if (!frameEl) continue;
        const fcs = getComputedStyle(frameEl);
        const wr = frameEl.getBoundingClientRect();
        if (wr.height < 24 || wr.height > 56 || wr.width < 48) continue;
        const bwR = parseFloat(fcs.borderRightWidth) || 0;
        const bwL = parseFloat(fcs.borderLeftWidth) || 0;
        const padL = parseFloat(fcs.paddingLeft) || 0;
        const padR = parseFloat(fcs.paddingRight) || 0;

        for (const svg of Array.from(wrap.querySelectorAll(":scope > svg"))) {
          if (!B.isVisible(svg)) continue;
          const scs = getComputedStyle(svg);
          if (scs.position !== "absolute") continue;
          const sr = svg.getBoundingClientRect();
          if (sr.width < 8 || sr.width > 24) continue;
          // Must sit strictly inside the control frame (skips floating notification dots / corner badges anchored outside the border!)
          if (sr.left < wr.left - 1 || sr.right > wr.right + 1 || sr.top < wr.top - 1 || sr.bottom > wr.bottom + 1) continue;

          const rightInset = (wr.right - bwR) - sr.right;
          const leftInset = sr.left - (wr.left + bwL);
          const midYDiff = Math.abs((sr.top + sr.bottom) / 2 - (wr.top + wr.bottom) / 2);

          const huggingRight = rightInset >= -2 && rightInset < 4 && padL >= 9;
          const huggingLeft = leftInset >= -2 && leftInset < 4 && padR >= 9;
          if (huggingRight || huggingLeft || midYDiff >= 3.5) {
            const ref = B.getElementRef(svg);
            const key = "control-inset-alignment:svg:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              const detail = huggingRight
                ? "sits only " + Math.round(rightInset) + "px from the right border (vs " + Math.round(padL) + "px left padding)"
                : huggingLeft
                  ? "sits only " + Math.round(leftInset) + "px from the left border"
                  : "is vertically off-center by " + midYDiff.toFixed(1) + "px inside its control";
              out.push({
                id: "control-inset-alignment:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@icon:" + hash,
                rule: "control-inset-alignment",
                severity: "warn",
                confidence: "measured",
                conditions: ["alignment", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: "Positioned control icon <svg> " + detail + ".",
                cause: "Absolute icon inset does not match the control's horizontal padding or vertical center.",
                evidence: {
                  rightInsetPx: Math.round(rightInset),
                  leftInsetPx: Math.round(leftInset),
                  verticalOffsetPx: Number(midYDiff.toFixed(1)),
                },
                fix: {
                  verified: false,
                  hint: "Center with top-1/2 -translate-y-1/2 and align horizontal inset (e.g. right-2.5 / right-3) with the control's padding.",
                },
              });
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 3. inconsistent-sibling-controls: framed toolbar controls on the same row with mismatched heights
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkSiblingControls)}) {
      const rows = Array.from(
        document.querySelectorAll(
          'header div, section div, main div, form div, form footer, [role="dialog"] div, [role="dialog"] footer, dialog div, dialog footer, [aria-modal="true"] div, [aria-modal="true"] footer, .modal div, .modal footer',
        ),
      );
      for (const row of rows) {
        if (!B.isVisible(row)) continue;
        if (row.closest("nav")) continue;
        const cs = getComputedStyle(row);
        if ((cs.display !== "flex" && cs.display !== "inline-flex") || !cs.flexDirection.startsWith("row")) continue;

        const directKids = Array.from(row.children).filter(c => B.isVisible(c));
        if (directKids.length < 2 || directKids.length > 8) continue;

        const controls = [];
        for (const kid of directKids) {
          if (kid.tagName === "SELECT" && (kid.multiple || (kid.size && kid.size > 1))) continue;
          const kcs = getComputedStyle(kid);
          const hasExplicitBorder = (parseFloat(kcs.borderTopWidth) || 0) >= 1 && kcs.borderTopStyle !== "none";
          const isControlTag =
            kid.matches('button, input:not([type="hidden"]), select') ||
            (kid.matches("a[href]") && hasExplicitBorder) ||
            (kid.matches("label, div") && kid.children.length <= 3 && Boolean(kid.querySelector('input:not([type="hidden"]), select')));
          if (!isControlTag) continue;
          if (!hasFrame(kid, kcs)) continue;
          const r = kid.getBoundingClientRect();
          if (r.height < 22 || r.height > 54 || r.width < 22) continue;
          // Skip circular icon-only avatars or segmented pill wrappers
          if (Math.abs(r.width - r.height) <= 2 && parseFloat(kcs.borderRadius) >= r.height / 2 - 1) continue;
          controls.push({ el: kid, rect: r, tag: kid.tagName.toLowerCase() });
        }

        // Only flag genuine toolbars where most direct children are framed controls (not heterogeneous layout rows!)
        if (controls.length < 2 || controls.length / directKids.length < 0.6) continue;
        // Group controls that sit on the same horizontal visual row
        const firstMidY = (controls[0].rect.top + controls[0].rect.bottom) / 2;
        const sameRow = controls.filter(c => Math.abs((c.rect.top + c.rect.bottom) / 2 - firstMidY) <= 8);
        if (sameRow.length < 2) continue;

        let minH = Infinity, maxH = -Infinity;
        let shortest = sameRow[0], tallest = sameRow[0];
        for (const c of sameRow) {
          if (c.rect.height < minH) { minH = c.rect.height; shortest = c; }
          if (c.rect.height > maxH) { maxH = c.rect.height; tallest = c; }
        }

        const diff = maxH - minH;
        if (diff >= 4 && diff <= 14) {
          const ref = B.getElementRef(row);
          const key = "inconsistent-sibling-controls:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            out.push({
              id: "inconsistent-sibling-controls:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@" + vpName + ":" + hash,
              rule: "inconsistent-sibling-controls",
              severity: "warn",
              confidence: "measured",
              conditions: ["alignment", vpName],
              trigger: vpLabel,
              where: ref,
              instances: sameRow.length,
              symptom: "Sibling toolbar controls on the same row have mismatched heights (" + Math.round(minH) + "px vs " + Math.round(maxH) + "px, Δ" + Math.round(diff) + "px).",
              cause: "Adjacent framed controls (" + shortest.tag + " vs " + tallest.tag + ") use different vertical padding or min-height tokens.",
              evidence: {
                minHeightPx: Math.round(minH),
                maxHeightPx: Math.round(maxH),
                deltaPx: Math.round(diff),
                controlCount: sameRow.length,
              },
              fix: {
                verified: false,
                hint: "Standardize sibling toolbar controls to a single shared height (e.g. h-9 / min-h-9).",
              },
            });
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 4. ragged-card-heights: side-by-side equal-width cards with uneven heights or jagged bottom CTAs
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkRaggedCards)}) {
      const grids = Array.from(document.querySelectorAll("section, div, ul"));
      for (const grid of grids) {
        if (!B.isVisible(grid)) continue;
        const cs = getComputedStyle(grid);
        const isGrid = cs.display === "grid" || cs.display === "inline-grid";
        const isFlexRow = (cs.display === "flex" || cs.display === "inline-flex") && cs.flexDirection.startsWith("row");
        if (!isGrid && !isFlexRow) continue;

        const cards = Array.from(grid.children).filter(c => {
          if (!B.isVisible(c)) return false;
          const ccs = getComputedStyle(c);
          if (!hasFrame(c, ccs)) return false;
          const r = c.getBoundingClientRect();
          // Skip tall Kanban board columns / vertical feeds containing nested card lists
          if (r.height > 520 || c.querySelectorAll("article").length >= 2) return false;
          return r.width >= 140 && r.height >= 64;
        });
        if (cards.length < 2 || cards.length > 6) continue;

        const rects = cards.map(c => c.getBoundingClientRect());
        // Keep cards on the first horizontal row (matching top within ±3px)
        const baseTop = rects[0].top;
        const rowCards = cards.filter((_, idx) => Math.abs(rects[idx].top - baseTop) <= 3);
        if (rowCards.length < 2) continue;

        // Only compare homogeneous peer cards (same tag + same className + same React source line, e.g. from one .map()),
        // so distinct side-by-side form panels (e.g. Profile card + Password card with items-start) are NOT flagged!
        const cardPeerSig = (el) => {
          const ref = B.getElementRef(el);
          const srcPart = ref.source ? ref.source.file + ":" + ref.source.line : "";
          const cls = typeof el.className === "string" ? el.className.trim().split(/\\s+/).sort().join(" ") : "";
          return el.tagName + "|" + cls + "|" + srcPart;
        };
        const firstSig = cardPeerSig(rowCards[0]);
        if (!rowCards.every(c => cardPeerSig(c) === firstSig)) continue;

        const rowRects = rowCards.map(c => c.getBoundingClientRect());
        const minW = Math.min(...rowRects.map(r => r.width));
        const maxW = Math.max(...rowRects.map(r => r.width));
        // Only compare peer cards of similar width (skip intentionally asymmetric 2fr + 1fr main+sidebar layouts!)
        if (minW > 0 && maxW / minW > 1.25) continue;

        const minH = Math.min(...rowRects.map(r => r.height));
        const maxH = Math.max(...rowRects.map(r => r.height));

        if (maxH - minH >= 10) {
          const ref = B.getElementRef(grid);
          const key = "ragged-card-heights:height:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            out.push({
              id: "ragged-card-heights:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@height+" + vpName + ":" + hash,
              rule: "ragged-card-heights",
              severity: "warn",
              confidence: "measured",
              conditions: ["alignment", vpName],
              trigger: vpLabel,
              where: ref,
              instances: rowCards.length,
              symptom: rowCards.length + " peer cards in the same row have uneven heights (" + Math.round(minH) + "px vs " + Math.round(maxH) + "px, Δ" + Math.round(maxH - minH) + "px).",
              cause: "Card row uses align-items: " + cs.alignItems + " instead of stretch, or cards lack h-full.",
              evidence: {
                minHeightPx: Math.round(minH),
                maxHeightPx: Math.round(maxH),
                deltaPx: Math.round(maxH - minH),
                cardCount: rowCards.length,
              },
              fix: {
                verified: false,
                hint: "Use items-stretch on the card grid/flex row (and h-full flex flex-col on each card) so peer cards match heights.",
              },
            });
          }
        } else if (maxH - minH <= 4) {
          // Cards have equal height — check if bottom CTA buttons jag vertically!
          const ctaOffsets = [];
          for (let i = 0; i < rowCards.length; i++) {
            const card = rowCards[i];
            const cr = rowRects[i];
            const btns = Array.from(card.querySelectorAll('button, a[href]')).filter(b => {
              if (!B.isVisible(b)) return false;
              const br = b.getBoundingClientRect();
              const bcs = getComputedStyle(b);
              return hasFrame(b, bcs) && br.top > cr.top + cr.height * 0.45;
            });
            if (btns.length === 1) {
              const br = btns[0].getBoundingClientRect();
              ctaOffsets.push(cr.bottom - br.bottom);
            }
          }
          if (ctaOffsets.length === rowCards.length) {
            const minOff = Math.min(...ctaOffsets);
            const maxOff = Math.max(...ctaOffsets);
            if (maxOff - minOff >= 10) {
              const ref = B.getElementRef(grid);
              const key = "ragged-card-heights:cta:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
              if (!seen.has(key)) {
                seen.add(key);
                const hash = B.stableHash(key);
                out.push({
                  id: "ragged-card-heights:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@cta+" + vpName + ":" + hash,
                  rule: "ragged-card-heights",
                  severity: "warn",
                  confidence: "measured",
                  conditions: ["alignment", vpName],
                  trigger: vpLabel,
                  where: ref,
                  instances: rowCards.length,
                  symptom: "Bottom action buttons across " + rowCards.length + " equal-height cards sit at uneven baselines (Δ" + Math.round(maxOff - minOff) + "px).",
                  cause: "Card content varies in length without flex-col + mt-auto pinning the action footer to the bottom.",
                  evidence: {
                    minBottomOffsetPx: Math.round(minOff),
                    maxBottomOffsetPx: Math.round(maxOff),
                    deltaPx: Math.round(maxOff - minOff),
                  },
                  fix: {
                    verified: false,
                    hint: "Make each card flex flex-col and add mt-auto to the bottom CTA/footer so buttons align across the row.",
                  },
                });
              }
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 5. nested-border-radius: Emil Kowalski concentric corner law (R_inner = R_outer - padding)
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkNestedRadius)}) {
      const boxes = Array.from(document.querySelectorAll("div, section, article, aside, form"));
      let checked = 0;
      for (const outer of boxes) {
        if (checked > 100) break;
        if (!B.isVisible(outer)) continue;
        const ocs = getComputedStyle(outer);
        if (!hasFrame(outer, ocs)) continue;
        const outerR = parseFloat(ocs.borderTopLeftRadius) || 0;
        if (outerR < 8) continue;
        const padL = parseFloat(ocs.paddingLeft) || 0;
        const padT = parseFloat(ocs.paddingTop) || 0;
        const pad = Math.min(padL, padT);
        if (pad < 4 || pad > 28) continue;

        const or = outer.getBoundingClientRect();
        for (const inner of Array.from(outer.children)) {
          if (!B.isVisible(inner)) continue;
          const ics = getComputedStyle(inner);
          if (!hasFrame(inner, ics)) continue;
          const innerR = parseFloat(ics.borderTopLeftRadius) || 0;
          if (innerR < 6) continue;
          const ir = inner.getBoundingClientRect();
          if (ir.width < 80 || ir.height < 32) continue;
          // Skip full-pill elements (rounded-full)
          if (innerR >= Math.min(ir.width, ir.height) / 2 - 1) continue;
          // Must sit flush in the padded top-left corner
          if (Math.abs(ir.left - (or.left + padL)) > 4 || Math.abs(ir.top - (or.top + padT)) > 4) continue;

          checked++;
          // Concentric corner law only applies when padding < outerRadius (e.g. 16px outer + 12px pad -> 4px inner),
          // OR when innerRadius actually exceeds outerRadius. Skip standard dialogs/cards where pad >= outerR (e.g. 8px card + 24px pad + 8px notice)!
          const badConcentric = innerR > outerR + 0.5 || (pad < outerR && innerR > outerR - pad + 2);
          if (badConcentric) {
            const idealR = pad < outerR ? Math.max(2, Math.round(outerR - pad)) : Math.max(2, Math.round(outerR - 2));
            const ref = B.getElementRef(inner);
            const key = "nested-border-radius:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "nested-border-radius:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + ":" + hash,
                rule: "nested-border-radius",
                severity: "warn",
                confidence: "measured",
                conditions: ["geometry", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: "Nested <" + ref.tag + "> has border-radius " + Math.round(innerR) + "px inside a " + Math.round(outerR) + "px container with " + Math.round(pad) + "px padding (non-concentric corners).",
                cause: "Inner corner radius matches or exceeds outer radius instead of subtracting container padding (R_inner = R_outer - padding).",
                evidence: {
                  innerRadiusPx: Math.round(innerR),
                  outerRadiusPx: Math.round(outerR),
                  paddingPx: Math.round(pad),
                  recommendedInnerRadiusPx: idealR,
                },
                fix: {
                  verified: false,
                  hint: pad < outerR
                    ? "Set inner border-radius to ~" + idealR + "px (outer " + Math.round(outerR) + "px − padding " + Math.round(pad) + "px) for clean concentric corners."
                    : "Reduce inner border-radius below outer " + Math.round(outerR) + "px so nested corners do not bulge.",
                },
              });
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 6. truncated-without-tooltip: ellipsis-truncated data/heading text with no title attribute
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkTruncatedTooltip)}) {
      const els = Array.from(document.querySelectorAll("h1, h2, h3, h4, p, span, div, td, a, dd, code, strong"));
      for (const el of els) {
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);
        if (cs.textOverflow !== "ellipsis") continue;
        if (cs.overflowX !== "hidden" && cs.overflowX !== "clip") continue;
        if (el.scrollWidth <= el.clientWidth + 4) continue;
        const txt = (el.innerText || "").replace(/\\s+/g, " ").trim();
        if (txt.length < 10) continue;
        const isHeading = /^H[1-4]$/.test(el.tagName);
        if (el.closest("nav") || (!isHeading && el.closest("header"))) continue;

        // Check if self or ancestor within 2 hops provides a tooltip/title (including Radix/shadcn triggers & React hover handlers!)
        let hasTooltip = false;
        let cur = el;
        for (let i = 0; i < 3 && cur && cur !== document.body; i++) {
          const dataState = cur.getAttribute("data-state");
          const isTooltipDataState =
            (dataState === "closed" || dataState === "delayed-open" || dataState === "instant-open") &&
            cur.getAttribute("role") !== "tab" &&
            !cur.hasAttribute("aria-expanded");
          const describedByIds = (cur.getAttribute("aria-describedby") || "").trim().split(/\\s+/).filter(Boolean);
          const hasMatchingDescribedBy = describedByIds.some((id) => {
            const target = document.getElementById(id);
            if (!target) return false;
            const dtxt = (target.textContent || "").replace(/\\s+/g, " ").trim();
            return dtxt.includes(txt) || (target.getAttribute("role") === "tooltip" && dtxt.length >= txt.length);
          });
          const hasTooltipAttr =
            Boolean(cur.getAttribute("title")) ||
            hasMatchingDescribedBy ||
            cur.hasAttribute("data-tooltip") ||
            cur.hasAttribute("data-tooltip-id") ||
            isTooltipDataState;
          let hasReactHover = false;
          if (!hasTooltipAttr) {
            const pKey = Object.keys(cur).find(k => k.startsWith("__reactProps$"));
            if (pKey && cur[pKey]) {
              hasReactHover = typeof cur[pKey].onPointerEnter === "function" || typeof cur[pKey].onMouseEnter === "function";
            }
          }
          if (hasTooltipAttr || hasReactHover) {
            hasTooltip = true;
            break;
          }
          cur = cur.parentElement;
        }
        if (hasTooltip) continue;

        const ref = B.getElementRef(el);
        const key = "truncated-without-tooltip:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName + ":" + txt.slice(0, 60);
        if (!seen.has(key)) {
          seen.add(key);
          const hash = B.stableHash(key);
          out.push({
            id: "truncated-without-tooltip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + ":" + hash,
            rule: "truncated-without-tooltip",
            severity: "warn",
            confidence: "measured",
            conditions: ["truncation", vpName],
            trigger: vpLabel,
            where: ref,
            instances: 1,
            symptom: 'Truncated text "' + txt.slice(0, 34) + '…" clips ' + Math.round(el.scrollWidth - el.clientWidth) + 'px with no title or tooltip.',
            cause: "Ellipsis hides data with no hover tooltip (title attribute) so users cannot read the full value.",
            evidence: {
              clippedPx: Math.round(el.scrollWidth - el.clientWidth),
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              textSample: txt.slice(0, 60),
            },
            fix: {
              verified: false,
              hint: "Add title={fullText} (or a Tooltip component) to <" + ref.tag + "> so truncated content remains readable on hover.",
            },
          });
        }
      }
    }

    return out;
  })()`);
}
