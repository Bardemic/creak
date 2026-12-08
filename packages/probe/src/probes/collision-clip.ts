import type { Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";

export interface CollisionClipOptions {
  viewportName: string;
  checkTextCollision: boolean;
  checkSilentTextClip: boolean;
  checkContainerOverflow?: boolean;
  exploreDisclosures?: boolean;
}

/**
 * High-impact visual breakage probe:
 *  1. text-collision: Detects visible text lines colliding with adjacent sibling text or
 *     interactive controls (e.g. wrapped banner copy colliding into a CTA button, or a badge
 *     overlapping a row title).
 *  2. silent-text-clip: Detects text visibly cut off mid-glyph by `overflow: hidden | clip`
 *     WITHOUT `text-overflow: ellipsis`, `-webkit-line-clamp`, or a gradient `mask-image`.
 *  3. Interactive disclosure pass: Opens visible `[aria-haspopup="menu"]` / `[aria-expanded="false"]`
 *     triggers and checks revealed popovers for viewport bleed or clipping, then closes via Escape.
 */
export async function runCollisionClipProbe(
  page: PageSession,
  opts: CollisionClipOptions,
): Promise<Finding[]> {
  if (!opts.checkTextCollision && !opts.checkSilentTextClip && !opts.checkContainerOverflow) return [];

  const findings = await page.evaluate<Finding[]>(`(() => {
    const B = window.__creak;
    const out = [];
    const seen = new Set();
    const vpName = ${JSON.stringify(opts.viewportName)};
    const vpLabel = vpName + " (" + window.innerWidth + "x" + window.innerHeight + ")";

    // ------------------------------------------------------------------
    // 1. text-collision: visible text lines colliding with adjacent text or controls
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkTextCollision)}) {
      const items = [];
      const textSel = "h1, h2, h3, h4, h5, h6, p, span, strong, b, em, code, small, time, dt, dd, a, button, label, li, td, th";
      const candidates = Array.from(document.querySelectorAll(textSel));

      for (const el of candidates) {
        if (!B.isVisible(el)) continue;
        // Skip positioned overlays explicitly marked decorative or aria-hidden
        if (el.closest('[aria-hidden="true"]')) continue;
        const cs = getComputedStyle(el);
        const isControl = el.matches('button, a[href], input, select, [role="button"]');

        if (isControl) {
          const r = el.getBoundingClientRect();
          if (r.width >= 12 && r.height >= 10) {
            items.push({
              el,
              kind: "control",
              rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
              text: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 40),
              z: parseInt(cs.zIndex, 10) || 0,
            });
          }
          continue;
        }

        // Styled inline pills/badges (visible background or border) have a painted box wider than their text glyphs
        if (el.tagName === "SPAN" || el.tagName === "CODE") {
          const hasBg = cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
          const hasBorder = (parseFloat(cs.borderTopWidth) || 0) >= 1 && cs.borderTopStyle !== "none";
          if (hasBg || hasBorder) {
            const btxt = (el.innerText || "").replace(/\\s+/g, " ").trim();
            if (btxt.length >= 2) {
              // Use per-line client rects for display:inline elements so wrapped code/spans don't claim empty space beside shorter lines
              const rawRects = cs.display === "inline" ? Array.from(el.getClientRects()) : [el.getBoundingClientRect()];
              const minW = rawRects.length > 1 ? 8 : 16;
              let added = false;
              for (const br of rawRects) {
                if (br.width >= minW && br.width <= 220 && br.height >= 12 && br.height <= 40) {
                  items.push({
                    el,
                    kind: "control",
                    rect: { left: br.left, top: br.top, right: br.right, bottom: br.bottom, width: br.width, height: br.height },
                    text: btxt.slice(0, 40),
                    z: parseInt(cs.zIndex, 10) || 0,
                  });
                  added = true;
                }
              }
              if (added) continue;
            }
          }
        }

        // Collect direct text node glyph boxes (avoids huge wrapper containers)
        for (const node of Array.from(el.childNodes)) {
          if (node.nodeType !== 3) continue;
          const txt = (node.textContent || "").replace(/\\s+/g, " ").trim();
          if (txt.length < 2) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const rects = Array.from(range.getClientRects()).filter(r => r.width >= 6 && r.height >= 6);
          if (rects.length === 0) continue;
          // Evaluate each line fragment rect separately so wrapped inline elements (e.g. multi-line <code> inside <p>)
          // never merge into a giant bounding box that falsely overlaps inline siblings on an adjacent line.
          const lh = parseFloat(cs.lineHeight);
          for (const rawR of rects) {
            let left = rawR.left, top = rawR.top, right = rawR.right, bottom = rawR.bottom;
            // When a single-line heading/metric uses tight line-height (e.g. 40px font with line-height: 0.9),
            // Range.getClientRects() returns the font em-box which extends past the actual line box — trim excess overhang!
            const boxH = bottom - top;
            if (!Number.isNaN(lh) && lh > 0 && lh < boxH - 1) {
              const trim = (boxH - lh) / 2;
              top += trim;
              bottom -= trim;
            }
            let clipAnc = el;
            let clipHops = 0;
            while (clipAnc && clipAnc !== document.body && clipHops < 4) {
              const acs = getComputedStyle(clipAnc);
              if (acs.overflowX === "hidden" || acs.overflowX === "clip") {
                const ar = clipAnc.getBoundingClientRect();
                left = Math.max(left, ar.left);
                right = Math.min(right, ar.right);
              }
              if (acs.overflowY === "hidden" || acs.overflowY === "clip") {
                const ar = clipAnc.getBoundingClientRect();
                top = Math.max(top, ar.top);
                bottom = Math.min(bottom, ar.bottom);
              }
              clipAnc = clipAnc.parentElement;
              clipHops++;
            }
            if (right - left < 6 || bottom - top < 6) continue;
            items.push({
              el,
              kind: "text",
              rect: { left, top, right, bottom, width: right - left, height: bottom - top },
              text: txt.slice(0, 40),
              z: parseInt(cs.zIndex, 10) || 0,
            });
          }
        }
      }

      // Include non-trivial chart/sparkline <svg> graphics (outside buttons/links) so graphic-over-text collisions are caught!
      for (const svg of Array.from(document.querySelectorAll("svg"))) {
        if (!B.isVisible(svg)) continue;
        if (svg.closest('button, a, [role="button"], [aria-hidden="true"]')) continue;
        const r = svg.getBoundingClientRect();
        if (r.width >= 32 && r.height >= 12 && r.width <= 320 && r.height <= 120) {
          const cs = getComputedStyle(svg);
          items.push({
            el: svg,
            kind: "graphic",
            rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
            text: "<svg sparkline/chart>",
            z: parseInt(cs.zIndex, 10) || 0,
          });
        }
      }

      const shareCloseContainer = (a, b) => {
        // Only flag elements sharing the same layout container (within 4 ancestor hops)
        // to avoid false positives from fixed headers/toasts floating over scrolled content
        let pa = a.parentElement;
        for (let i = 0; i < 4 && pa && pa !== document.body; i++) {
          if (pa.contains(b)) return true;
          pa = pa.parentElement;
        }
        return false;
      };

      const isPositionedOverlay = (el) => {
        let cur = el;
        let hops = 0;
        while (cur && cur !== document.body && hops < 8) {
          const p = getComputedStyle(cur).position;
          if (p === "fixed" || p === "sticky") return true;
          // Exempt intentional absolutely-positioned input decorations (⌘K hints, $ prefixes, clear/eye buttons, tiny avatar badges)
          if (hops < 3 && p === "absolute") {
            const par = cur.parentElement;
            if (par && par.querySelector("input, select, textarea")) return true;
            const r = cur.getBoundingClientRect();
            if (r.width <= 18 && r.height <= 18) return true;
          }
          cur = cur.parentElement;
          hops++;
        }
        return false;
      };

      const collisionByGroup = new Map();
      const maxItems = Math.min(items.length, 600);
      for (let i = 0; i < maxItems; i++) {
        const a = items[i];
        if (isPositionedOverlay(a.el)) continue;

        for (let j = i + 1; j < maxItems; j++) {
          const b = items[j];
          if (a.rect.right <= b.rect.left || b.rect.right <= a.rect.left || a.rect.bottom <= b.rect.top || b.rect.bottom <= a.rect.top) continue;
          if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
          if (a.kind === "graphic" && b.kind === "graphic") continue;
          if (isPositionedOverlay(b.el)) continue;
          if (!shareCloseContainer(a.el, b.el)) continue;

          // Compute exact intersection rect
          const ix1 = Math.max(a.rect.left, b.rect.left);
          const iy1 = Math.max(a.rect.top, b.rect.top);
          const ix2 = Math.min(a.rect.right, b.rect.right);
          const iy2 = Math.min(a.rect.bottom, b.rect.bottom);
          const iw = ix2 - ix1;
          const ih = iy2 - iy1;

          // Require real overlap (at least 6px horizontally and 2.5px vertically, or >= 1.5px text touching a control)
          const minVert = (a.kind === "control" || b.kind === "control") ? 1.5 : 2.5;
          if (iw >= 6 && ih >= minVert) {
            const refA = B.getElementRef(a.el);
            const refB = B.getElementRef(b.el);
            // Group multiple collisions inside the same repeated row/list container into one finding with instances: N
            const sharedList = a.el.closest("ul, ol, tbody, section");
            const sharedRow = a.el.closest("li, tr") || a.el.parentElement;
            const groupAnchor = sharedList && sharedRow && sharedList.contains(b.el)
              ? B.getElementRef(sharedList)
              : sharedRow && sharedRow.contains(b.el)
                ? B.getElementRef(sharedRow)
                : refA;
            const groupKey = "text-collision:" + (groupAnchor.source ? groupAnchor.source.file + ":" + groupAnchor.source.line : groupAnchor.selector) + ":" + vpName;
            const existing = collisionByGroup.get(groupKey);
            if (existing) {
              existing.instances = (existing.instances || 1) + 1;
              continue;
            }

            const hash = B.stableHash(groupKey);
            const finding = {
              id: "text-collision:" + refA.selector.replace(/\\s+/g, "").slice(0, 22) + "@" + vpName + ":" + hash,
              rule: "text-collision",
              severity: "error",
              confidence: "measured",
              conditions: ["collision", vpName],
              trigger: vpLabel,
              where: refA,
              instances: 1,
              symptom: '<' + refA.tag + '> "' + a.text + '" collides with <' + refB.tag + '> "' + b.text + '" (overlap ' + Math.round(iw) + '×' + ih.toFixed(1) + 'px).',
              cause: "Fixed container height, tight spacing, or wrapped text causes adjacent elements to overlap.",
              evidence: {
                overlapWidthPx: Math.round(iw),
                overlapHeightPx: Number(ih.toFixed(1)),
                otherElement: refB.selector,
                otherText: b.text,
                viewport: vpLabel,
              },
              fix: {
                verified: false,
                hint: "Increase container height/gap (use min-height instead of fixed height) or constrain text wrapping/width so elements cannot touch.",
              },
            };
            collisionByGroup.set(groupKey, finding);
            out.push(finding);
          }
        }
      }

      // 1b. Zero-gap touching adjacent differently-styled alphanumeric elements (e.g. <b>send-welcome-email</b><small>job_8f31a2</small>)
      const skipParents = new Set(["PRE", "CODE", "SVG", "SCRIPT", "STYLE", "SELECT", "OPTION", "TEXTAREA", "MATH", "TITLE"]);
      const unitSuffixRe = /^(?:px|ms|mb|gb|kb|tb|hz|kg|lb|cm|mm|km|s|m|h|d|k|b|x|st|nd|rd|th)$/i;
      const hasBoxFrame = (cs) => {
        const hasBg = cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent";
        const hasBorder = (parseFloat(cs.borderTopWidth) || 0) >= 1 && cs.borderTopStyle !== "none";
        return hasBg || hasBorder;
      };
      const firstLineRangeRect = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects()).filter(r => r.width >= 3 && r.height >= 5);
        return rects.length > 0 ? rects[0] : el.getBoundingClientRect();
      };
      const lastLineRangeRect = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects()).filter(r => r.width >= 3 && r.height >= 5);
        return rects.length > 0 ? rects[rects.length - 1] : el.getBoundingClientRect();
      };

      const parents = Array.from(document.querySelectorAll("div, span, p, td, th, li, dd, dt, section, article, header, h1, h2, h3, h4"));
      for (const parent of parents) {
        if (!B.isVisible(parent)) continue;
        if (skipParents.has(parent.tagName) || parent.closest("pre, code, svg, [aria-hidden='true']")) continue;
        const kids = Array.from(parent.children);
        if (kids.length < 2 || kids.length > 16) continue;

        for (let k = 0; k < kids.length - 1; k++) {
          const a = kids[k];
          const b = kids[k + 1];
          if (a.nextSibling !== b) continue; // intervening text node / whitespace exists
          if (!B.isVisible(a) || !B.isVisible(b)) continue;
          if (a.tagName === "MARK" || b.tagName === "MARK") continue;
          if (a.matches("button, a, input, select, svg, img, hr, br") || b.matches("button, a, input, select, svg, img, hr, br")) continue;
          if (a.querySelector("button, input, select, svg") || b.querySelector("button, input, select, svg")) continue;

          const rawA = a.textContent || "";
          const rawB = b.textContent || "";
          if (/\\s$/.test(rawA) || /^\\s/.test(rawB)) continue;
          const txtA = rawA.replace(/\\s+/g, " ").trim();
          const txtB = rawB.replace(/\\s+/g, " ").trim();
          if (txtA.length < 2 || txtB.length < 2) continue;
          if (!/[A-Za-z0-9]$/.test(txtA) || !/^[A-Za-z0-9]/.test(txtB)) continue;
          if (/\\d$/.test(txtA) && unitSuffixRe.test(txtB)) continue;

          const csA = getComputedStyle(a);
          const csB = getComputedStyle(b);
          if (hasBoxFrame(csA) || hasBoxFrame(csB)) continue;
          const styleDiffers =
            csA.fontWeight !== csB.fontWeight ||
            Math.abs((parseFloat(csA.fontSize) || 0) - (parseFloat(csB.fontSize) || 0)) >= 0.5 ||
            csA.color !== csB.color ||
            csA.fontFamily !== csB.fontFamily;
          if (!styleDiffers) continue;

          const rA = lastLineRangeRect(a);
          const rB = firstLineRangeRect(b);
          const vertOverlap = Math.min(rA.bottom, rB.bottom) - Math.max(rA.top, rB.top);
          if (vertOverlap < Math.min(rA.height, rB.height) * 0.5) continue;
          const gap = rB.left - rA.right;
          if (gap > 1.5 || gap < -2) continue;

          const refParent = B.getElementRef(parent);
          const refA = B.getElementRef(a);
          const key = "text-collision-zero-gap:" + (refParent.source ? refParent.source.file + ":" + refParent.source.line : parent.className || refParent.tag) + ":" + a.tagName + ":" + b.tagName + ":" + vpName;
          if (seen.has(key)) continue;
          seen.add(key);
          const hash = B.stableHash(key);
          out.push({
            id: "text-collision:" + refA.selector.replace(/\\s+/g, "").slice(0, 22) + "@" + vpName + ":" + hash,
            rule: "text-collision",
            severity: "error",
            confidence: "measured",
            conditions: ["collision", "spacing", vpName],
            trigger: vpLabel,
            where: refParent,
            instances: 1,
            symptom: 'Adjacent text "' + txtA.slice(0, 28) + '" and "' + txtB.slice(0, 24) + '" run together with 0px spacing.',
            cause: "Sibling inline elements <" + a.tagName.toLowerCase() + "> and <" + b.tagName.toLowerCase() + "> sit on the same line with no space character, margin, or stacked flex/grid layout.",
            evidence: {
              firstText: txtA.slice(0, 40),
              secondText: txtB.slice(0, 40),
              horizontalGapPx: Number(gap.toFixed(1)),
              parentDisplay: getComputedStyle(parent).display,
              viewport: vpLabel,
            },
            fix: {
              verified: false,
              hint: "Stack <" + a.tagName.toLowerCase() + "> and <" + b.tagName.toLowerCase() + "> with display: grid (or flex-direction: column; gap: 2px) or add horizontal gap/margin so they don't collide.",
            },
          });
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. silent-text-clip: text cut off mid-glyph by overflow:hidden without ellipsis/clamp/mask
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkSilentTextClip)}) {
      const els = Array.from(document.querySelectorAll("h1, h2, h3, h4, p, span, a, button, div, label, td, th"));
      for (const el of els) {
        if (!B.isVisible(el)) continue;
        // Must directly own text (avoid blaming outer layout wrappers)
        const directText = Array.from(el.childNodes)
          .filter(n => n.nodeType === 3)
          .map(n => n.textContent || "")
          .join("")
          .trim();
        if (directText.length < 4) continue;

        const cs = getComputedStyle(el);
        const clipsX = cs.overflowX === "hidden" || cs.overflowX === "clip";
        const clipsY = cs.overflowY === "hidden" || cs.overflowY === "clip";
        if (!clipsX && !clipsY) continue;

        // Exempt intentional ellipsis, line-clamp, or fade masks
        if (cs.textOverflow === "ellipsis") continue;
        const clamp = cs.webkitLineClamp || cs.getPropertyValue("-webkit-line-clamp");
        if (clamp && clamp !== "none" && clamp !== "0") continue;
        const mask = cs.maskImage || cs.webkitMaskImage || "";
        if (mask && mask !== "none") continue;

        const clipX = clipsX ? el.scrollWidth - el.clientWidth : 0;
        const clipY = clipsY ? el.scrollHeight - el.clientHeight : 0;

        if (clipX >= 5 || clipY >= 5) {
          const ref = B.getElementRef(el);
          const key = "silent-text-clip:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (seen.has(key)) continue;
          seen.add(key);

          const hash = B.stableHash(key);
          const axis = clipX >= clipY ? "horizontally by " + Math.round(clipX) + "px" : "vertically by " + Math.round(clipY) + "px";
          out.push({
            id: "silent-text-clip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@" + vpName + ":" + hash,
            rule: "silent-text-clip",
            severity: "error",
            confidence: "measured",
            conditions: ["clipping", vpName],
            trigger: vpLabel,
            where: ref,
            instances: 1,
            symptom: 'Text "' + directText.slice(0, 36) + '" is silently clipped ' + axis + ' with no ellipsis or fade mask.',
            cause: "<" + ref.tag + "> uses overflow: hidden without text-overflow: ellipsis or enough height/width.",
            evidence: {
              clipXPx: Math.round(clipX),
              clipYPx: Math.round(clipY),
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              scrollHeight: el.scrollHeight,
              clientHeight: el.clientHeight,
            },
            fix: {
              verified: false,
              hint: clipX >= clipY
                ? "Add text-overflow: ellipsis (Tailwind: truncate) or allow wrapping."
                : "Remove fixed height / increase line-height, or add line-clamp-* if truncation is intended.",
            },
          });
        }
      }
    }

    // ------------------------------------------------------------------
    // 2a-select. <select> selected option text clipped mid-letter by fixed width!
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkSilentTextClip)}) {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (ctx) {
        for (const selEl of Array.from(document.querySelectorAll("select"))) {
          const cs = getComputedStyle(selEl);
          const selOpacity = parseFloat(cs.opacity);
          const sr = selEl.getBoundingClientRect();
          const isOpacityHiddenSelect =
            cs.display !== "none" &&
            cs.visibility !== "hidden" &&
            sr.width >= 16 &&
            sr.height >= 12 &&
            !Number.isNaN(selOpacity) &&
            selOpacity < 0.15 &&
            Boolean(selEl.parentElement && B.isVisible(selEl.parentElement));
          if (!isOpacityHiddenSelect && !B.isVisible(selEl)) continue;
          const opt = selEl.options && selEl.selectedIndex >= 0 ? selEl.options[selEl.selectedIndex] : null;
          if (!opt) continue;
          const label = (opt.text || "").trim();
          if (label.length < 4) continue;
          if (isOpacityHiddenSelect) {
            const parent = selEl.parentElement;
            const visibleSiblingText = parent
              ? Array.from(parent.childNodes)
                  .filter(n => n !== selEl && !(n.nodeType === 1 && n.tagName === "SELECT"))
                  .map(n => (n.textContent || "").trim())
                  .join(" ")
                  .replace(/\\s+/g, " ")
                  .trim()
              : "";
            if (!visibleSiblingText.toLowerCase().includes(label.toLowerCase())) {
              const ref = B.getElementRef(selEl);
              const key = "silent-text-clip:select-hidden:" + (ref.source && ref.source.file !== "unknown" && ref.source.line > 0 ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
              if (!seen.has(key)) {
                seen.add(key);
                const hash = B.stableHash(key);
                out.push({
                  id: "silent-text-clip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@hidden+" + vpName + ":" + hash,
                  rule: "silent-text-clip",
                  severity: "error",
                  confidence: "measured",
                  conditions: ["clipping", "select", vpName],
                  trigger: vpLabel,
                  where: ref,
                  instances: 1,
                  symptom: '<select> hides its selected option "' + label.slice(0, 32) + '" (opacity ' + cs.opacity + ') with no visible label mirroring it.',
                  cause: "Native <select> was made transparent/invisible without rendering a visible sibling text label for the selected value.",
                  evidence: { optionText: label, opacity: cs.opacity, visibleSiblingText },
                  fix: {
                    verified: false,
                    hint: "Keep the <select> at opacity: 1 in normal flow (width: 100%, height: 100%, padding-left/right for icons) with position: absolute; pointer-events: none on decorative icons — or render a visible <span> displaying the selected value.",
                  },
                });
              }
              continue;
            }
          }
          ctx.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
          const textW = ctx.measureText(label).width;
          const padL = parseFloat(cs.paddingLeft) || 0;
          const padR = parseFloat(cs.paddingRight) || 0;
          const appearance = (cs.appearance || cs.webkitAppearance || "").toLowerCase();
          // Only deduct native OS dropdown arrow width (~20px) when appearance is NOT none;
          // custom-styled appearance:none selects either include chevron padding in padR or place the icon outside <select>!
          const reserveR = appearance === "none" ? padR : Math.max(padR, 20);
          const availW = selEl.clientWidth - padL - reserveR;
          let worstLabel = label;
          let worstW = textW;
          let isSelectedClip = selEl.clientWidth > 12 && textW > availW + 6;
          if (!isSelectedClip && selEl.clientWidth > 12 && cs.textOverflow !== "ellipsis" && selEl.options && selEl.options.length > 1) {
            for (const o of Array.from(selEl.options)) {
              const ot = (o.text || "").trim();
              if (!ot) continue;
              const ow = ctx.measureText(ot).width;
              if (ow > worstW) {
                worstW = ow;
                worstLabel = ot;
              }
            }
          }
          const isUnselectedClip = !isSelectedClip && selEl.clientWidth > 12 && cs.textOverflow !== "ellipsis" && worstW > availW + 24;
          if (isSelectedClip || isUnselectedClip) {
            const ref = B.getElementRef(selEl);
            const key = "silent-text-clip:select:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              const clipPx = Math.round(worstW - availW);
              out.push({
                id: "silent-text-clip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@select+" + vpName + ":" + hash,
                rule: "silent-text-clip",
                severity: "warn",
                confidence: "measured",
                conditions: ["clipping", "select", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: '<select> clips ' + (isSelectedClip ? 'selected ' : '') + 'option "' + worstLabel.slice(0, 32) + '" by ~' + clipPx + 'px (box ' + Math.round(selEl.clientWidth) + 'px wide).',
                cause: "Narrow <select> truncates option labels mid-letter without text-overflow: ellipsis.",
                evidence: {
                  optionText: worstLabel,
                  measuredTextWidthPx: Math.round(worstW),
                  availableWidthPx: Math.round(availW),
                  selectWidthPx: Math.round(selEl.clientWidth),
                },
                fix: {
                  verified: false,
                  hint: isUnselectedClip
                    ? "Add text-overflow: ellipsis (truncate) to <select> or shorten verbose <option> labels so selecting long options does not silently clip mid-letter on narrow viewports."
                    : "Size <select> to content (w-auto / max-w-none) and allow the parent toolbar to wrap (flex-wrap) — avoid hardcoded wide min-width that squeezes sibling inputs or headings.",
                },
              });
            }
          }
        }

        // 2a-input. <input> crushed unusable width OR placeholder/value clipped mid-letter!
        const textInputs = Array.from(
          document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="color"]):not([type="file"]):not([type="password"])'),
        );
        for (const inp of textInputs) {
          if (!B.isVisible(inp)) continue;
          const rawVal = (inp.value || "").trim();
          const rawPh = (inp.getAttribute("placeholder") || "").trim();
          const label = rawVal || rawPh;
          const cs = getComputedStyle(inp);
          const padL = parseFloat(cs.paddingLeft) || 0;
          const padR = parseFloat(cs.paddingRight) || 0;
          const availW = inp.clientWidth - padL - padR;

          // Flag crushed text/search inputs (< 72px usable typing width, even if text-ellipsis is set!)
          const isNumericOrShort = (inp.getAttribute("type") === "number") || (inp.maxLength > 0 && inp.maxLength <= 6);
          if (!isNumericOrShort && availW > 0 && availW < 72 && label.length >= 4) {
            const ref = B.getElementRef(inp);
            const key = "silent-text-clip:crushed-input:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "silent-text-clip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@crushed+" + vpName + ":" + hash,
                rule: "silent-text-clip",
                severity: "error",
                confidence: "measured",
                conditions: ["clipping", "input", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: '<input> is crushed to ' + Math.round(availW) + 'px usable width, making "' + label.slice(0, 28) + '" unusable.',
                cause: "Sibling flex controls squeeze the text/search input below a usable typing width.",
                evidence: {
                  availableWidthPx: Math.round(availW),
                  inputWidthPx: Math.round(inp.clientWidth),
                  text: label.slice(0, 60),
                },
                fix: {
                  verified: false,
                  hint: "Give the input flex: 1 / min-w-[180px] and allow the parent toolbar to wrap (flex-wrap or stack at this breakpoint) instead of adding text-ellipsis or shortening the placeholder.",
                },
              });
            }
            continue;
          }

          if (label.length < 6) continue;
          if (cs.textOverflow === "ellipsis") continue;
          // Pre-filled long values (URLs, tokens, emails) inside a wide input (>=180px) legitimately scroll horizontally;
          // only flag value clipping when the input itself is cramped (<180px), while always checking placeholder clipping!
          if (rawVal && availW >= 180) continue;
          ctx.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
          const textW = ctx.measureText(label).width;
          if (availW >= 72 && textW > availW + 8) {
            const ref = B.getElementRef(inp);
            const key = "silent-text-clip:input:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              const clipPx = Math.round(textW - availW);
              const kind = rawVal ? "value" : "placeholder";
              out.push({
                id: "silent-text-clip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@input+" + vpName + ":" + hash,
                rule: "silent-text-clip",
                severity: "warn",
                confidence: "measured",
                conditions: ["clipping", "input", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: '<input> clips ' + kind + ' "' + label.slice(0, 34) + '" by ~' + clipPx + 'px (available ' + Math.round(availW) + 'px).',
                cause: "Input width slices " + kind + " text mid-word.",
                evidence: {
                  kind,
                  text: label.slice(0, 60),
                  measuredTextWidthPx: Math.round(textW),
                  availableWidthPx: Math.round(availW),
                },
                fix: {
                  verified: false,
                  hint: "Widen the input / wrap its toolbar row so the full " + kind + " fits cleanly (avoid shortening copy at desktop widths or hiding a crushed input behind text-ellipsis).",
                },
              });
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2b. container-overflow: text/metrics bleeding past their enclosing card or control border!
    //     (e.g. "$1,428,500" poking +8px out of its KPI card, "⌘ K" poking out of a search button,
    //      or nowrap text spilling out of an overflow:visible flex child!)
    // ------------------------------------------------------------------
    if (${JSON.stringify(Boolean(opts.checkContainerOverflow ?? opts.checkTextCollision))}) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let tNode;
      let checked = 0;
      while ((tNode = walker.nextNode()) && checked < 320) {
        const txt = (tNode.textContent || "").replace(/\\s+/g, " ").trim();
        if (txt.length < 2) continue;
        const el = tNode.parentElement;
        if (!el || !B.isVisible(el)) continue;
        if (el.closest("svg, pre, code, script, style")) continue;
        const ecs = getComputedStyle(el);
        if (ecs.textOverflow === "ellipsis") continue;
        const eClamp = ecs.webkitLineClamp || ecs.getPropertyValue("-webkit-line-clamp");
        if (eClamp && eClamp !== "none" && eClamp !== "0") continue;

        const range = document.createRange();
        range.selectNodeContents(tNode);
        const rects = Array.from(range.getClientRects()).filter(r => r.width >= 6 && r.height >= 6);
        if (rects.length === 0) continue;
        let tLeft = Infinity, tRight = -Infinity;
        for (const r of rects) {
          if (r.left < tLeft) tLeft = r.left;
          if (r.right > tRight) tRight = r.right;
        }
        checked++;

        // Walk up 1..5 hops to find an enclosing bordered/surfaced card or control container
        let anc = el.parentElement;
        let hops = 0;
        while (anc && anc !== document.body && anc !== document.documentElement && hops < 5) {
          const acs = getComputedStyle(anc);
          if (acs.overflowX === "auto" || acs.overflowX === "scroll") break;
          if (acs.position === "fixed" || acs.position === "absolute") break;

          const ar = anc.getBoundingClientRect();
          if (ar.width >= 48 && ar.height >= 24 && tRight > ar.left && tLeft < ar.right) {
            const bleedLeft = ar.left - tLeft;
            const bleedRight = tRight - ar.right;
            const clipsX = acs.overflowX === "hidden" || acs.overflowX === "clip";
            const hasBorder = (parseFloat(acs.borderRightWidth) || 0) >= 1 && acs.borderRightStyle !== "none";
            const hasSolidBg = acs.backgroundColor && acs.backgroundColor !== "rgba(0, 0, 0, 0)" && acs.backgroundColor !== "transparent";
            const isVisualCard = hasBorder || (hasSolidBg && parseFloat(acs.borderRadius) >= 4);

            const hasOverflow =
              bleedRight >= 4 || (bleedLeft >= 2.5 && bleedRight >= 2.5 && bleedLeft + bleedRight >= 5);
            if (hasOverflow && !clipsX && isVisualCard) {
              const ref = B.getElementRef(el);
              const ancRef = B.getElementRef(anc);
              const key = "container-overflow:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
              if (!seen.has(key)) {
                seen.add(key);
                const hash = B.stableHash(key);
                const overflowPx = Math.round(bleedLeft >= 2.5 && bleedRight >= 2.5 ? bleedLeft + bleedRight : bleedRight);
                out.push({
                  id: "container-overflow:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@" + vpName + ":" + hash,
                  rule: "container-overflow",
                  severity: "error",
                  confidence: "measured",
                  conditions: ["container-overflow", vpName],
                  trigger: vpLabel,
                  where: ref,
                  instances: 1,
                  symptom: 'Text "' + txt.slice(0, 32) + '" overflows +' + overflowPx + 'px past the edge of its container (<' + ancRef.tag + '> ' + Math.round(ar.width) + 'px wide).',
                  cause: "Text or metric exceeds its card/control width without responsive sizing, wrapping, or min-w-0.",
                  evidence: {
                    bleedRightPx: Math.round(bleedRight),
                    bleedLeftPx: Math.round(Math.max(0, bleedLeft)),
                    containerWidthPx: Math.round(ar.width),
                    containerSelector: ancRef.selector,
                    viewport: vpLabel,
                  },
                  fix: {
                    verified: false,
                    hint: "Use responsive font sizing (e.g. text-lg xl:text-2xl), fewer grid columns at this breakpoint, or min-w-0 + truncate/break-words.",
                  },
                });
              }
              break;
            }
          }
          anc = anc.parentElement;
          hops++;
        }
      }

      // 2b-ctrl. Interactive buttons/icons overflowing past their enclosing card border (e.g. KPI card "..." button clipping border!)
      for (const btn of Array.from(document.querySelectorAll("button, a[href]"))) {
        if (!B.isVisible(btn)) continue;
        const br = btn.getBoundingClientRect();
        if (br.width < 10 || br.height < 10) continue;
        let anc = btn.parentElement;
        let hops = 0;
        while (anc && anc !== document.body && anc !== document.documentElement && hops < 4) {
          const acs = getComputedStyle(anc);
          if (acs.overflowX === "auto" || acs.overflowX === "scroll" || acs.overflowX === "hidden" || acs.overflowX === "clip") break;
          if (acs.position === "fixed" || acs.position === "absolute") break;
          const ar = anc.getBoundingClientRect();
          const hasBorder = (parseFloat(acs.borderRightWidth) || 0) >= 1 && acs.borderRightStyle !== "none";
          const hasSolidBg = acs.backgroundColor && acs.backgroundColor !== "rgba(0, 0, 0, 0)" && acs.backgroundColor !== "transparent";
          const isVisualCard = hasBorder || (hasSolidBg && parseFloat(acs.borderRadius) >= 4);
          const bleedRight = br.right - ar.right;
          if (isVisualCard && ar.width >= 80 && br.left >= ar.left - 2 && br.left < ar.right && bleedRight >= 3) {
            const ref = B.getElementRef(btn);
            const ancRef = B.getElementRef(anc);
            const key = "container-overflow:ctrl:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "container-overflow:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@ctrl+" + vpName + ":" + hash,
                rule: "container-overflow",
                severity: "error",
                confidence: "measured",
                conditions: ["container-overflow", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: '<' + ref.tag + '> overflows +' + Math.round(bleedRight) + 'px past the right border of its card (<' + ancRef.tag + '> ' + Math.round(ar.width) + 'px wide).',
                cause: "Wide nowrap sibling text pushes this control past the card border.",
                evidence: {
                  bleedRightPx: Math.round(bleedRight),
                  containerWidthPx: Math.round(ar.width),
                  viewport: vpLabel,
                },
                fix: {
                  verified: false,
                  hint: "Add min-w-0 and allow wrapping/truncation on sibling text inside the card (or reduce grid columns at this breakpoint).",
                },
              });
            }
            break;
          }
          anc = anc.parentElement;
          hops++;
        }
      }

      // 2b-table. Primary desktop/tablet (>=768px) data tables clipping right-hand columns inside overflow-x:auto wrappers
      if (window.innerWidth >= 768) {
        for (const tbl of Array.from(document.querySelectorAll("table"))) {
          if (!B.isVisible(tbl)) continue;
          const wrap = tbl.parentElement;
          if (!wrap) continue;
          const wcs = getComputedStyle(wrap);
          if (wcs.overflowX !== "auto" && wcs.overflowX !== "scroll") continue;
          const overflowPx = tbl.scrollWidth - wrap.clientWidth;
          if (overflowPx >= 24 && wrap.clientWidth >= 420) {
            const ref = B.getElementRef(tbl);
            const key = "container-overflow:table:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "container-overflow:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@table+" + vpName + ":" + hash,
                rule: "container-overflow",
                severity: "warn",
                confidence: "measured",
                conditions: ["container-overflow", "table", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: '<table> overflows its scroll wrapper by +' + Math.round(overflowPx) + 'px at ' + window.innerWidth + 'px, clipping right-hand columns (Status/Actions).',
                cause: "Table min-width or wide untruncated cells exceed the content pane width.",
                evidence: {
                  overflowPx: Math.round(overflowPx),
                  tableScrollWidthPx: Math.round(tbl.scrollWidth),
                  wrapperClientWidthPx: Math.round(wrap.clientWidth),
                  viewport: vpLabel,
                },
                fix: {
                  verified: false,
                  hint: "Tighten cell padding, drop fixed table min-width below 1024px, constrain long text columns with max-w + truncate, or collapse low-priority metadata columns so Status & Actions stay visible.",
                },
              });
            }
          }
        }
      }

      // 2b-nav. Compact mobile (<640px) primary <nav> / tablists / header tab bars with <=5 items silently clipping tabs off-screen
      if (window.innerWidth < 640) {
        const navCandidates = Array.from(document.querySelectorAll('nav, [role="tablist"], header div'));
        for (const navEl of navCandidates) {
          if (!B.isVisible(navEl)) continue;
          const isHeaderDiv = navEl.tagName === "DIV" && navEl.getAttribute("role") !== "tablist";
          if (isHeaderDiv) {
            if (navEl.closest('nav, [role="tablist"]')) continue;
            const directKids = Array.from(navEl.children).filter(el => B.isVisible(el));
            if (directKids.length < 3 || directKids.length > 5) continue;
            if (!directKids.every(k => k.matches('a, button, [role="tab"]'))) continue;
          }
          const items = (isHeaderDiv
            ? Array.from(navEl.children)
            : Array.from(navEl.querySelectorAll('a, button, [role="tab"]'))
          ).filter(el => B.isVisible(el));
          if (items.length < 2 || items.length > 5) continue;
          const ncs = getComputedStyle(navEl);
          // Only horizontal nav bars (not vertical drawer menus)
          const firstR = items[0].getBoundingClientRect();
          const lastR = items[items.length - 1].getBoundingClientRect();
          if (Math.abs(firstR.top - lastR.top) > 12) continue;
          const scroller = (ncs.overflowX === "auto" || ncs.overflowX === "scroll" || ncs.overflowX === "hidden" || ncs.overflowX === "clip")
            ? navEl
            : navEl.parentElement && ["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(navEl.parentElement).overflowX)
              ? navEl.parentElement
              : null;
          if (!scroller) continue;
          const overflowPx = scroller.scrollWidth - scroller.clientWidth;
          if (overflowPx >= 8) {
            const ref = B.getElementRef(navEl);
            const key = "container-overflow:nav:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "container-overflow:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@nav+" + vpName + ":" + hash,
                rule: "container-overflow",
                severity: "warn",
                confidence: "measured",
                conditions: ["container-overflow", "clipped-nav", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: 'Primary mobile nav with ' + items.length + ' tabs overflows by +' + Math.round(overflowPx) + 'px, clipping or hiding trailing tabs.',
                cause: "Horizontal mobile nav items and icons exceed the narrow viewport width.",
                evidence: {
                  itemCount: items.length,
                  overflowPx: Math.round(overflowPx),
                  viewport: vpLabel,
                },
                fix: {
                  verified: false,
                  hint: "Hide secondary tab icons and tighten mobile tab padding below 540px so all " + items.length + " primary tabs fit visibly without clipping.",
                },
              });
            }
          }
        }
      }
    }

    return out;
  })()`);

  // ------------------------------------------------------------------
  // 2b. Pinned top header/nav bar spacing, overlap, and transparency on scroll
  //     Catches: (a) transparent fixed/sticky nav bar letting scrolled content bleed through,
  //     (b) stacked pinned top bars overlapping vertically (e.g. topbar 0..59px + fixed nav at top: 53px),
  //     (c) uncovered gap between top of viewport / header and a pinned nav bar below it.
  // ------------------------------------------------------------------
  if (opts.checkContainerOverflow || opts.checkTextCollision) {
    const pinnedFindings = await page.evaluate<Finding[]>(`(() => {
      const B = window.__creak;
      const out = [];
      const vpName = ${JSON.stringify(opts.viewportName)};
      const vpLabel = vpName + " (" + window.innerWidth + "x" + window.innerHeight + ")";
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // Do not scroll the background page or flag page-shell pinned bars while a modal dialog is open
      const hasOpenDialog = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"]')).some((d) => {
        if (!B.isVisible(d)) return false;
        const dr = d.getBoundingClientRect();
        return dr.width >= 180 && dr.height >= 120;
      });
      if (hasOpenDialog) return [];
      const origScrollY = window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
      if (maxScroll > 60) {
        window.scrollTo(0, Math.min(180, maxScroll));
      }

      const parseAlpha = (bg) => {
        if (!bg || bg === "transparent") return 0;
        const m = bg.match(/rgba?\\(\\s*[\\d.]+\\s*,\\s*[\\d.]+\\s*,\\s*[\\d.]+(?:\\s*,\\s*([\\d.]+))?\\s*\\)/);
        if (!m) return 1;
        return m[1] === undefined ? 1 : parseFloat(m[1]);
      };

      const hasBackdropBlur = (cs) => {
        const bf = cs.backdropFilter || cs.webkitBackdropFilter || "";
        return Boolean(bf && bf !== "none");
      };

      const bars = [];
      const all = Array.from(document.querySelectorAll("header, nav, div, aside"));
      for (const el of all) {
        if (!B.isVisible(el)) continue;
        if (el.closest('dialog, [role="dialog"], [aria-modal="true"]')) continue;
        const cs = getComputedStyle(el);
        if (cs.position !== "fixed" && cs.position !== "sticky") continue;
        const r = el.getBoundingClientRect();
        if (r.width < vw * 0.65 || r.height < 24 || r.height > 150) continue;
        if (r.top < -4 || r.top > 180) continue;
        if (!el.querySelector("a, button, [role='tab']")) continue;
        // Skip full-screen backdrops/modals
        if (r.height > vh * 0.45) continue;
        let bgAlpha = parseAlpha(cs.backgroundColor);
        if (bgAlpha < 0.5 && cs.backgroundImage && cs.backgroundImage !== "none") bgAlpha = 1;
        if (bgAlpha < 0.5) {
          // Check if an immediate child fills >= 80% of bar with an opaque background
          for (const ch of Array.from(el.children)) {
            const cr = ch.getBoundingClientRect();
            const ccs = getComputedStyle(ch);
            if (cr.width >= r.width * 0.8 && cr.height >= r.height * 0.8 && (parseAlpha(ccs.backgroundColor) >= 0.5 || hasBackdropBlur(ccs))) {
              bgAlpha = 1;
              break;
            }
          }
        }
        bars.push({
          el,
          pos: cs.position,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          height: r.height,
          z: parseInt(cs.zIndex, 10) || 0,
          bgAlpha,
          blurred: hasBackdropBlur(cs),
        });
      }

      // Drop nested bars (keep outer bar)
      const topBars = bars
        .filter((b) => !bars.some((o) => o !== b && o.el.contains(b.el)))
        .sort((a, b) => a.top - b.top);

      // (a) Transparent pinned bar over scrollable content
      if (maxScroll > 60) {
        for (const bar of topBars) {
          if (bar.bgAlpha < 0.5 && !bar.blurred) {
            const ref = B.getElementRef(bar.el);
            const key = "pinned-bar-transparent:" + ref.selector + ":" + vpName;
            const hash = B.stableHash(key);
            out.push({
              id: "container-overflow:pinned-transparent@" + vpName + ":" + hash,
              rule: "container-overflow",
              severity: "error",
              confidence: "measured",
              conditions: ["sticky", "scroll", vpName],
              trigger: "scrolled @ " + vpLabel,
              where: ref,
              instances: 1,
              symptom: "Pinned " + bar.pos + " <" + ref.tag + "> has a transparent background over scrollable content (scrolled text bleeds through it).",
              cause: "Element is position: " + bar.pos + " at top: " + Math.round(bar.top) + "px without an opaque background or backdrop-filter.",
              evidence: { position: bar.pos, topPx: Math.round(bar.top), heightPx: Math.round(bar.height), bgAlpha: bar.bgAlpha, viewport: vpLabel },
              fix: { verified: false, hint: "Set an opaque background (e.g. background: var(--surface)) and proper z-index on the pinned navigation bar." },
            });
          }
        }
      }

      // (b) Overlapping or gapped stacked pinned top bars
      for (let i = 0; i < topBars.length - 1; i++) {
        const upper = topBars[i];
        const lower = topBars[i + 1];
        const horizOverlap = Math.min(upper.right, lower.right) - Math.max(upper.left, lower.left);
        if (horizOverlap < 20) continue;
        const overlapPx = upper.bottom - lower.top;
        const gapPx = lower.top - upper.bottom;
        if (overlapPx > 2) {
          const ref = B.getElementRef(lower.el);
          const hash = B.stableHash("pinned-overlap:" + ref.selector + ":" + vpName);
          out.push({
            id: "container-overflow:pinned-overlap@" + vpName + ":" + hash,
            rule: "container-overflow",
            severity: "error",
            confidence: "measured",
            conditions: ["sticky", "overlap", vpName],
            trigger: "scrolled @ " + vpLabel,
            where: ref,
            instances: 1,
            symptom: "Pinned <" + ref.tag + "> (top: " + Math.round(lower.top) + "px) overlaps the header above it (bottom: " + Math.round(upper.bottom) + "px) by " + Math.round(overlapPx) + "px.",
            cause: "Hardcoded fixed/sticky top offset (" + Math.round(lower.top) + "px) does not match the actual height (" + Math.round(upper.height) + "px) of the pinned header above it.",
            evidence: { upperBottomPx: Math.round(upper.bottom), lowerTopPx: Math.round(lower.top), overlapPx: Math.round(overlapPx), viewport: vpLabel },
            fix: { verified: false, hint: "Align the lower pinned bar's top offset with the upper header's exact height (" + Math.round(upper.height) + "px) or place both inside one sticky wrapper." },
          });
        } else if (maxScroll > 60 && gapPx >= 8) {
          const ref = B.getElementRef(lower.el);
          const hash = B.stableHash("pinned-gap:" + ref.selector + ":" + vpName);
          out.push({
            id: "container-overflow:pinned-gap@" + vpName + ":" + hash,
            rule: "container-overflow",
            severity: "error",
            confidence: "measured",
            conditions: ["sticky", "scroll", vpName],
            trigger: "scrolled @ " + vpLabel,
            where: ref,
            instances: 1,
            symptom: "Scrolled content peeks through a " + Math.round(gapPx) + "px uncovered gap between stacked pinned bars (y=" + Math.round(upper.bottom) + "px–" + Math.round(lower.top) + "px).",
            cause: "Lower pinned bar top offset (" + Math.round(lower.top) + "px) exceeds the upper header height (" + Math.round(upper.bottom) + "px).",
            evidence: { upperBottomPx: Math.round(upper.bottom), lowerTopPx: Math.round(lower.top), gapPx: Math.round(gapPx), viewport: vpLabel },
            fix: { verified: false, hint: "Match the lower pinned bar top offset to " + Math.round(upper.bottom) + "px so scrolled content cannot bleed through above it." },
          });
        }
      }

      // (c) Single pinned top bar floating below y=0 with an uncovered gap above it on scroll
      if (maxScroll > 60 && topBars.length > 0 && topBars[0].top >= 12) {
        const first = topBars[0];
        // Ignore intentional floating pill navbars with horizontal side margins (e.g. centered island navs with inset >= 16px)
        const fr = first.el.getBoundingClientRect();
        if (fr.left <= 6 && vw - fr.right <= 6) {
          const ref = B.getElementRef(first.el);
          const hash = B.stableHash("pinned-float-gap:" + ref.selector + ":" + vpName);
          out.push({
            id: "container-overflow:pinned-float-gap@" + vpName + ":" + hash,
            rule: "container-overflow",
            severity: "error",
            confidence: "measured",
            conditions: ["sticky", "scroll", vpName],
            trigger: "scrolled @ " + vpLabel,
            where: ref,
            instances: 1,
            symptom: "Full-width pinned <" + ref.tag + "> floats at top: " + Math.round(first.top) + "px with an uncovered " + Math.round(first.top) + "px scroll gap above it.",
            cause: "Pinned nav assumes a sticky header above it, but no pinned header covers y=0.." + Math.round(first.top) + "px while scrolled.",
            evidence: { topPx: Math.round(first.top), heightPx: Math.round(first.height), viewport: vpLabel },
            fix: { verified: false, hint: "Pin the header above it cleanly (check for ancestor overflow: hidden breaking position: sticky) or set top: 0." },
          });
        }
      }

      window.scrollTo(0, origScrollY);
      return out;
    })()`);
    findings.push(...pinnedFindings);
  }

  // ------------------------------------------------------------------
  // 3. Interactive disclosure exploration: open menus/listboxes using real CDP pointer clicks
  //    (so Radix DropdownMenu/Select open!), inspect bleed & clipping, and guarantee clean close.
  // ------------------------------------------------------------------
  if (opts.exploreDisclosures && opts.checkTextCollision) {
    const triggers = await page.evaluate<Array<{ selector: string; cx: number; cy: number }>>(`(() => {
      const B = window.__creak;
      const els = Array.from(document.querySelectorAll('[aria-haspopup="menu"], [aria-haspopup="listbox"], [aria-haspopup="dialog"]'));
      const out = [];
      for (const el of els) {
        if (!B.isVisible(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.top < 0 || r.bottom > window.innerHeight) continue;
        out.push({ selector: B.getSelector(el), cx: r.left + r.width / 2, cy: r.top + r.height / 2 });
        if (out.length >= 6) break;
      }
      return out;
    })()`);

    for (const trig of triggers) {
      try {
        await page.dispatchMouseClick(trig.cx, trig.cy);
        await page.waitFrames(2);

        const popIssues = await page.evaluate<Finding[]>(`(() => {
          const B = window.__creak;
          const out = [];
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const popovers = Array.from(document.querySelectorAll('[role="menu"], [role="listbox"], [role="dialog"], [data-radix-popper-content-wrapper]'));
          for (const pop of popovers) {
            if (!B.isVisible(pop)) continue;
            const r = pop.getBoundingClientRect();
            const bleedRight = r.right - vw;
            const bleedLeft = -r.left;
            const bleedBottom = r.bottom - vh;
            if (bleedRight > 4 || bleedLeft > 4) {
              const ref = B.getElementRef(pop);
              const px = Math.round(Math.max(bleedRight, bleedLeft));
              const hash = B.stableHash("popover-bleed:" + ref.selector);
              out.push({
                id: "horizontal-overflow:popover@" + ${JSON.stringify(opts.viewportName)} + ":" + hash,
                rule: "horizontal-overflow",
                severity: "error",
                confidence: "measured",
                conditions: ["popover", ${JSON.stringify(opts.viewportName)}],
                trigger: "opened popover via " + ${JSON.stringify(trig.selector)} + " @ " + ${JSON.stringify(opts.viewportName)},
                where: ref,
                instances: 1,
                symptom: "Opened popover/menu bleeds +" + px + "px outside the " + vw + "px viewport.",
                cause: "Popover lacks collision avoidance or viewport boundary clamping.",
                evidence: { bleedPx: px, viewportWidthPx: vw, bleedBottomPx: Math.round(Math.max(0, bleedBottom)) },
                fix: { verified: false, hint: "Enable collisionPadding / avoidCollisions on the popover or constrain max-w-[calc(100vw-16px)]." },
              });
            }
          }
          return out;
        })()`);
        findings.push(...popIssues);
      } catch {
        // ignore interaction errors
      } finally {
        await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" }).catch(() => {});
        await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" }).catch(() => {});
        await page.waitFrames(1).catch(() => {});
        // If Escape did not close a non-Radix toggle menu (like a custom React button), click the trigger again to close it!
        const stillOpen = await page.evaluate<boolean>(`(() => {
          const el = document.querySelector(${JSON.stringify(trig.selector)});
          return Boolean(el && el.getAttribute("aria-expanded") === "true");
        })()`).catch(() => false);
        if (stillOpen) {
          await page.dispatchMouseClick(trig.cx, trig.cy).catch(() => {});
          await page.waitFrames(1).catch(() => {});
        }
      }
    }
  }

  return findings;
}
