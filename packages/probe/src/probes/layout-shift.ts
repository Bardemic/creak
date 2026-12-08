import type { ElementRef, Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";
import { injectCreakHelpers, sourceOrSelectorKey } from "../source-map.ts";

export interface LayoutShiftProbeOptions {
  url: string;
  viewportName: string;
  checkUnsizedMedia: boolean;
  checkNumericJitter: boolean;
  checkInteractionShift: boolean;
  checkColdLoadShift: boolean;
}

/**
 * Probes four distinct shift classes:
 *  1. unsized-media: <img> missing width/height or CSS aspect-ratio/fixed height
 *  2. numeric-jitter: digits changing width between "111" and "888" without tabular-nums (counterfactually verified!)
 *  3. interaction-shift: layout geometry shifting on :hover / :focus-visible / :active (bypassing CLS hadRecentInput!)
 *  4. layout-shift: cold-load CDP Fetch staged replay (holds images/fonts, releases each class, attributes causal shift)
 */
export async function runLayoutShiftProbe(
  page: PageSession,
  opts: LayoutShiftProbeOptions,
): Promise<Finding[]> {
  const findings: Finding[] = [];

  // ------------------------------------------------------------------
  // 1 & 2. In-page checks: unsized-media & numeric-jitter
  // ------------------------------------------------------------------
  if (opts.checkUnsizedMedia || opts.checkNumericJitter) {
    const inPage = await page.evaluate<Finding[]>(`(() => {
      const B = window.__creak;
      const out = [];
      const seen = new Set();
      const vpName = ${JSON.stringify(opts.viewportName)};

      // 1. unsized-media
      if (${JSON.stringify(opts.checkUnsizedMedia)}) {
        const imgs = Array.from(document.querySelectorAll("img"));
        for (const img of imgs) {
          if (!B.isVisible(img)) continue;
          const rect = img.getBoundingClientRect();
          if (rect.width < 24 || rect.height < 24) continue;

          const hasAttrDims = img.hasAttribute("width") && img.hasAttribute("height");
          const cs = getComputedStyle(img);
          const hasAspectRatio = cs.aspectRatio && cs.aspectRatio !== "auto";
          // Check if an explicit fixed height was declared in inline style or CSS (approximated by matching parent box / object-fit)
          const hasFixedInline = Boolean(img.style.height && img.style.width);
          const hasAbsoluteFill = cs.position === "absolute" && cs.inset === "0px";

          // Inspect matched CSS height rules via inline/class hints for explicit dimensions
          const cls = typeof img.className === "string" ? img.className : "";
          const hasExplicitHeightClass = /(?:^|\\s)(?:h-\\d+|h-\\[|size-\\d+|aspect-)/.test(cls);

          // Skip images isolated from document flow by an absolute, aspect-ratio, or fixed-height overflow-hidden container
          let isolatedFromFlow = cs.position === "absolute" || cs.position === "fixed";
          if (!isolatedFromFlow) {
            let anc = img.parentElement;
            let depth = 0;
            while (anc && anc !== document.body && depth < 3) {
              const acs = getComputedStyle(anc);
              const ancHasAspect = acs.aspectRatio && acs.aspectRatio !== "auto";
              const ancCls = typeof anc.className === "string" ? anc.className : "";
              const ancHasExplicitHeight =
                anc.style.height !== "" ||
                /(?:^|\\s)(?:h-\\d+|h-\\[|size-\\d+|aspect-)/.test(ancCls);
              if (
                acs.position === "absolute" ||
                acs.position === "fixed" ||
                ancHasAspect ||
                ((acs.overflow === "hidden" || acs.overflowY === "hidden" || acs.overflow === "clip") &&
                  ancHasExplicitHeight)
              ) {
                isolatedFromFlow = true;
                break;
              }
              anc = anc.parentElement;
              depth++;
            }
          }

          if (!hasAttrDims && !hasAspectRatio && !hasFixedInline && !hasAbsoluteFill && !hasExplicitHeightClass && !isolatedFromFlow) {
            const ref = B.getElementRef(img);
            const key = "unsized-media:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector);
            if (seen.has(key)) continue;
            seen.add(key);

            const natW = img.naturalWidth || Math.round(rect.width);
            const natH = img.naturalHeight || Math.round(rect.height);
            const hash = B.stableHash(key);
            out.push({
              id: "unsized-media:" + ref.selector.replace(/\\s+/g, "").slice(0, 26) + ":" + hash,
              rule: "unsized-media",
              severity: "error",
              confidence: "inferred",
              conditions: ["cold-load", vpName],
              trigger: "initial render @ " + vpName,
              where: ref,
              instances: 1,
              symptom: "<img> renders at " + Math.round(rect.width) + "x" + Math.round(rect.height) + "px without intrinsic width/height or CSS aspect-ratio.",
              cause: "Browser cannot reserve layout space before image bytes arrive, causing cold-load layout shift.",
              evidence: {
                renderedWidth: Math.round(rect.width),
                renderedHeight: Math.round(rect.height),
                naturalWidth: natW,
                naturalHeight: natH,
                src: (img.getAttribute("src") || "").slice(0, 80),
              },
              fix: {
                verified: false,
                hint: 'Add width={' + natW + '} height={' + natH + '} or an explicit CSS aspect-ratio (e.g. aspect-video / h-48).',
              },
            });
          }
        }
      }

      // 2. numeric-jitter (111 <-> 888)
      if (${JSON.stringify(opts.checkNumericJitter)}) {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let tNode;
        let checked = 0;
        while ((tNode = walker.nextNode()) && checked < 60) {
          const raw = (tNode.textContent || "").trim();
          if (!raw || raw.length > 28) continue;
          // Skip static years, dates ("Jan 22", "Nov 12"), period chips ("7d", "30d", "90d"), phone numbers, and IDs ("#482", "INC-1042")
          if (/©|copyright|\\b(19|20)\\d{2}\\b|^#\\d+$|^[A-Z]{2,5}-\\d+$|^\\d+[dhwm]$|\\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\\s+\\d{1,2}\\b|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\(\\d{3}\\)/i.test(raw)) continue;

          // Target live-looking numeric metrics (currency, decimals, percentages, timers, aligned table numbers)
          const digits = raw.match(/\\d/g);
          if (!digits || digits.length < 2) continue;
          const nonSpaceLen = raw.replace(/\\s/g, "").length;
          if (digits.length / nonSpaceLen < 0.28) continue;

          const el = tNode.parentElement;
          if (!el || !B.isVisible(el)) continue;
          if (el.closest("code, pre, footer, time, svg")) continue;

          const cs = getComputedStyle(el);
          // Focus on high-signal numeric slots: live/timer/aria-live metrics, aligned table cells, or values that visibly push a sibling!
          const isLiveAttr =
            el.hasAttribute("aria-live") ||
            el.getAttribute("role") === "timer" ||
            el.getAttribute("role") === "status" ||
            Boolean(el.closest('[aria-live], [role="timer"]'));
          const inTableCell = Boolean(el.closest("td"));
          const hasTightSibling = Boolean(el.nextElementSibling && getComputedStyle(el).display.startsWith("inline"));
          if (!isLiveAttr && !inTableCell && !hasTightSibling) continue;
          if (cs.fontVariantNumeric && cs.fontVariantNumeric.includes("tabular-nums")) continue;
          if (cs.fontFamily && /mono|courier|consolas|menlo/i.test(cs.fontFamily)) continue;

          checked++;
          const orig = tNode.textContent;
          const narrowStr = orig.replace(/\\d/g, "1");
          const wideStr = orig.replace(/\\d/g, "8");

          const measure = () => {
            const range = document.createRange();
            range.selectNodeContents(tNode);
            const r = range.getBoundingClientRect();
            const sib = el.nextElementSibling;
            const sibX = sib ? sib.getBoundingClientRect().x : 0;
            return { w: r.width, sibX };
          };

          let deltaW = 0;
          let sibDelta = 0;
          let verified = false;
          let deltaAfter = 0;

          try {
            tNode.textContent = narrowStr;
            const m1 = measure();
            tNode.textContent = wideStr;
            const m8 = measure();
            deltaW = Math.abs(m8.w - m1.w);
            sibDelta = Math.abs(m8.sibX - m1.sibX);

            if (deltaW >= 0.75 || sibDelta >= 0.5) {
              // Counterfactual verification: apply tabular-nums live!
              const prevFvn = el.style.getPropertyValue("font-variant-numeric");
              try {
                el.style.setProperty("font-variant-numeric", "tabular-nums", "important");
                tNode.textContent = narrowStr;
                const f1 = measure();
                tNode.textContent = wideStr;
                const f8 = measure();
                deltaAfter = Math.abs(f8.w - f1.w);
                verified = deltaAfter < 0.5;
              } finally {
                if (prevFvn) el.style.setProperty("font-variant-numeric", prevFvn);
                else el.style.removeProperty("font-variant-numeric");
              }
            }
          } finally {
            tNode.textContent = orig;
          }

          if (deltaW >= 0.75 || sibDelta >= 0.5) {
            const ref = B.getElementRef(el);
            const key = "numeric-jitter:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector);
            if (seen.has(key)) continue;
            seen.add(key);

            const hash = B.stableHash(key);
            out.push({
              id: "numeric-jitter:" + ref.selector.replace(/\\s+/g, "").slice(0, 26) + ":" + hash,
              rule: "numeric-jitter",
              severity: "warn",
              confidence: verified ? "measured" : "inferred",
              conditions: ["digits", vpName],
              trigger: 'digit swap ("111" ↔ "888") @ ' + vpName,
              where: ref,
              instances: 1,
              symptom: 'Numeric text "' + raw + '" shifts width by ' + deltaW.toFixed(1) + 'px' + (sibDelta >= 0.5 ? ' (pushing next sibling by ' + sibDelta.toFixed(1) + 'px)' : '') + ' when digits change.',
              cause: "Proportional font numerals lack font-variant-numeric: tabular-nums.",
              evidence: {
                sampleText: raw,
                widthDeltaPx: Number(deltaW.toFixed(2)),
                siblingShiftPx: Number(sibDelta.toFixed(2)),
                widthDeltaAfterPx: Number(deltaAfter.toFixed(2)),
              },
              fix: {
                verified,
                hint: "Add tabular-nums (font-variant-numeric: tabular-nums) to <" + ref.tag + ">.",
                after: verified ? { widthDeltaPx: Number(deltaAfter.toFixed(2)) } : undefined,
              },
            });
          }
        }
      }

      return out;
    })()`);

    findings.push(...inPage);
  }

  // ------------------------------------------------------------------
  // 3. interaction-shift: layout box shifts on :hover / :focus-visible / :active
  // ------------------------------------------------------------------
  if (opts.checkInteractionShift) {
    await page.evaluate(`(() => {
      let style = document.getElementById("__creak-freeze-transitions");
      if (!style) {
        style = document.createElement("style");
        style.id = "__creak-freeze-transitions";
        style.textContent = "* { transition-duration: 0s !important; animation-duration: 0s !important; }";
        document.head.appendChild(style);
      }
    })()`);

    try {
      const interactives = await page.evaluate<Array<{ selector: string; ref: ElementRef }>>(`(() => {
        const B = window.__creak;
        const sel = 'button, a[href], [role="button"], [role="tab"]';
        const seenSigs = new Set();
        const out = [];
        for (const el of Array.from(document.querySelectorAll(sel))) {
          if (!B.isVisible(el)) continue;
          // Skip off-screen WCAG skip-links (left: -9999px) which intentionally move on-screen on :focus
          const initRect = el.getBoundingClientRect();
          if (initRect.right <= 0 || initRect.bottom <= 0 || el.offsetLeft < -100) continue;
          const sig = B.getStyleSignature(el);
          if (seenSigs.has(sig)) continue;
          seenSigs.add(sig);
          out.push({ selector: B.getSelector(el), ref: B.getElementRef(el) });
          if (out.length >= 30) break;
        }
        return out;
      })()`);

      const seenShift = new Set<string>();

      for (const item of interactives) {
        const nodeId = await page.queryNodeId(item.selector);
        if (!nodeId) continue;

        const baseBoxes = await page.evaluate<
          Array<{ sel: string; x: number; y: number; w: number; h: number }>
        >(`(() => {
          const el = document.querySelector(${JSON.stringify(item.selector)});
          if (!el) return [];
          const targets = [el];
          if (el.nextElementSibling) targets.push(el.nextElementSibling);
          if (el.previousElementSibling) targets.push(el.previousElementSibling);
          if (el.parentElement) targets.push(el.parentElement);
          // Use layout metrics (offsetWidth/offsetHeight/offsetLeft/offsetTop) so intentional GPU transform: scale() is NOT falsely flagged!
          return targets.map(t => ({
            sel: window.__creak.getSelector(t),
            x: t.offsetLeft,
            y: t.offsetTop,
            w: t.offsetWidth,
            h: t.offsetHeight,
          }));
        })()`);

        if (baseBoxes.length === 0) continue;

        for (const state of [
          { name: "hover", pseudo: ["hover"] },
          { name: "focus-visible", pseudo: ["focus", "focus-visible"] },
          { name: "active", pseudo: ["active"] },
        ]) {
          try {
            await page.forcePseudoState(nodeId, state.pseudo);
            await page.waitFrames(1);

            const afterBoxes = await page.evaluate<{
              boxes: Array<{ sel: string; x: number; y: number; w: number; h: number }>;
              fontWeightChanged: boolean;
              borderChanged: boolean;
            }>(`(() => {
              const el = document.querySelector(${JSON.stringify(item.selector)});
              if (!el) return { boxes: [], fontWeightChanged: false, borderChanged: false };
              const targets = [el];
              if (el.nextElementSibling) targets.push(el.nextElementSibling);
              if (el.previousElementSibling) targets.push(el.previousElementSibling);
              if (el.parentElement) targets.push(el.parentElement);
              const cs = getComputedStyle(el);
              return {
                boxes: targets.map(t => ({
                  sel: window.__creak.getSelector(t),
                  x: t.offsetLeft,
                  y: t.offsetTop,
                  w: t.offsetWidth,
                  h: t.offsetHeight,
                })),
                fontWeightChanged: parseInt(cs.fontWeight, 10) >= 600,
                borderChanged: parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0,
              };
            })()`);

            let maxShift = 0;
            let shiftedSibling = false;
            for (let i = 0; i < Math.min(baseBoxes.length, afterBoxes.boxes.length); i++) {
              const b = baseBoxes[i]!;
              const a = afterBoxes.boxes[i]!;
              const dx = Math.abs(a.x - b.x);
              const dy = Math.abs(a.y - b.y);
              const dw = Math.abs(a.w - b.w);
              const dh = Math.abs(a.h - b.h);
              const m = Math.max(dx, dy, dw, dh);
              if (m > maxShift) {
                maxShift = m;
                shiftedSibling = i > 0;
              }
            }

            if (maxShift >= 1) {
              const key = `interaction-shift:${sourceOrSelectorKey(item.ref.source, item.selector)}:${state.name}`;
              if (!seenShift.has(key)) {
                seenShift.add(key);
                const hash = simpleHash(key);
                const conds = [state.name, opts.viewportName];
                findings.push({
                  id: `interaction-shift:${item.selector.replace(/\s+/g, "").slice(0, 26)}@${state.name}:${hash}`,
                  rule: "interaction-shift",
                  severity: "error",
                  confidence: "measured",
                  conditions: conds,
                  trigger: `:${state.name} @ ${opts.viewportName}`,
                  where: item.ref,
                  instances: 1,
                  symptom: `Layout box ${shiftedSibling ? "and neighboring elements shifted" : "changed size"} by ${maxShift}px on :${state.name}.`,
                  cause: `State rule alters layout geometry (e.g. adding border-width, changing padding, or bumping font-weight) instead of using box-shadow/outline/transform.`,
                  evidence: {
                    state: state.name,
                    maxShiftPx: maxShift,
                    shiftedSibling,
                  },
                  fix: {
                    verified: false,
                    hint: "Keep border width transparent at rest (border border-transparent), use ring/outline instead of border, or animate transform instead of layout size.",
                  },
                });
              }
            }
          } finally {
            await page.forcePseudoState(nodeId, []);
          }
        }
      }

      // 3b. Click-induced sibling shift on segmented controls / filter pill groups (e.g. conditional Reset button mounting!)
      const pillGroups = await page.evaluate<
        Array<{
          containerSel: string;
          ref: ElementRef;
          buttons: Array<{ sel: string; label: string; cx: number; cy: number; x: number; y: number; w: number }>;
        }>
      >(`(() => {
        const B = window.__creak;
        const out = [];
        const containers = Array.from(document.querySelectorAll("div, section, [role='tablist'], [role='group']"));
        for (const c of containers) {
          if (!B.isVisible(c) || c.closest("nav, form, header, table")) continue;
          const kids = Array.from(c.children).filter(
            (k) => (k.tagName === "BUTTON" || k.getAttribute("role") === "tab") && B.isVisible(k) && !k.disabled,
          );
          if (kids.length < 3 || kids.length > 8) continue;
          const rects = kids.map((k) => ({ el: k, r: k.getBoundingClientRect() }));
          const firstTop = rects[0].r.top;
          const sameRow = rects.every((x) => Math.abs(x.r.top - firstTop) <= 6 && x.r.height <= 44 && x.r.width <= 150);
          if (!sameRow) continue;
          const labels = kids.map((k) => (k.innerText || "").replace(/\\s+/g, " ").trim());
          if (labels.some((l) => !l || l.length > 24 || /delete|remove|logout|sign out|submit|save|cancel|close|new |create |add |trigger/i.test(l))) {
            continue;
          }
          // Skip if buttons aren't all inside viewport
          if (rects.some((x) => x.r.top < 0 || x.r.bottom > window.innerHeight || x.r.left < 0 || x.r.right > window.innerWidth)) {
            continue;
          }
          out.push({
            containerSel: B.getSelector(c),
            ref: B.getElementRef(c),
            buttons: rects.map((x, idx) => ({
              sel: B.getSelector(x.el),
              label: labels[idx],
              cx: x.r.left + x.r.width / 2,
              cy: x.r.top + x.r.height / 2,
              x: x.r.left + window.scrollX,
              y: x.r.top + window.scrollY,
              w: x.r.width,
            })),
          });
          if (out.length >= 4) break;
        }
        return out;
      })()`);

      for (const grp of pillGroups) {
        const second = grp.buttons[1];
        const first = grp.buttons[0];
        if (!second || !first) continue;
        try {
          const beforeClientW = await page.evaluate<number>(`document.documentElement.clientWidth`);
          await page.dispatchMouseClick(second.cx, second.cy);
          await page.waitFrames(1);
          const afterRes = await page.evaluate<{
            clientW: number;
            boxes: Array<{ x: number; y: number; w: number } | null>;
          }>(`(() => {
            const sels = ${JSON.stringify(grp.buttons.map((b) => b.sel))};
            return {
              clientW: document.documentElement.clientWidth,
              boxes: sels.map((s) => {
                const el = document.querySelector(s);
                if (!el || !window.__creak.isVisible(el)) return null;
                const r = el.getBoundingClientRect();
                return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width };
              }),
            };
          })()`);

          // Ignore horizontal shifts solely attributable to classic vertical scrollbar appearing/disappearing when a filtered list shrinks
          const scrollbarDelta = Math.abs(afterRes.clientW - beforeClientW);
          let maxShift = 0;
          for (let i = 0; i < grp.buttons.length; i++) {
            const b = grp.buttons[i]!;
            const a = afterRes.boxes[i];
            if (!a) continue;
            const dx = Math.max(0, Math.abs(a.x - b.x) - scrollbarDelta);
            const dy = Math.abs(a.y - b.y);
            const dw = Math.abs(a.w - b.w);
            const m = Math.max(dx, dy, dw);
            if (m > maxShift) maxShift = m;
          }

          if (maxShift >= 2) {
            const key = `interaction-shift:click:${grp.ref.source ? `${grp.ref.source.file}:${grp.ref.source.line}` : grp.containerSel}`;
            if (!seenShift.has(key)) {
              seenShift.add(key);
              const hash = simpleHash(key);
              findings.push({
                id: `interaction-shift:${grp.containerSel.replace(/\s+/g, "").slice(0, 26)}@click:${hash}`,
                rule: "interaction-shift",
                severity: "error",
                confidence: "measured",
                conditions: ["click", opts.viewportName],
                trigger: `click "${second.label}" @ ${opts.viewportName}`,
                where: grp.ref,
                instances: 1,
                symptom: `Clicking "${second.label}" shifted sibling buttons in its group by ${Math.round(maxShift)}px.`,
                cause: `Toggling a filter/tab control conditionally mounts/resizes a peer element (e.g. Reset button or bold active text) inside the same flex row, jumping buttons under the cursor.`,
                evidence: {
                  state: "click",
                  clickedLabel: second.label,
                  maxShiftPx: Number(maxShift.toFixed(1)),
                },
                fix: {
                  verified: false,
                  hint: "Reserve stable layout space for conditional Reset/Clear controls (e.g. invisible/opacity-0 pointer-events-none when inactive) and keep active/inactive pill widths fixed.",
                },
              });
            }
          }
        } catch {
          // Ignore click errors
        } finally {
          // Restore initial pill selection
          const restoreCoords = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
            const el = document.querySelector(${JSON.stringify(first.sel)});
            if (!el || !window.__creak.isVisible(el)) return null;
            const r = el.getBoundingClientRect();
            return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
          })()`).catch(() => null);
          if (restoreCoords) {
            await page.dispatchMouseClick(restoreCoords.cx, restoreCoords.cy).catch(() => {});
            await page.waitFrames(1).catch(() => {});
          }
        }
      }
    } finally {
      await page.evaluate(`document.getElementById("__creak-freeze-transitions")?.remove()`);
    }
  }

  // ------------------------------------------------------------------
  // 4. layout-shift: cold-load CDP Fetch staged replay (hold images/fonts -> release -> attribute!)
  // ------------------------------------------------------------------
  if (opts.checkColdLoadShift) {
    const coldFindings = await runColdLoadStagedShiftReplay(page, opts.url, opts.viewportName);
    findings.push(...coldFindings);
  }

  return findings;
}

async function runColdLoadStagedShiftReplay(
  page: PageSession,
  url: string,
  viewportName: string,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const heldImages: Array<{ requestId: string; url: string }> = [];
  const heldFonts: Array<{ requestId: string; url: string }> = [];

  await page.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.send("Fetch.enable", {
    patterns: [
      { resourceType: "Image", requestStage: "Request" },
      { resourceType: "Font", requestStage: "Request" },
    ],
  });

  const unsubPaused = page.on("Fetch.requestPaused", (params: any) => {
    const reqId = params.requestId as string;
    const reqUrl = String(params.request?.url ?? "");
    const resType = String(params.resourceType ?? "");
    if (resType === "Image") {
      heldImages.push({ requestId: reqId, url: reqUrl });
    } else if (resType === "Font") {
      heldFonts.push({ requestId: reqId, url: reqUrl });
    } else {
      void page.send("Fetch.continueRequest", { requestId: reqId }).catch(() => {});
    }
  });

  // Preserve detected dark-mode strategy across the cold-load Page.navigate reload
  const savedDarkMode = await page
    .evaluate<{ strategy: string | null; appRoot: string | null }>(`(() => ({
      strategy: typeof window.__creakDarkModeStrategy === "string" ? window.__creakDarkModeStrategy : null,
      appRoot: typeof window.__creakDarkModeAppRoot === "string" ? window.__creakDarkModeAppRoot : null,
    }))()`)
    .catch(() => ({ strategy: null, appRoot: null }));

  try {
    // Navigate while images & fonts are held; wait for DOMContentLoaded + brief render settle
    let unsubDcl: (() => void) | null = null;
    const dclPromise = new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        unsubDcl?.();
        resolve();
      }, 2500);
      unsubDcl = page.on("Page.domContentEventFired", () => {
        clearTimeout(timer);
        unsubDcl?.();
        resolve();
      });
    });

    await page.send("Page.navigate", { url });
    await dclPromise;
    // Allow React/Vite client hydration to paint initial DOM while images & fonts remain paused
    await page.evaluate(`(async () => {
      for (let i = 0; i < 20; i++) {
        if (document.body && document.body.innerText.trim().length > 0) break;
        await new Promise(r => setTimeout(r, 150));
      }
    })()`).catch(() => {});
    await new Promise((r) => setTimeout(r, 250));
    await injectCreakHelpers(page);
    if (savedDarkMode.strategy) {
      await page.evaluate(`(() => {
        window.__creakDarkModeStrategy = ${JSON.stringify(savedDarkMode.strategy)};
        window.__creakDarkModeAppRoot = ${JSON.stringify(savedDarkMode.appRoot)};
      })()`).catch(() => {});
    }

    const snapshotRects = async () => {
      return page.evaluate<
        Record<string, { x: number; y: number; w: number; h: number; ref: ElementRef }>
      >(`(() => {
        const B = window.__creak;
        const map = {};
        const els = Array.from(document.querySelectorAll("h1, h2, h3, p, button, a, nav, main > *, section, article, [data-testid]"));
        for (const el of els.slice(0, 120)) {
          if (!B.isVisible(el)) continue;
          const r = el.getBoundingClientRect();
          const sel = B.getSelector(el);
          map[sel] = { x: r.x, y: r.y, w: r.width, h: r.height, ref: B.getElementRef(el) };
        }
        return map;
      })()`);
    };

    const stage0 = await snapshotRects();

    // Stage 1: Release held Images and measure causal shift!
    if (heldImages.length > 0) {
      const toRelease = heldImages.splice(0, heldImages.length);
      for (const req of toRelease) {
        await page.send("Fetch.continueRequest", { requestId: req.requestId }).catch(() => {});
      }
      await page.evaluate(`(async () => {
        const imgs = Array.from(document.querySelectorAll("img"));
        await Promise.race([
          Promise.all(imgs.map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload = r; i.onerror = r; }))),
          new Promise(r => setTimeout(r, 2000))
        ]);
        await new Promise(resolve => {
          let done = false;
          const finish = () => { if (!done) { done = true; resolve(); } };
          setTimeout(finish, 180);
          requestAnimationFrame(() => requestAnimationFrame(finish));
        });
      })()`);

      const stage1 = await snapshotRects();
      const imageShifts: Array<{ sel: string; dy: number; dx: number; ref: ElementRef }> = [];
      for (const [sel, before] of Object.entries(stage0)) {
        const after = stage1[sel];
        if (!after) continue;
        const dy = Math.abs(after.y - before.y);
        const dx = Math.abs(after.x - before.x);
        if (dy >= 4 || dx >= 4) {
          imageShifts.push({ sel, dy, dx, ref: after.ref });
        }
      }

      if (imageShifts.length > 0) {
        imageShifts.sort((a, b) => Math.max(b.dy, b.dx) - Math.max(a.dy, a.dx));
        const worst = imageShifts[0]!;
        const delta = Math.round(Math.max(worst.dy, worst.dx));
        const hash = simpleHash(`layout-shift:image:${worst.sel}:${viewportName}`);
        findings.push({
          id: `layout-shift:image@${viewportName}:${hash}`,
          rule: "layout-shift",
          severity: "error",
          confidence: "measured",
          conditions: ["cold-load", "image", viewportName],
          trigger: `cold-load staged image release (${toRelease.length} img) @ ${viewportName}`,
          where: worst.ref,
          instances: imageShifts.length,
          symptom: `${imageShifts.length} element(s) jumped up to ${delta}px when late-loading image(s) arrived (worst: ${worst.ref.selector}).`,
          cause: `Released image(s) expanded from 0px height to intrinsic dimensions because width/height or aspect-ratio was not reserved.`,
          evidence: {
            resourceClass: "image",
            releasedImages: toRelease.length,
            shiftedElements: imageShifts.length,
            maxShiftPx: delta,
            worstSelector: worst.sel,
          },
          fix: {
            verified: false,
            hint: "Reserve space for above-the-fold images using explicit width/height attributes or CSS aspect-ratio.",
          },
        });
      }
    }

    const beforeFonts = await snapshotRects();

    // Stage 2: Release held Fonts and measure causal font-swap shift!
    if (heldFonts.length > 0) {
      const toRelease = heldFonts.splice(0, heldFonts.length);
      for (const req of toRelease) {
        await page.send("Fetch.continueRequest", { requestId: req.requestId }).catch(() => {});
      }
      await page.waitForStableFrames();

      const stage2 = await snapshotRects();
      const fontShifts: Array<{ sel: string; dy: number; dx: number; dh: number; ref: ElementRef }> = [];
      for (const [sel, before] of Object.entries(beforeFonts)) {
        const after = stage2[sel];
        if (!after) continue;
        const dy = Math.abs(after.y - before.y);
        const dx = Math.abs(after.x - before.x);
        const dh = Math.abs(after.h - before.h);
        if (dy >= 6 || dh >= 6) {
          fontShifts.push({ sel, dy, dx, dh, ref: after.ref });
        }
      }

      if (fontShifts.length > 0) {
        fontShifts.sort((a, b) => Math.max(b.dy, b.dh) - Math.max(a.dy, a.dh));
        const worst = fontShifts[0]!;
        const delta = Math.round(Math.max(worst.dy, worst.dh));
        const hash = simpleHash(`layout-shift:font:${worst.sel}:${viewportName}`);
        findings.push({
          id: `layout-shift:font@${viewportName}:${hash}`,
          rule: "layout-shift",
          severity: "warn",
          confidence: "measured",
          conditions: ["cold-load", "font", viewportName],
          trigger: `cold-load staged font release (${toRelease.length} font) @ ${viewportName}`,
          where: worst.ref,
          instances: fontShifts.length,
          symptom: `${fontShifts.length} element(s) shifted by up to ${delta}px when webfont(s) finished loading.`,
          cause: `Fallback font metrics differ from loaded webfont, causing text reflow on font swap.`,
          evidence: {
            resourceClass: "font",
            releasedFonts: toRelease.length,
            shiftedElements: fontShifts.length,
            maxShiftPx: delta,
            worstSelector: worst.sel,
          },
          fix: {
            verified: false,
            hint: "Keep your webfont with a generic fallback (e.g. sans-serif) and add a metric-matched fallback @font-face (size-adjust, ascent-override). Never delete the webfont for Arial or switch to display=optional without a generic fallback.",
          },
        });
      }
    }
  } finally {
    unsubPaused();
    for (const req of [...heldImages, ...heldFonts]) {
      await page.send("Fetch.continueRequest", { requestId: req.requestId }).catch(() => {});
    }
    await page.send("Fetch.disable").catch(() => {});
    await page.send("Network.setCacheDisabled", { cacheDisabled: false }).catch(() => {});
    // Ensure the page is hydrated and settled before subsequent probes (e.g. state-crawl) run
    await page.evaluate(`(async () => {
      for (let i = 0; i < 16; i++) {
        if (document.body && document.body.innerText.trim().length > 0) break;
        await new Promise(r => setTimeout(r, 150));
      }
    })()`).catch(() => {});
    await page.waitForStableFrames().catch(() => {});
    await page.waitForStableFrames();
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
