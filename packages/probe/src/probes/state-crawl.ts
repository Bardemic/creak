import type { Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";
import { injectCreakHelpers } from "../source-map.ts";
import { runClippingMotionProbe } from "./clipping-motion.ts";
import { runCollisionClipProbe } from "./collision-clip.ts";
import { runDialogFocusIndicatorCheck, runRestContrastQuickProbe } from "./contrast.ts";
import { runDeadControlProbe } from "./dead-control.ts";
import { runLayoutShiftProbe } from "./layout-shift.ts";
import { runTextStressProbe } from "./text-stress.ts";
import { runTypographyWrapProbe } from "./typography-wrap.ts";
import { runViewportTouchProbe } from "./viewport-touch.ts";
import { runVisualRhythmProbe } from "./visual-rhythm.ts";

export interface StateCrawlOptions {
  viewportName: string;
  isMobile: boolean;
  strictA11y?: boolean;
  colorSchemes?: Array<"light" | "dark">;
  checkContrast?: boolean | "dialogs-only";
  checkFocusIndicator?: boolean;
  checkHorizontalOverflow: boolean;
  checkContainerOverflow: boolean;
  checkSilentTextClip: boolean;
  checkTextCollision?: boolean;
  checkControlWrap: boolean;
  checkFlexSquish?: boolean;
  checkUglyTextWrap?: boolean;
  checkLineHeightClip?: boolean;
  checkPluralization?: boolean;
  checkMobileInputZoom: boolean;
  checkHitTarget?: boolean;
  checkControlInsetAlignment?: boolean;
  checkIconTextAlignment?: boolean;
  checkRowColumnAlignment?: boolean;
  checkSiblingControls?: boolean;
  checkTruncatedTooltip?: boolean;
  checkClippedFocus?: boolean;
  checkNestedFocusRing?: boolean;
  checkNestedInteractive?: boolean;
  checkDeadControl?: boolean;
  checkNumericJitter?: boolean;
  checkDialogs?: boolean;
}

/**
 * Multi-view & dialog state crawler:
 *  1. Opens safe primary dialog/modal triggers on the current view (never clicking form submit buttons!).
 *  2. Visits real secondary navigation tabs / sidebar views (opening mobile drawer menus when hidden).
 *  3. Runs rest-state contrast (including ::placeholder), mobile-input-zoom, overflow, clip, and visual-rhythm probes
 *     across each revealed view and dialog.
 */
export async function runStateCrawlProbe(
  page: PageSession,
  opts: StateCrawlOptions,
): Promise<Finding[]> {
  if (
    !opts.checkContrast &&
    !opts.checkFocusIndicator &&
    !opts.checkHorizontalOverflow &&
    !opts.checkContainerOverflow &&
    !opts.checkSilentTextClip &&
    !opts.checkTextCollision &&
    !opts.checkControlWrap &&
    !opts.checkFlexSquish &&
    !opts.checkUglyTextWrap &&
    !opts.checkLineHeightClip &&
    !opts.checkPluralization &&
    !opts.checkMobileInputZoom &&
    !opts.checkHitTarget &&
    !opts.checkControlInsetAlignment &&
    !opts.checkRowColumnAlignment &&
    !opts.checkSiblingControls &&
    !opts.checkTruncatedTooltip &&
    !opts.checkClippedFocus &&
    !opts.checkNestedFocusRing &&
    !opts.checkNestedInteractive &&
    !opts.checkDeadControl &&
    !opts.checkNumericJitter
  ) {
    return [];
  }

  const findings: Finding[] = [];
  const triedDialogLabels = new Set<string>();
  let totalDialogsOpened = 0;

  const probeRevealedSurface = async (
    labelPrefix: string,
    condTag: string,
    isDialog: boolean,
    meta?: { viewLabel?: string; dialogLabel?: string; dialogTriggerSelector?: string },
  ): Promise<void> => {
    const subFindings: Finding[] = [];
    if (
      opts.checkHorizontalOverflow ||
      (opts.isMobile && opts.checkMobileInputZoom) ||
      opts.checkHitTarget ||
      opts.checkNestedInteractive
    ) {
      subFindings.push(
        ...(await runViewportTouchProbe(page, {
          viewportName: opts.viewportName,
          isMobile: opts.isMobile,
          strictA11y: opts.strictA11y,
          checkHorizontalOverflow: opts.checkHorizontalOverflow,
          checkMobileInputZoom: opts.isMobile && opts.checkMobileInputZoom,
          checkHitTarget: Boolean(opts.checkHitTarget),
          checkTouchHover: false,
          checkNestedInteractive: Boolean(opts.checkNestedInteractive),
        })),
      );
    }
    if (opts.checkContainerOverflow || opts.checkSilentTextClip || opts.checkTextCollision) {
      subFindings.push(
        ...(await runCollisionClipProbe(page, {
          viewportName: opts.viewportName,
          checkTextCollision: Boolean(opts.checkTextCollision),
          checkSilentTextClip: opts.checkSilentTextClip,
          checkContainerOverflow: opts.checkContainerOverflow,
          exploreDisclosures: false,
        })),
      );
    }
    if ((!isDialog && opts.checkControlWrap) || opts.checkFlexSquish) {
      subFindings.push(
        ...(await runTextStressProbe(page, {
          viewportName: opts.viewportName,
          checkFlexTruncate: false,
          checkFlexSquish: Boolean(opts.checkFlexSquish),
          checkControlWrap: !isDialog && opts.checkControlWrap,
        })),
      );
    }
    if (opts.checkUglyTextWrap || opts.checkLineHeightClip || opts.checkPluralization) {
      subFindings.push(
        ...(await runTypographyWrapProbe(page, {
          viewportName: opts.viewportName,
          checkUglyTextWrap: Boolean(opts.checkUglyTextWrap),
          checkPluralization: !opts.isMobile && Boolean(opts.checkPluralization),
          checkLineHeightClip: Boolean(opts.checkLineHeightClip),
        })),
      );
    }
    if (
      opts.checkControlInsetAlignment ||
      opts.checkIconTextAlignment ||
      opts.checkTruncatedTooltip ||
      opts.checkSiblingControls ||
      (!isDialog && opts.checkRowColumnAlignment)
    ) {
      subFindings.push(
        ...(await runVisualRhythmProbe(page, {
          viewportName: opts.viewportName,
          checkRowColumnAlignment: !isDialog && Boolean(opts.checkRowColumnAlignment),
          checkIconTextAlignment: !isDialog && Boolean(opts.checkIconTextAlignment),
          checkControlInsetAlignment: Boolean(opts.checkControlInsetAlignment),
          checkSiblingControls: Boolean(opts.checkSiblingControls),
          checkRaggedCards: false,
          checkNestedRadius: false,
          checkTruncatedTooltip: Boolean(opts.checkTruncatedTooltip),
        })),
      );
    }
    if (opts.checkContrast === true || (opts.checkContrast === "dialogs-only" && isDialog)) {
      subFindings.push(
        ...(await runRestContrastQuickProbe(page, {
          colorSchemes: opts.colorSchemes ?? ["light", "dark"],
          strictA11y: opts.strictA11y,
        })),
      );
    }
    if (isDialog && opts.checkFocusIndicator && !opts.isMobile) {
      subFindings.push(
        ...(await runDialogFocusIndicatorCheck(page, {
          colorSchemes: opts.colorSchemes ?? ["light", "dark"],
        })),
      );
    }
    if ((opts.checkClippedFocus || opts.checkNestedFocusRing || opts.checkFocusIndicator) && !opts.isMobile) {
      subFindings.push(
        ...(await runClippingMotionProbe(page, {
          viewportName: opts.viewportName,
          checkClippedFocus: Boolean(opts.checkClippedFocus),
          checkNestedFocusRing: Boolean(opts.checkNestedFocusRing),
          checkMissingCompositeFocus: Boolean(opts.checkFocusIndicator),
          checkLayoutAnimation: false,
        })),
      );
    }
    if (opts.checkNumericJitter && !isDialog && !opts.isMobile) {
      subFindings.push(
        ...(await runLayoutShiftProbe(page, {
          url: "",
          viewportName: opts.viewportName,
          checkUnsizedMedia: false,
          checkNumericJitter: true,
          checkInteractionShift: false,
          checkColdLoadShift: false,
        })),
      );
    }
    if (opts.checkDeadControl && !opts.isMobile) {
      subFindings.push(
        ...(await runDeadControlProbe(page, {
          viewportName: opts.viewportName,
          checkShortcuts: !isDialog,
          checkSearchTriggers: false,
          checkCopyButtons: true,
          checkDropdownButtons: !isDialog,
        })),
      );
    }

    for (const f of subFindings) {
      f.trigger = `${labelPrefix} · ${f.trigger}`;
      f.conditions.push(condTag);
      if (meta?.viewLabel || meta?.dialogLabel) {
        f.evidence = {
          ...(f.evidence ?? {}),
          ...(meta.viewLabel ? { crawlView: meta.viewLabel } : {}),
          ...(meta.dialogLabel ? { crawlDialog: meta.dialogLabel } : {}),
          ...(meta.dialogTriggerSelector ? { crawlDialogTrigger: meta.dialogTriggerSelector } : {}),
        };
      }
      findings.push(f);
    }
  };

  const crawlDialogsInCurrentView = async (
    maxForView: number,
    viewKey = "initial",
    viewLabel?: string,
  ): Promise<void> => {
    if (totalDialogsOpened >= 10) return;
    const dialogTriggers = await page.evaluate<Array<{ selector: string; label: string; isRow?: boolean; inAside?: boolean }>>(`(() => {
      const B = window.__creak;
      const btns = Array.from(document.querySelectorAll('button'));
      const declaredOut = [];
      const primaryOut = [];
      const asideOut = [];
      for (const el of btns) {
        if (!B.isVisible(el) || el.disabled) continue;
        // Safety: NEVER click form submit buttons, buttons inside a <form>, or external buttons associated with a form that default to submit!
        const btnType = (el.getAttribute("type") || "").toLowerCase();
        if (btnType === "submit" || el.closest("form") || (Boolean(el.form) && btnType !== "button")) continue;
        const rawText = (el.innerText || "").replace(/\\s+/g, " ").trim();
        const label = rawText || (el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\\s+/g, " ").trim();
        if (!label || label.length > 36) continue;
        if (/delete|remove|sign out|logout|reset|cancel|close|save|submit/i.test(label)) continue;
        const isDeclaredDialog = el.getAttribute("aria-haspopup") === "dialog";
        const isTrigger =
          isDeclaredDialog ||
          /^(?:\\+\\s*)?(?:New |Create |Add |Invite |Change |Test |Upgrade |Inspect|Trigger |Explain|Scale|Edit |View breakdown|View details)/i.test(label);
        if (!isTrigger) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 16 || r.height < 11 || r.right < 0 || r.left > window.innerWidth) continue;
        const inAside = Boolean(el.closest("aside, nav"));
        const item = { selector: B.getSelector(el), label: label.slice(0, 28), inAside };
        if (isDeclaredDialog) declaredOut.push(item);
        else if (inAside) asideOut.push(item);
        else primaryOut.push(item);
      }
      // Dedupe AFTER priority bucketing so explicit aria-haspopup="dialog" always beats heuristic buttons sharing the same label!
      const seenLabels = new Set();
      const out = [];
      for (const item of declaredOut.concat(primaryOut, asideOut)) {
        if (seenLabels.has(item.label)) continue;
        seenLabels.add(item.label);
        out.push(item);
        if (out.length >= 8) break;
      }

      // Also discover clickable master-detail table rows: first visible row (top item users open) AND worst-case longest token/text row!
      let firstRow = null;
      let firstTr = null;
      let bestRow = null;
      let bestTr = null;
      let bestScore = -1;
      const pickSafeTd = (tr) => {
        const tds = Array.from(tr.querySelectorAll("td"));
        return tds.find(td => B.isVisible(td) && !td.querySelector("input, button, select, a") && (td.innerText || "").trim().length > 0) || tds.find(td => B.isVisible(td));
      };
      for (const tr of Array.from(document.querySelectorAll("tbody tr"))) {
        if (!B.isVisible(tr)) continue;
        const cs = getComputedStyle(tr);
        const fKey = Object.keys(tr).find(k => k.startsWith("__reactProps$") || k.startsWith("__reactFiber$"));
        const hasReactClick = Boolean(
          fKey && (
            (fKey.startsWith("__reactProps$") && typeof tr[fKey]?.onClick === "function") ||
            (fKey.startsWith("__reactFiber$") && typeof tr[fKey]?.memoizedProps?.onClick === "function")
          ),
        );
        const isClickable =
          cs.cursor === "pointer" ||
          tr.getAttribute("role") === "button" ||
          typeof tr.onclick === "function" ||
          tr.hasAttribute("onclick") ||
          hasReactClick;
        if (!isClickable) continue;
        const txt = (tr.innerText || "").replace(/\\s+/g, " ").trim();
        if (txt.length < 4) continue;
        const safeTd = pickSafeTd(tr);
        if (!safeTd) continue;
        if (!firstRow) {
          firstTr = tr;
          firstRow = { selector: B.getSelector(safeTd), label: "row detail (first)", isRow: true };
        }
        const maxToken = txt.split(/\\s+/).reduce((m, tok) => Math.max(m, tok.length), 0);
        const score = maxToken * 3 + txt.length;
        if (score > bestScore) {
          bestScore = score;
          bestTr = tr;
          bestRow = { selector: B.getSelector(safeTd), label: "row detail (longest)", isRow: true };
        }
      }
      if (bestRow) {
        out.push(bestRow);
      }
      if (firstRow && firstTr !== bestTr) {
        out.push(firstRow);
      }
      return out;
    })()`);

    const readActiveNavLabel = async (): Promise<string | null> =>
      page
        .evaluate<string | null>(`(() => {
          const active = document.querySelector(
            'nav button[aria-current="page"], nav button.active, nav [role="tab"][aria-selected="true"], aside button[aria-current="page"], aside button.active, [role="tab"][aria-selected="true"], [role="tab"][data-state="active"]'
          );
          if (!active || !window.__creak.isVisible(active)) return null;
          const txt = (active.innerText || "").replace(/\\s+/g, " ").trim();
          const aria = (active.getAttribute("aria-label") || active.getAttribute("title") || "").replace(/\\s+/g, " ").trim();
          return txt || aria || null;
        })()`)
        .catch(() => null);

    let openedHere = 0;
    for (const trig of dialogTriggers) {
      if (openedHere >= maxForView || totalDialogsOpened >= 10) break;
      const triedKey = `${viewKey}:${trig.label}`;
      if (triedDialogLabels.has(triedKey)) continue;

      let prevActiveNav: string | null = null;
      let hasDialog = false;
      try {
        const coords = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(trig.selector)});
          if (!el || !window.__creak.isVisible(el)) return null;
          let r = el.getBoundingClientRect();
          if (r.top < 0 || r.bottom > window.innerHeight) {
            el.scrollIntoView({ block: "center", inline: "nearest" });
            r = el.getBoundingClientRect();
          }
          if (r.width < 16 || r.height < 11 || r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth) return null;
          return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
        })()`);
        if (!coords) continue;

        triedDialogLabels.add(triedKey);
        prevActiveNav = await readActiveNavLabel();

        await page.dispatchMouseClick(coords.cx, coords.cy);
        await page.waitFrames(2);
        // Settle modal entry CSS animations (e.g. 180ms opacity fade-in) before measuring contrast & geometry
        await page.evaluate(`(() => {
          for (const anim of document.getAnimations()) {
            try { anim.finish(); } catch {}
          }
          void document.documentElement.offsetHeight;
        })()`).catch(() => {});
        await page.waitFrames(1);

        hasDialog = await page.evaluate<boolean>(`(() => {
          const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], aside[class*="inspector"], [class*="drawer-backdrop"] > *, [class*="modal-backdrop"] > *, form.modal, div.modal'));
          return dialogs.some(d => window.__creak.isVisible(d));
        })()`);

        if (hasDialog) {
          openedHere++;
          totalDialogsOpened++;
          await probeRevealedSurface(`dialog "${trig.label}"`, "dialog", true, {
            viewLabel,
            dialogLabel: trig.label,
            dialogTriggerSelector: trig.selector,
          });
        }
      } catch {
        // Ignore interaction errors
      } finally {
        if (hasDialog) {
          await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" }).catch(() => {});
          await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" }).catch(() => {});
          await page.waitFrames(1).catch(() => {});
          // Fallback close for modals/drawers that do not bind an Escape key listener
          const closeCoords = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
            const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], aside[class*="inspector"], [class*="drawer-backdrop"] > *, [class*="modal-backdrop"] > *, form.modal, div.modal')).filter(d => window.__creak.isVisible(d));
            if (dialogs.length === 0) return null;
            const getStackRank = (el) => {
              const isTopLayer = (() => { try { return el.matches("dialog:modal"); } catch { return false; } })();
              let z = 0;
              let cur = el;
              while (cur && cur !== document.documentElement) {
                const parsed = parseInt(getComputedStyle(cur).zIndex, 10);
                if (Number.isFinite(parsed)) { z = parsed; break; }
                cur = cur.parentElement;
              }
              return (isTopLayer ? 1000000000000 : 0) + z;
            };
            let d = dialogs[0];
            let bestRank = -Infinity;
            for (const cand of dialogs) {
              const rank = getStackRank(cand);
              if (rank >= bestRank) { bestRank = rank; d = cand; }
            }
            const btns = Array.from(d.querySelectorAll('button')).filter(b => {
              const t = (b.getAttribute("type") || "").toLowerCase();
              return t !== "submit" && !(Boolean(b.form) && t !== "button");
            });
            const closeBtn =
              btns.find(b => /close|cancel|dismiss/i.test((b.getAttribute("aria-label") || "") + " " + (b.innerText || ""))) ||
              btns.find(b => (b.innerText || "").trim() === "" && b.querySelector("svg"));
            if (!closeBtn || !window.__creak.isVisible(closeBtn)) return null;
            const r = closeBtn.getBoundingClientRect();
            return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
          })()`).catch(() => null);
          if (closeCoords) {
            await page.dispatchMouseClick(closeCoords.cx, closeCoords.cy).catch(() => {});
            await page.waitFrames(1).catch(() => {});
          }
        } else if (prevActiveNav) {
          // If clicking a non-dialog trigger navigated away (e.g. "Upgrade plan" -> Settings), restore the current view!
          const curActiveNav = await readActiveNavLabel();
          if (curActiveNav !== prevActiveNav) {
            const restoreCoords = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
              const target = ${JSON.stringify(prevActiveNav)};
              const cands = Array.from(document.querySelectorAll('nav button, aside button, [role="tab"]'));
              for (const el of cands) {
                if (!window.__creak.isVisible(el)) continue;
                const txt = (el.innerText || "").replace(/\\s+/g, " ").trim();
                const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\\s+/g, " ").trim();
                if ((txt || aria) === target) {
                  const r = el.getBoundingClientRect();
                  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
                }
              }
              return null;
            })()`).catch(() => null);
            if (restoreCoords) {
              await page.dispatchMouseClick(restoreCoords.cx, restoreCoords.cy).catch(() => {});
              await page.waitFrames(2).catch(() => {});
            }
          }
        }
        await page.evaluate(`window.scrollTo(0, 0)`).catch(() => {});
      }
    }
  };

  // Scroll back to top so non-sticky top header navigation tabs & primary triggers are inside the viewport!
  await page.evaluate(`window.scrollTo(0, 0)`);
  await page.waitFrames(1);

  // 1. Check dialogs & master-detail drawers on the initial landing view first
  if (opts.checkDialogs !== false) {
    await crawlDialogsInCurrentView(3, "initial");
  }

  // 2. Discover real view switchers (tabs / sidebar nav links).
  //    On mobile, if nav links are inside a closed drawer, open the drawer menu toggle first!
  const discoverNavTargets = async () =>
    page.evaluate<Array<{ selector: string; label: string; cx: number; cy: number }>>(`(() => {
      const B = window.__creak;
      const candidates = Array.from(document.querySelectorAll('[role="tab"], nav button, aside button, nav a[href], aside a[href]'));
      const out = [];
      const seenLabels = new Set();

      const hasActiveSibling = (el) => {
        const parent = el.parentElement;
        if (!parent) return false;
        const sibs = Array.from(parent.querySelectorAll(':scope > button, :scope > a[href], :scope > [role="tab"]'));
        return sibs.some(
          s =>
            s.getAttribute("aria-current") === "page" ||
            s.getAttribute("aria-selected") === "true" ||
            s.getAttribute("data-state") === "active" ||
            s.classList.contains("active"),
        );
      };

      for (const el of candidates) {
        if (!B.isVisible(el) || el.disabled) continue;
        if (el.tagName === "A") {
          const target = (el.getAttribute("target") || "").toLowerCase();
          if (target === "_blank" || el.hasAttribute("download")) continue;
          const rawHref = (el.getAttribute("href") || "").trim();
          if (!rawHref) continue;
          if (!rawHref.startsWith("#")) {
            try {
              const u = new URL(el.href, window.location.href);
              if (u.origin !== window.location.origin) continue;
            } catch {
              continue;
            }
          }
        }
        const navBtnType = (el.getAttribute("type") || "").toLowerCase();
        if (navBtnType === "submit" || el.closest("form") || (Boolean(el.form) && navBtnType !== "button")) continue;
        // Require real view switchers: inside <nav> OR belonging to a group where one sibling is marked active/current/selected
        if (!el.closest("nav") && !hasActiveSibling(el)) continue;
        const isCurrent =
          el.getAttribute("aria-current") === "page" ||
          el.getAttribute("aria-selected") === "true" ||
          el.getAttribute("data-state") === "active" ||
          el.classList.contains("active");
        if (isCurrent) continue;
        const label =
          (el.innerText || "").replace(/\\s+/g, " ").trim() ||
          (el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\\s+/g, " ").trim();
        if (!label || label.length > 32 || seenLabels.has(label)) continue;
        if (/dark|light|theme|sign out|logout|delete|reset|menu|close|search/i.test(label)) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 16 || r.height < 16 || r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) continue;
        seenLabels.add(label);
        out.push({ selector: B.getSelector(el), label, cx: r.left + r.width / 2, cy: r.top + r.height / 2 });
        if (out.length >= 6) break;
      }
      return out;
    })()`);

  let navTargets = await discoverNavTargets();
  let mobileMenuToggle: { cx: number; cy: number } | null = null;

  if (navTargets.length === 0) {
    mobileMenuToggle = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
      const B = window.__creak;
      const hasHiddenNav = Boolean(document.querySelector("nav, aside"));
      if (!hasHiddenNav) return null;
      const btns = Array.from(document.querySelectorAll('header button, button[aria-expanded="false"], button[aria-label]'));
      for (const el of btns) {
        if (!B.isVisible(el) || el.disabled) continue;
        const cls = typeof el.className === "string" ? el.className : (el.getAttribute("class") || "");
        const aria = (el.getAttribute("aria-label") || "") + " " + (el.innerText || "") + " " + cls;
        const looksLikeMenu =
          el.getAttribute("aria-expanded") === "false" ||
          /menu|navigation|sidebar|drawer|hamburger/i.test(aria);
        if (!looksLikeMenu) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= 16 && r.height >= 16 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth) {
          return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
        }
      }
      return null;
    })()`);

    const settleDrawerAnims = async () => {
      await page.waitFrames(2);
      await page.evaluate(`(() => {
        for (const anim of document.getAnimations()) {
          try { anim.finish(); } catch {}
        }
        void document.documentElement.offsetHeight;
      })()`).catch(() => {});
      await page.waitFrames(1);
    };

    if (mobileMenuToggle) {
      await page.dispatchMouseClick(mobileMenuToggle.cx, mobileMenuToggle.cy);
      await settleDrawerAnims();
      navTargets = await discoverNavTargets();
    }
  }

  for (let i = 0; i < navTargets.length; i++) {
    const tab = navTargets[i]!;
    try {
      // On mobile drawer navigation, re-open drawer before clicking subsequent tabs
      if (mobileMenuToggle && i > 0) {
        await page.evaluate(`window.scrollTo(0, 0)`);
        await page.dispatchMouseClick(mobileMenuToggle.cx, mobileMenuToggle.cy);
        await page.waitFrames(2);
        await page.evaluate(`(() => {
          for (const anim of document.getAnimations()) {
            try { anim.finish(); } catch {}
          }
          void document.documentElement.offsetHeight;
        })()`).catch(() => {});
        await page.waitFrames(1);
      }

      const beforeHref = await page.evaluate<string>(`window.location.href`).catch(() => "");
      await page.dispatchMouseClick(tab.cx, tab.cy);
      await page.waitFrames(2);
      // If clicking a traditional <a href="/secondary"> triggered a full document navigation,
      // wait for the new document to finish loading and re-inject window.__creak helpers!
      let needsHelperReinject = false;
      for (let w = 0; w < 12; w++) {
        const ready = await page
          .evaluate<{ complete: boolean; hasCreak: boolean; hasBody: boolean }>(
            `({ complete: document.readyState === "complete", hasCreak: Boolean(window.__creak), hasBody: Boolean(document.body && document.body.children.length > 0) })`,
          )
          .catch(() => null);
        if (ready && ready.complete && ready.hasBody) {
          needsHelperReinject = !ready.hasCreak;
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      if (needsHelperReinject) {
        await injectCreakHelpers(page);
      }
      const afterHref = await page.evaluate<string>(`window.location.href`).catch(() => beforeHref);
      await page.evaluate(`(() => {
        for (const anim of document.getAnimations()) {
          try { anim.finish(); } catch {}
        }
        void document.documentElement.offsetHeight;
      })()`).catch(() => {});

      await probeRevealedSurface(
        `view "${tab.label}"`,
        `view:${tab.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        false,
        { viewLabel: tab.label },
      );

      // Check up to 1 safe dialog in each crawled view (desktop and mobile; capped globally at 10)
      if (opts.checkDialogs !== false) {
        await crawlDialogsInCurrentView(
          1,
          `view:${tab.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
          tab.label,
        );
      }

      // If full-document navigation occurred and more nav targets remain, restore the starting document
      if (needsHelperReinject && beforeHref && afterHref !== beforeHref && i + 1 < navTargets.length) {
        await page.navigate(beforeHref);
        await injectCreakHelpers(page);
        await page.waitFrames(2);
      }
    } catch {
      // Ignore individual tab navigation issues
    }
  }

  return findings;
}
