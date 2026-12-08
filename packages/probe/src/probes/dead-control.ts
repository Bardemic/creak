import type { ElementRef, Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";
import { sourceOrSelectorKey } from "../source-map.ts";

export interface DeadControlProbeOptions {
  viewportName: string;
  checkShortcuts?: boolean;
  checkSearchTriggers?: boolean;
  checkCopyButtons?: boolean;
  checkDropdownButtons?: boolean;
}

function simpleHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Probes broken interactive promises with zero false positives on static showcase buttons:
 *  1. Copy buttons ("Copy JSON", "Copy key") that fail to call clipboard.writeText / execCommand('copy')
 *  2. Dropdown-chevron buttons (aria-haspopup or downward chevron <svg>) that produce zero DOM effect on click
 *  3. Search-trigger <button> controls ("Search anything... ⌘K") that neither reveal a search input/popover/modal nor focus an <input>
 *  4. Advertised <kbd> shortcuts (⌘K, Ctrl+K, /) that do nothing when pressed (run LAST with view restoration so shortcuts never teleport mid-probe)
 */
export async function runDeadControlProbe(
  page: PageSession,
  opts: DeadControlProbeOptions,
): Promise<Finding[]> {
  const checkShortcuts = opts.checkShortcuts ?? true;
  const checkSearchTriggers = opts.checkSearchTriggers ?? true;
  const checkCopyButtons = opts.checkCopyButtons ?? true;
  const checkDropdownButtons = opts.checkDropdownButtons ?? true;

  if (!checkShortcuts && !checkSearchTriggers && !checkCopyButtons && !checkDropdownButtons) {
    return [];
  }

  const findings: Finding[] = [];
  const seen = new Set<string>();

  const installEffectSpy = async () => {
    await page.evaluate(`(() => {
      window.__creakEffectCount = 0;
      window.__creakClipboardCount = 0;
      if (window.__creakEffectObserver) {
        try { window.__creakEffectObserver.disconnect(); } catch {}
      }
      const obs = new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === "childList" && (r.addedNodes.length > 0 || r.removedNodes.length > 0)) {
            window.__creakEffectCount++;
          } else if (r.type === "characterData") {
            window.__creakEffectCount++;
          } else if (
            r.type === "attributes" &&
            r.attributeName !== "data-creak-uid" &&
            (!r.attributeName || !r.attributeName.startsWith("data-") || r.attributeName === "data-state" || r.attributeName === "data-open")
          ) {
            window.__creakEffectCount++;
          }
        }
      });
      obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      window.__creakEffectObserver = obs;

      // Ensure sandboxed clipboard stubs are always active (even if a page replaced navigator.clipboard after preload)
      try {
        const sandboxWriteText =
          window.__creakSandboxWriteText ||
          (window.__creakSandboxWriteText = async () => {
            window.__creakClipboardCount = (window.__creakClipboardCount || 0) + 1;
          });
        const sandboxWrite =
          window.__creakSandboxWrite ||
          (window.__creakSandboxWrite = async () => {
            window.__creakClipboardCount = (window.__creakClipboardCount || 0) + 1;
          });
        if (navigator.clipboard) {
          if (navigator.clipboard.writeText !== sandboxWriteText) {
            try {
              navigator.clipboard.writeText = sandboxWriteText;
            } catch {
              Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: sandboxWriteText });
            }
          }
          if (navigator.clipboard.write !== sandboxWrite) {
            try {
              navigator.clipboard.write = sandboxWrite;
            } catch {
              Object.defineProperty(navigator.clipboard, "write", { configurable: true, value: sandboxWrite });
            }
          }
        } else {
          Object.defineProperty(navigator, "clipboard", {
            configurable: true,
            value: {
              writeText: sandboxWriteText,
              write: sandboxWrite,
            },
          });
        }
      } catch {}
      try {
        if (!window.__creakSandboxExec || document.execCommand !== window.__creakSandboxExec) {
          const origExec = document.execCommand.bind(document);
          const sandboxExec = function(cmd, ...rest) {
            if (String(cmd).toLowerCase() === "copy") {
              window.__creakClipboardCount = (window.__creakClipboardCount || 0) + 1;
              return true;
            }
            return origExec(cmd, ...rest);
          };
          window.__creakSandboxExec = sandboxExec;
          document.execCommand = sandboxExec;
        }
      } catch {}
    })()`);
  };

  const cleanupEffectSpy = async () => {
    await page
      .evaluate(`(() => {
        if (window.__creakEffectObserver) {
          try { window.__creakEffectObserver.disconnect(); } catch {}
          window.__creakEffectObserver = null;
        }
      })()`)
      .catch(() => {});
  };

  const dismissOpenedOverlay = async () => {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" }).catch(() => {});
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" }).catch(() => {});
    await page
      .evaluate(`(() => {
        for (const pop of Array.from(document.querySelectorAll('[popover]'))) {
          try { if (pop.matches(':popover-open')) pop.hidePopover(); } catch {}
        }
      })()`)
      .catch(() => {});
    await page.waitFrames(1).catch(() => {});
    // Fallback close for search/menu overlays that do not bind an Escape key listener
    const closeCoords = await page
      .evaluate<{ cx: number; cy: number } | null>(`(() => {
        const B = window.__creak;
        const dialogs = Array.from(
          document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], form.modal, div.modal')
        ).filter(d => B.isVisible(d));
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
        if (!closeBtn || !B.isVisible(closeBtn)) return null;
        const r = closeBtn.getBoundingClientRect();
        return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      })()`)
      .catch(() => null);
    if (closeCoords) {
      await page.dispatchMouseClick(closeCoords.cx, closeCoords.cy).catch(() => {});
      await page.waitFrames(1).catch(() => {});
    }
  };

  const captureActiveNav = async (): Promise<string | null> =>
    page
      .evaluate<string | null>(`(() => {
        const activeNav = document.querySelector('nav button.active, nav button[aria-current="page"], [role="tab"][aria-selected="true"]');
        return activeNav ? window.__creak.getSelector(activeNav) : null;
      })()`)
      .catch(() => null);

  const restoreActiveNav = async (priorNav: string | null) => {
    if (!priorNav) return;
    await page
      .evaluate(`(() => {
        const cur = document.querySelector('nav button.active, nav button[aria-current="page"], [role="tab"][aria-selected="true"]');
        const target = document.querySelector(${JSON.stringify(priorNav)});
        if (target && target !== cur) target.click();
      })()`)
      .catch(() => {});
    await page.waitFrames(2).catch(() => {});
  };

  // ------------------------------------------------------------------
  // 1. Dead or fake Copy buttons ("Copy JSON", "Copy key", "Copy")
  //    Must actually invoke navigator.clipboard.writeText() or document.execCommand('copy')!
  // ------------------------------------------------------------------
  if (checkCopyButtons) {
    const copyBtns = await page.evaluate<Array<{ selector: string; label: string; ref: ElementRef }>>(`(() => {
      const B = window.__creak;
      const openDialogs = Array.from(
        document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], aside[class*="inspector"], [class*="drawer-backdrop"] > *, [class*="modal-backdrop"] > *, form.modal, div.modal')
      ).filter(d => B.isVisible(d));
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
      let scopeRoot = document;
      if (openDialogs.length > 0) {
        let best = openDialogs[0];
        let bestRank = -Infinity;
        for (const d of openDialogs) {
          const rank = getStackRank(d);
          if (rank >= bestRank) { bestRank = rank; best = d; }
        }
        scopeRoot = best;
      }
      const out = [];
      const seenSel = new Set();
      for (const el of Array.from(scopeRoot.querySelectorAll("button"))) {
        if (!B.isVisible(el) || el.disabled) continue;
        const btnType = (el.getAttribute("type") || "").toLowerCase();
        if (btnType === "submit" || (Boolean(el.form) && btnType !== "button")) continue;
        const textLabel = (el.innerText || "").replace(/\\s+/g, " ").trim();
        const ariaLabel = (el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\\s+/g, " ").trim();
        const label = /^copy(\\s|$)/i.test(textLabel) ? textLabel : ariaLabel || textLabel;
        if (!/^copy(\\s|$)/i.test(label) || label.length > 28) continue;
        const sel = B.getSelector(el);
        if (seenSel.has(sel)) continue;
        seenSel.add(sel);
        out.push({ selector: sel, label, ref: B.getElementRef(el) });
        if (out.length >= 6) break;
      }
      return out;
    })()`);

    for (const btn of copyBtns) {
      try {
        await installEffectSpy();
        const coords = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(btn.selector)});
          if (!el || !window.__creak.isVisible(el)) return null;
          let r = el.getBoundingClientRect();
          if (r.top < 0 || r.bottom > window.innerHeight) {
            el.scrollIntoView({ block: "center", inline: "nearest" });
            r = el.getBoundingClientRect();
          }
          if (r.width < 10 || r.height < 10 || r.bottom <= 0 || r.top >= window.innerHeight) return null;
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const hit = document.elementFromPoint(cx, cy);
          if (hit && hit !== el && !el.contains(hit)) return null;
          return { cx, cy };
        })()`);
        if (!coords) continue;

        await page.dispatchMouseClick(coords.cx, coords.cy);
        await page.waitFrames(2);
        await new Promise((r) => setTimeout(r, 80));

        const res = await page.evaluate<{ effects: number; clipboard: number }>(`({
          effects: window.__creakEffectCount || 0,
          clipboard: window.__creakClipboardCount || 0,
        })`);

        if (res.clipboard === 0) {
          const key = `dead-copy:${sourceOrSelectorKey(btn.ref.source, btn.selector)}:${btn.label}`;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = simpleHash(key);
            findings.push({
              id: `dead-control:${btn.selector.replace(/\s+/g, "").slice(0, 22)}@copy:${hash}`,
              rule: "dead-control",
              severity: "error",
              confidence: "measured",
              conditions: [opts.viewportName, "click"],
              trigger: `click "${btn.label}" @ ${opts.viewportName}`,
              where: btn.ref,
              instances: 1,
              symptom:
                res.effects > 0
                  ? `Button "${btn.label}" displayed feedback without writing to the clipboard (0 calls to navigator.clipboard.writeText or document.execCommand('copy')).`
                  : `Button "${btn.label}" does nothing when clicked (no clipboard write and no visual confirmation).`,
              cause:
                res.effects > 0
                  ? "Copy handler only updates UI state/toast without copying the text to the user's clipboard."
                  : "Button lacks an onClick handler or fails silently without copying or updating UI feedback.",
              evidence: { label: btn.label, domMutations: res.effects, clipboardCalls: 0 },
              fix: {
                verified: false,
                hint: `Wire onClick on "${btn.label}" to actually copy the value via navigator.clipboard.writeText(...) (with an execCommand('copy') fallback) and show brief visual feedback (e.g. "Copied").`,
              },
            });
          }
        }
      } finally {
        await cleanupEffectSpy();
      }
    }
  }

  // ------------------------------------------------------------------
  // 2. Dead dropdown-chevron buttons (aria-haspopup or explicit downward chevron <svg>)
  // ------------------------------------------------------------------
  if (checkDropdownButtons) {
    const dropdownBtns = await page.evaluate<Array<{ selector: string; label: string; ref: ElementRef }>>(`(() => {
      const B = window.__creak;
      const openDialogs = Array.from(
        document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], aside[class*="inspector"], [class*="drawer-backdrop"] > *, [class*="modal-backdrop"] > *, form.modal, div.modal')
      ).filter(d => B.isVisible(d));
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
      let scopeRoot = document;
      if (openDialogs.length > 0) {
        let best = openDialogs[0];
        let bestRank = -Infinity;
        for (const d of openDialogs) {
          const rank = getStackRank(d);
          if (rank >= bestRank) { bestRank = rank; best = d; }
        }
        scopeRoot = best;
      }
      const out = [];
      const seenSel = new Set();
      for (const el of Array.from(scopeRoot.querySelectorAll("button"))) {
        if (!B.isVisible(el) || el.disabled) continue;
        if (el.closest("details")) continue;
        const ddBtnType = (el.getAttribute("type") || "").toLowerCase();
        if (ddBtnType === "submit" || (Boolean(el.form) && ddBtnType !== "button")) continue;
        if (el.querySelector("select, input")) continue;
        if (el.getAttribute("aria-expanded") === "true") continue;

        const hasPopupAttr = (el.getAttribute("aria-haspopup") || "").trim().toLowerCase();
        const hasPopup = Boolean(hasPopupAttr && hasPopupAttr !== "false");
        const hasDownChevron = Array.from(el.querySelectorAll("svg")).some(svg => {
          const cls = typeof svg.className === "string" ? svg.className : (svg.getAttribute("class") || "");
          if (/chevron-down|chevrons-up-down|caret-down/i.test(cls)) return true;
          const html = svg.innerHTML || "";
          return /m6\\s*9\\s*6\\s*6\\s*6-6|6\\s+9\\s+12\\s+15\\s+18\\s+9|M19\\s*9l-7\\s*7-7-7|M6\\s*9l6\\s*6\\s*6-6/i.test(html);
        });
        if (!hasPopup && !hasDownChevron) continue;

        const label = (el.innerText || el.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim();
        if (!label || label.length > 48) continue;
        if (/delete|remove|sign out|logout|reset/i.test(label)) continue;

        const sel = B.getSelector(el);
        if (seenSel.has(sel)) continue;
        seenSel.add(sel);
        out.push({ selector: sel, label, ref: B.getElementRef(el) });
        if (out.length >= 6) break;
      }
      return out;
    })()`);

    for (const btn of dropdownBtns) {
      try {
        await installEffectSpy();
        const coords = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(btn.selector)});
          if (!el || !window.__creak.isVisible(el)) return null;
          let r = el.getBoundingClientRect();
          if (r.top < 0 || r.bottom > window.innerHeight) {
            el.scrollIntoView({ block: "center", inline: "nearest" });
            r = el.getBoundingClientRect();
          }
          if (r.width < 12 || r.height < 12 || r.bottom <= 0 || r.top >= window.innerHeight) return null;
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const hit = document.elementFromPoint(cx, cy);
          if (hit && hit !== el && !el.contains(hit)) return null;
          return { cx, cy };
        })()`);
        if (!coords) continue;

        const visibleBefore = await page.evaluate<number>(`(() => {
          const B = window.__creak;
          let count = 0;
          for (const node of Array.from(document.querySelectorAll("body *"))) {
            if (B.isVisible(node)) count++;
          }
          return count;
        })()`);

        await page.dispatchMouseClick(coords.cx, coords.cy);
        await page.waitFrames(2);
        await new Promise((r) => setTimeout(r, 80));

        const res = await page.evaluate<{ effects: number; openPopover: boolean; visibleChanged: boolean }>(`(() => {
          const B = window.__creak;
          let count = 0;
          for (const node of Array.from(document.querySelectorAll("body *"))) {
            if (B.isVisible(node)) count++;
          }
          return {
            effects: window.__creakEffectCount || 0,
            openPopover: Array.from(document.querySelectorAll('[popover]')).some(p => { try { return p.matches(':popover-open'); } catch { return false; } }),
            visibleChanged: count !== ${visibleBefore},
          };
        })()`);
        if (res.effects === 0 && !res.openPopover && !res.visibleChanged) {
          const key = `dead-dropdown:${sourceOrSelectorKey(btn.ref.source, btn.selector)}:${btn.label}`;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = simpleHash(key);
            findings.push({
              id: `dead-control:${btn.selector.replace(/\s+/g, "").slice(0, 22)}@dropdown:${hash}`,
              rule: "dead-control",
              severity: "error",
              confidence: "measured",
              conditions: [opts.viewportName, "click"],
              trigger: `click "${btn.label}" @ ${opts.viewportName}`,
              where: btn.ref,
              instances: 1,
              symptom: `Dropdown button "${btn.label}" displays a chevron indicator but does nothing when clicked (0 DOM/state changes).`,
              cause: "Button renders a dropdown affordance (chevron/aria-haspopup) with no click handler or menu.",
              evidence: { label: btn.label, domMutations: 0 },
              fix: {
                verified: false,
                hint: `Wire "${btn.label}" to open a working dropdown menu/popover (with aria-expanded and Escape-to-close), or replace it with a real <select> control, or remove the misleading chevron if it is static info.`,
              },
            });
          }
        } else {
          await dismissOpenedOverlay();
        }
      } finally {
        await cleanupEffectSpy();
      }
    }
  }

  // ------------------------------------------------------------------
  // 3. Broken search-trigger button ("Search anything... ⌘K")
  //    Clicking a search-box-styled <button> MUST open a modal/popover/search-input OR focus an <input>!
  // ------------------------------------------------------------------
  if (checkSearchTriggers) {
    const priorNav = await captureActiveNav();
    const searchBtns = await page.evaluate<Array<{ selector: string; label: string; ref: ElementRef }>>(`(() => {
      const B = window.__creak;
      const openDialogs = Array.from(
        document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], aside[class*="inspector"], [class*="drawer-backdrop"] > *, [class*="modal-backdrop"] > *, form.modal, div.modal')
      ).filter(d => B.isVisible(d));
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
      let scopeRoot = document;
      if (openDialogs.length > 0) {
        let best = openDialogs[0];
        let bestRank = -Infinity;
        for (const d of openDialogs) {
          const rank = getStackRank(d);
          if (rank >= bestRank) { bestRank = rank; best = d; }
        }
        scopeRoot = best;
      }
      const out = [];
      const seenSel = new Set();
      for (const el of Array.from(scopeRoot.querySelectorAll("button"))) {
        if (!B.isVisible(el) || el.disabled || el.closest("form")) continue;
        const btnType = (el.getAttribute("type") || "").toLowerCase();
        if (btnType === "submit" || (Boolean(el.form) && btnType !== "button")) continue;
        const label = (el.innerText || "").replace(/\\s+/g, " ").trim();
        const r = el.getBoundingClientRect();
        const looksLikeSearchBox =
          /search/i.test(label) &&
          r.width >= 110 &&
          (Boolean(el.querySelector("kbd")) || Boolean(el.querySelector("svg")));
        if (!looksLikeSearchBox) continue;
        const sel = B.getSelector(el);
        if (seenSel.has(sel)) continue;
        seenSel.add(sel);
        out.push({ selector: sel, label, ref: B.getElementRef(el) });
        if (out.length >= 4) break;
      }
      return out;
    })()`);

    for (const btn of searchBtns) {
      try {
        const beforeState = await page.evaluate<{ dialogs: number; popovers: number; inputs: number }>(`(() => {
          const B = window.__creak;
          const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], [role="listbox"]')).filter(d => B.isVisible(d)).length;
          const popovers = Array.from(document.querySelectorAll('[popover]')).filter(p => { try { return p.matches(':popover-open') && B.isVisible(p); } catch { return false; } }).length;
          const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea')).filter(i => B.isVisible(i)).length;
          return { dialogs, popovers, inputs };
        })()`);

        const coords = await page.evaluate<{ cx: number; cy: number } | null>(`(() => {
          const el = document.querySelector(${JSON.stringify(btn.selector)});
          if (!el || !window.__creak.isVisible(el)) return null;
          const r = el.getBoundingClientRect();
          if (r.width < 20 || r.height < 14 || r.bottom <= 0 || r.top >= window.innerHeight) return null;
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const hit = document.elementFromPoint(cx, cy);
          if (hit && hit !== el && !el.contains(hit)) return null;
          return { cx, cy };
        })()`);
        if (!coords) continue;

        await page.dispatchMouseClick(coords.cx, coords.cy);
        await page.waitFrames(2);
        await new Promise((r) => setTimeout(r, 100));

        const after = await page.evaluate<{
          focusedInput: boolean;
          dialogDelta: number;
          popoverDelta: number;
          revealedInput: boolean;
          activeTag: string;
        }>(`(() => {
          const B = window.__creak;
          const ae = document.activeElement;
          const tag = ae ? ae.tagName.toLowerCase() : "none";
          const focusedInput = tag === "input" || tag === "textarea" || Boolean(ae && ae.isContentEditable);
          const dialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], [role="listbox"]')).filter(d => B.isVisible(d)).length;
          const popovers = Array.from(document.querySelectorAll('[popover]')).filter(p => { try { return p.matches(':popover-open') && B.isVisible(p); } catch { return false; } }).length;
          const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea')).filter(i => B.isVisible(i)).length;
          return {
            focusedInput,
            dialogDelta: dialogs - ${beforeState.dialogs},
            popoverDelta: popovers - ${beforeState.popovers},
            revealedInput: inputs > ${beforeState.inputs},
            activeTag: tag,
          };
        })()`);

        if (!after.focusedInput && after.dialogDelta <= 0 && after.popoverDelta <= 0 && !after.revealedInput) {
          const key = `dead-search-trigger:${sourceOrSelectorKey(btn.ref.source, btn.selector)}`;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = simpleHash(key);
            findings.push({
              id: `dead-control:${btn.selector.replace(/\s+/g, "").slice(0, 22)}@search:${hash}`,
              rule: "dead-control",
              severity: "error",
              confidence: "measured",
              conditions: [opts.viewportName, "click"],
              trigger: `click "${btn.label}" @ ${opts.viewportName}`,
              where: btn.ref,
              instances: 1,
              symptom: `Search trigger button "${btn.label}" looks like a text input but clicking it neither opens a search modal/popover nor focuses an <input> (activeElement: <${after.activeTag}>).`,
              cause: "Button styled as a search input either lacks a command palette modal or attempts to focus an input before React renders it.",
              evidence: { label: btn.label, activeElementAfterClick: after.activeTag },
              fix: {
                verified: false,
                hint: `Either replace this fake search button with a real editable <input type="search"> that filters directly, or open a real command-palette dialog/popover with an <input> (and support ⌘K).`,
              },
            });
          }
        }

        await dismissOpenedOverlay();
        await restoreActiveNav(priorNav);
      } catch {
        // ignore
      }
    }
  }

  // ------------------------------------------------------------------
  // 4. Dead advertised <kbd> shortcuts (⌘K, Ctrl+K, /)
  //    Run LAST and restore active nav tab afterwards so shortcuts never teleport mid-probe!
  // ------------------------------------------------------------------
  if (checkShortcuts) {
    const kbdTargets = await page.evaluate<
      Array<{ kind: "cmd-k" | "slash"; label: string; selector: string; ref: ElementRef }>
    >(`(() => {
      const B = window.__creak;
      const out = [];
      const seenKind = new Set();
      for (const el of Array.from(document.querySelectorAll("kbd"))) {
        if (!B.isVisible(el)) continue;
        const raw = (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim();
        const hasCmdSvg = Boolean(el.querySelector('svg[class*="command"], svg'));
        const isCmdK = /^(?:⌘|cmd|ctrl)\\s*\\+?\\s*k$/i.test(raw) || (hasCmdSvg && /^k$/i.test(raw));
        const isSlash = raw === "/";
        const kind = isCmdK ? "cmd-k" : isSlash ? "slash" : null;
        if (!kind || seenKind.has(kind)) continue;
        seenKind.add(kind);
        out.push({
          kind,
          label: isCmdK ? "⌘K" : "/",
          selector: B.getSelector(el),
          ref: B.getElementRef(el),
        });
      }
      return out;
    })()`);

    for (const kbd of kbdTargets) {
      const priorNav = await captureActiveNav();
      try {
        await page.evaluate(`(() => {
          if (document.activeElement && typeof document.activeElement.blur === "function") {
            document.activeElement.blur();
          }
          document.body.focus?.();
        })()`);
        await installEffectSpy();

        const beforeDialogs = await page.evaluate<number>(
          `Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], [role="listbox"], [role="combobox"]')).filter(d => window.__creak.isVisible(d)).length`,
        );

        const tryKeyCombo = async (modifiers: number, key: string, code: string, text?: string) => {
          await page.send("Input.dispatchKeyEvent", {
            type: "keyDown",
            key,
            code,
            modifiers,
            text,
            unmodifiedText: text,
          });
          await page.send("Input.dispatchKeyEvent", {
            type: "keyUp",
            key,
            code,
            modifiers,
          });
          await page.waitFrames(2);
          await new Promise((r) => setTimeout(r, 60));
          return page.evaluate<{ focusedInput: boolean; dialogDelta: number; openPopover: boolean; effects: number }>(`(() => {
            const ae = document.activeElement;
            const tag = ae ? ae.tagName.toLowerCase() : "";
            const focusedInput = tag === "input" || tag === "textarea" || Boolean(ae && ae.isContentEditable);
            const curDialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"], [role="listbox"], [role="combobox"]')).filter(d => window.__creak.isVisible(d)).length;
            const openPopover = Array.from(document.querySelectorAll('[popover]')).some(p => { try { return p.matches(':popover-open'); } catch { return false; } });
            return {
              focusedInput,
              dialogDelta: curDialogs - ${beforeDialogs},
              openPopover,
              effects: window.__creakEffectCount || 0,
            };
          })()`);
        };

        let worked = false;
        if (kbd.kind === "cmd-k") {
          const rMeta = await tryKeyCombo(4, "k", "KeyK", "k");
          if (rMeta.focusedInput || rMeta.dialogDelta > 0 || rMeta.openPopover || rMeta.effects > 0) {
            worked = true;
          } else {
            const rCtrl = await tryKeyCombo(2, "k", "KeyK", "k");
            if (rCtrl.focusedInput || rCtrl.dialogDelta > 0 || rCtrl.openPopover || rCtrl.effects > 0) {
              worked = true;
            }
          }
        } else {
          const rSlash = await tryKeyCombo(0, "/", "Slash", "/");
          if (rSlash.focusedInput || rSlash.dialogDelta > 0 || rSlash.openPopover || rSlash.effects > 0) {
            worked = true;
          }
        }

        if (worked) {
          await dismissOpenedOverlay();
          await page.evaluate(`document.activeElement?.blur?.()`).catch(() => {});
          await restoreActiveNav(priorNav);
        } else {
          const key = `dead-kbd:${kbd.kind}:${sourceOrSelectorKey(kbd.ref.source, kbd.selector)}`;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = simpleHash(key);
            findings.push({
              id: `dead-control:kbd-${kbd.kind}:${hash}`,
              rule: "dead-control",
              severity: "error",
              confidence: "measured",
              conditions: [opts.viewportName, "keyboard"],
              trigger: `keyboard "${kbd.label}" @ ${opts.viewportName}`,
              where: kbd.ref,
              instances: 1,
              symptom: `Advertised keyboard shortcut <kbd>${kbd.label}</kbd> does nothing when pressed (no search input focused and no palette/dialog opened).`,
              cause: `UI displays a <kbd>${kbd.label}</kbd> shortcut hint without a working global keydown handler.`,
              evidence: { shortcut: kbd.label },
              fix: {
                verified: false,
                hint: `Add a window keydown listener for ${kbd.kind === "cmd-k" ? "Cmd/Ctrl+K" : "'/' (when not typing in an input)"} that opens a command/search modal or focuses the search input — or remove the misleading <kbd> badge.`,
              },
            });
          }
        }
      } finally {
        await cleanupEffectSpy();
      }
    }
  }

  return findings;
}
