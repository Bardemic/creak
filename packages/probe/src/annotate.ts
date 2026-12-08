import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Finding, ViewportSpec } from "@creak/core";
import type { PageSession } from "./cdp.ts";

const ANNOTATOR_SCRIPT = `(() => {
  window.__creakClearOverlay = () => {
    document.getElementById("__creak-annot-overlay")?.remove();
  };

  window.__creakDrawOverlay = (items, banner) => {
    window.__creakClearOverlay();
    const layer = document.createElement("div");
    layer.id = "__creak-annot-overlay";
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    document.body.appendChild(layer);

    const usedLabels = [];
    let drewBox = false;

    for (const item of items) {
      let targets = [];
      if (item.highlightOverflow) {
        const vw = window.innerWidth;
        const all = Array.from(document.querySelectorAll("body *"));
        for (const el of all) {
          if (el.id === "__creak-annot-overlay" || el.closest("#__creak-annot-overlay")) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 4 || r.height < 4) continue;
          if (r.right > vw + 2 && r.left < vw) {
            targets.push(el);
            if (targets.length >= 6) break;
          }
        }
      } else if (item.selector && !/^(?:html|body|:root)$/i.test(item.selector.trim())) {
        try {
          const el = document.querySelector(item.selector);
          if (el) targets.push(el);
        } catch {}
      }

      for (let i = 0; i < targets.length; i++) {
        const el = targets[i];
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        drewBox = true;

        const color = item.severity === "error" ? "#ef4444" : "#f59e0b";
        const bg = item.severity === "error" ? "rgba(239,68,68,0.14)" : "rgba(245,158,11,0.14)";

        const box = document.createElement("div");
        const left = Math.max(2, Math.min(window.innerWidth - 10, r.left - 3));
        const top = Math.max(2, Math.min(window.innerHeight - 10, r.top - 3));
        const width = Math.max(8, Math.min(window.innerWidth - left - 2, r.width + 6));
        const height = Math.max(8, Math.min(window.innerHeight - top - 2, r.height + 6));
        box.style.cssText =
          "position:fixed;" +
          "left:" + left + "px;" +
          "top:" + top + "px;" +
          "width:" + width + "px;" +
          "height:" + height + "px;" +
          "border:2.5px solid " + color + ";" +
          "background:" + bg + ";" +
          "border-radius:6px;box-sizing:border-box;box-shadow:0 0 0 1.5px rgba(255,255,255,0.9);";
        layer.appendChild(box);

        if (i === 0) {
          const tag = document.createElement("div");
          tag.textContent = item.label;
          let topPos = top + height + 8;
          if (topPos > window.innerHeight - 44) topPos = Math.max(8, top - 36);
          for (const prev of usedLabels) {
            if (Math.abs(topPos - prev) < 32) topPos = Math.min(window.innerHeight - 40, prev + 34);
          }
          usedLabels.push(topPos);

          const maxTagW = Math.max(180, Math.min(460, window.innerWidth - 16));
          const leftPos = Math.max(8, Math.min(left, window.innerWidth - maxTagW - 8));
          tag.style.cssText =
            "position:fixed;" +
            "left:" + leftPos + "px;" +
            "top:" + topPos + "px;" +
            "max-width:" + maxTagW + "px;" +
            "overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word;" +
            "background:#18181b;color:#ffffff;border:1.5px solid " + color + ";" +
            "font:600 11px/1.35 -apple-system,BlinkMacSystemFont,Inter,sans-serif;" +
            "padding:4px 8px;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,0.35);";
          layer.appendChild(tag);
        }
      }
    }

    if (!drewBox && items.length > 0) {
      const first = items[0];
      const color = first.severity === "error" ? "#ef4444" : "#f59e0b";
      const bar = document.createElement("div");
      bar.textContent = banner || first.label;
      bar.style.cssText =
        "position:fixed;left:8px;right:8px;top:8px;" +
        "background:#18181b;color:#ffffff;border:2px solid " + color + ";" +
        "font:600 11.5px/1.35 -apple-system,BlinkMacSystemFont,Inter,sans-serif;" +
        "padding:6px 10px;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,0.45);";
      layer.appendChild(bar);
    }
  };
})()`;

interface StateContext {
  viewLabel: string | null;
  dialogLabel: string | null;
  dialogTriggerSelector: string | null;
}

function extractStateContext(f: Finding): StateContext {
  const ev = f.evidence as Record<string, unknown> | undefined;
  let viewLabel = typeof ev?.crawlView === "string" ? ev.crawlView : null;
  let dialogLabel = typeof ev?.crawlDialog === "string" ? ev.crawlDialog : null;
  const dialogTriggerSelector = typeof ev?.crawlDialogTrigger === "string" ? ev.crawlDialogTrigger : null;

  if (!viewLabel) {
    const vm = /view\s+"([^"]+)"/.exec(f.trigger);
    if (vm?.[1]) viewLabel = vm[1];
  }
  if (!dialogLabel) {
    const dm = /dialog\s+"([^"]+)"/.exec(f.trigger);
    if (dm?.[1]) dialogLabel = dm[1];
  }
  return { viewLabel, dialogLabel, dialogTriggerSelector };
}

async function finishAnimations(page: PageSession): Promise<void> {
  await page
    .evaluate(`(() => {
      if (typeof document.getAnimations === "function") {
        for (const a of document.getAnimations()) { try { a.finish(); } catch {} }
      }
      void document.documentElement.offsetHeight;
    })()`)
    .catch(() => {});
}

async function clickNavView(page: PageSession, viewLabel: string): Promise<boolean> {
  const findAndClick = async (): Promise<boolean> => {
    const coords = await page
      .evaluate<{ cx: number; cy: number } | null>(`(() => {
        const target = ${JSON.stringify(viewLabel)}.trim().toLowerCase();
        const isVis = (el) => {
          const st = getComputedStyle(el);
          if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) return false;
          const r = el.getBoundingClientRect();
          return r.width >= 10 && r.height >= 10;
        };
        const els = Array.from(document.querySelectorAll('nav a, nav button, aside a, aside button, [role="tab"], [role="navigation"] a, [role="navigation"] button, header a, header button'));
        const matchText = (el) => {
          const txt = (el.innerText || "").replace(/\\s+/g, " ").trim().toLowerCase();
          const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\\s+/g, " ").trim().toLowerCase();
          return txt === target || aria === target || (txt && target && (txt.startsWith(target) || target.startsWith(txt)));
        };
        for (const el of els) {
          if (!isVis(el) || !matchText(el)) continue;
          el.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" });
          const r = el.getBoundingClientRect();
          if (r.right <= 0 || r.bottom <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) continue;
          return { cx: Math.max(4, Math.min(window.innerWidth - 4, r.left + r.width / 2)), cy: Math.max(4, Math.min(window.innerHeight - 4, r.top + r.height / 2)) };
        }
        return null;
      })()`)
      .catch(() => null);
    if (!coords) return false;
    await page.dispatchMouseClick(coords.cx, coords.cy);
    await page.waitFrames(2);
    await finishAnimations(page);
    await page.waitFrames(1);
    return true;
  };

  if (await findAndClick()) return true;

  // On mobile / half-screen, open hamburger drawer first if nav links are collapsed
  const menuCoords = await page
    .evaluate<{ cx: number; cy: number } | null>(`(() => {
      const btns = Array.from(document.querySelectorAll('header button, button[aria-expanded="false"], button[aria-label]'));
      for (const el of btns) {
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden") continue;
        const cls = typeof el.className === "string" ? el.className : (el.getAttribute("class") || "");
        const hint = (el.getAttribute("aria-label") || "") + " " + (el.innerText || "") + " " + cls;
        if (el.getAttribute("aria-expanded") === "false" || /menu|navigation|sidebar|drawer|hamburger/i.test(hint)) {
          const r = el.getBoundingClientRect();
          if (r.width >= 16 && r.height >= 16 && r.top >= 0 && r.left >= 0 && r.right <= window.innerWidth) {
            return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
          }
        }
      }
      return null;
    })()`)
    .catch(() => null);

  if (menuCoords) {
    await page.dispatchMouseClick(menuCoords.cx, menuCoords.cy);
    await page.waitFrames(2);
    await finishAnimations(page);
    await page.waitFrames(1);
    return await findAndClick();
  }
  return false;
}

async function openDialogTrigger(
  page: PageSession,
  dialogLabel: string,
  triggerSelector: string | null,
): Promise<boolean> {
  const coords = await page
    .evaluate<{ cx: number; cy: number } | null>(`(() => {
      const tryEl = (el) => {
        if (!el) return null;
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden") return null;
        el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        const r = el.getBoundingClientRect();
        if (r.width < 12 || r.height < 10) return null;
        return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      };
      const sel = ${JSON.stringify(triggerSelector)};
      if (sel) {
        try {
          const hit = tryEl(document.querySelector(sel));
          if (hit) return hit;
        } catch {}
      }
      const target = ${JSON.stringify(dialogLabel)}.trim().toLowerCase();
      if (target.startsWith("row detail")) {
        const rows = Array.from(document.querySelectorAll('tbody tr, [role="row"]')).filter((tr) => {
          const st = getComputedStyle(tr);
          return st.display !== "none" && st.visibility !== "hidden";
        });
        let best = null;
        let bestLen = -1;
        for (const tr of rows) {
          const len = (tr.innerText || "").length;
          if (len > bestLen) { bestLen = len; best = tr; }
        }
        return tryEl(best);
      }
      const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
      for (const el of btns) {
        const txt = (el.innerText || "").replace(/\\s+/g, " ").trim().toLowerCase();
        const aria = (el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\\s+/g, " ").trim().toLowerCase();
        if (txt === target || aria === target) {
          const hit = tryEl(el);
          if (hit) return hit;
        }
      }
      return null;
    })()`)
    .catch(() => null);

  if (!coords) return false;
  await page.dispatchMouseClick(coords.cx, coords.cy);
  await page.waitFrames(2);
  await finishAnimations(page);
  await page.waitFrames(1);
  return true;
}

async function applyDarkMode(page: PageSession, enable: boolean): Promise<void> {
  await page.setColorScheme(enable ? "dark" : "light").catch(() => {});
  await page
    .evaluate(`(() => {
      if (${JSON.stringify(enable)}) {
        let style = document.getElementById("__creak-freeze-transitions");
        if (!style) {
          style = document.createElement("style");
          style.id = "__creak-freeze-transitions";
          style.textContent = "*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }";
          document.head.appendChild(style);
        }
      }
      const appRoot = document.querySelector(".app") || document.querySelector("#root > div") || document.querySelector("#app > div");
      const html = document.documentElement;
      if (${JSON.stringify(enable)}) {
        if (html.dataset.__creakOrigTheme === undefined) {
          html.dataset.__creakOrigTheme = html.hasAttribute("data-theme") ? (html.getAttribute("data-theme") || "") : "__NONE__";
        }
        html.setAttribute("data-theme", "dark");
        html.classList.add("dark");
        if (appRoot) appRoot.classList.add("dark");
      } else {
        html.classList.remove("dark");
        if (appRoot) appRoot.classList.remove("dark");
        const orig = html.dataset.__creakOrigTheme;
        if (orig === "__NONE__") html.removeAttribute("data-theme");
        else if (typeof orig === "string") html.setAttribute("data-theme", orig);
        delete html.dataset.__creakOrigTheme;
        document.getElementById("__creak-freeze-transitions")?.remove();
      }
      void document.documentElement.offsetHeight;
    })()`)
    .catch(() => {});
  await finishAnimations(page);
  await page.waitFrames(2);
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export interface AnnotateOptions {
  /** Maximum number of annotated screenshots to capture (default: Infinity — annotate every finding). */
  maxShots?: number;
}

/**
 * First-class `--annotate <dir>` screenshot annotator:
 * Captures high-DPI annotated PNG screenshots for EVERY active finding across viewports,
 * secondary views, open dialogs, light/dark modes, and interactive pseudo-states, plus
 * writes `manifest.json` and `index.html` into `outDir`.
 */
export async function annotateFindings(
  page: PageSession,
  findings: Finding[],
  outDir: string,
  viewports: ViewportSpec[],
  url?: string,
  opts: AnnotateOptions = {},
): Promise<void> {
  if (findings.length === 0) return;
  const absDir = path.resolve(outDir);
  mkdirSync(absDir, { recursive: true });
  const maxShots = opts.maxShots ?? Number.POSITIVE_INFINITY;

  const desktopVp = viewports.find((v) => !v.mobile && v.width >= 1200) ?? viewports[0]!;
  const laptopVp = viewports.find((v) => !v.mobile && v.width >= 960 && v.width < 1200) ?? desktopVp;
  const halfVp = viewports.find((v) => !v.mobile && v.width >= 600 && v.width < 960) ?? desktopVp;
  const mobileVp = viewports.find((v) => v.mobile) ?? desktopVp;

  const pickViewport = (f: Finding): ViewportSpec => {
    const trig = `${f.trigger} ${f.symptom}`;
    if (/(?:@\s*|\b)laptop\b|\b1024(?:px|x)/i.test(trig)) return laptopVp;
    if (/(?:@\s*|\b)half-screen\b|\b768(?:px|x)/i.test(trig)) return halfVp;
    if (/(?:@\s*|\b)mobile\b|\b375(?:px|x)|\b320(?:px|x)/i.test(trig)) return mobileVp;
    if (/(?:@\s*|\b)desktop\b|\b1280(?:px|x)/i.test(trig)) return desktopVp;
    if (f.conditions.includes("mobile")) return mobileVp;
    if (f.conditions.includes("half-screen")) return halfVp;
    if (f.conditions.includes("laptop")) return laptopVp;
    return desktopVp;
  };

  interface StateGroup {
    vp: ViewportSpec;
    ctx: StateContext;
    list: Finding[];
  }

  const groups = new Map<string, StateGroup>();
  for (const f of findings) {
    const vp = pickViewport(f);
    const ctx = extractStateContext(f);
    const key = `${vp.name}::${ctx.viewLabel ?? ""}::${ctx.dialogLabel ?? ""}`;
    const entry = groups.get(key) ?? { vp, ctx, list: [] };
    entry.list.push(f);
    groups.set(key, entry);
  }

  let shotIndex = 1;
  const manifest: Array<{
    index: number;
    file: string;
    id: string;
    rule: string;
    severity: string;
    viewport: string;
    trigger: string;
    selector: string;
    source?: string;
    symptom: string;
    cause: string;
    elementFound: boolean;
  }> = [];

  for (const { vp, ctx, list } of groups.values()) {
    if (shotIndex > maxShots) break;

    await page.setColorScheme("light");
    await page.setViewport({
      width: vp.width,
      height: vp.height,
      mobile: Boolean(vp.mobile),
      hasTouch: Boolean(vp.hasTouch),
      deviceScaleFactor: 2,
    });
    if (url) {
      await page.navigate(url);
    }
    await page.waitForStableFrames();

    if (ctx.viewLabel) {
      await clickNavView(page, ctx.viewLabel);
    }
    if (ctx.dialogLabel) {
      await openDialogTrigger(page, ctx.dialogLabel, ctx.dialogTriggerSelector);
    }

    await page.evaluate(ANNOTATOR_SCRIPT);

    for (const f of list) {
      if (shotIndex > maxShots) break;

      const isDarkFinding = f.conditions.includes("dark");
      if (isDarkFinding) {
        await applyDarkMode(page, true);
      }

      const isDocOverflow =
        f.rule === "horizontal-overflow" || /^(?:html|body|:root)$/i.test(f.where.selector.trim());

      const isScrolledFinding = f.conditions.includes("scroll") || f.conditions.includes("sticky");
      const elementFound = isDocOverflow
        ? true
        : await page
            .evaluate<boolean>(`(() => {
              try {
                const el = document.querySelector(${JSON.stringify(f.where.selector)});
                if (!el) return false;
                if (${JSON.stringify(isScrolledFinding)}) {
                  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
                  window.scrollTo(0, Math.min(180, maxScroll));
                } else {
                  el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
                }
                return true;
              } catch { return false; }
            })()`)
            .catch(() => false);

      await page.waitFrames(2);

      let forcedNodeId: number | null = null;
      const pseudoStates: string[] = [];
      if (f.conditions.includes("hover") || f.rule === "control-inset-alignment") pseudoStates.push("hover");
      if (f.conditions.includes("focus-visible") || f.rule === "clipped-focus" || f.rule === "missing-focus-indicator") {
        pseudoStates.push("focus", "focus-visible");
      } else if (f.conditions.includes("focus")) {
        pseudoStates.push("focus");
      }
      if (f.conditions.includes("active")) pseudoStates.push("active");

      if (elementFound && !isDocOverflow && pseudoStates.length > 0) {
        forcedNodeId = await page.queryNodeId(f.where.selector).catch(() => null);
        if (forcedNodeId) {
          await page.forcePseudoState(forcedNodeId, pseudoStates).catch(() => {});
          await page.waitFrames(1);
        }
      }

      try {
        const hasRealSource = Boolean(f.where.source && f.where.source.file && f.where.source.file !== "unknown");
        const loc = hasRealSource
          ? `${path.basename(f.where.source!.file)}:${f.where.source!.line}`
          : `<${f.where.tag}>`;
        const ctxTag = [ctx.viewLabel, ctx.dialogLabel].filter(Boolean).join(" › ");
        const prefix = ctxTag ? `[${f.rule} · ${ctxTag}]` : `[${f.rule}]`;
        const label = `${prefix} ${loc} — ${f.symptom.slice(0, 88)}`;
        const banner = isDocOverflow || !elementFound ? label : undefined;

        await page.evaluate(
          `window.__creakDrawOverlay(${JSON.stringify([
            {
              selector: f.where.selector,
              severity: f.severity,
              label,
              highlightOverflow: isDocOverflow,
            },
          ])}, ${JSON.stringify(banner ?? null)})`,
        );
        await page.waitFrames(1);

        const { data } = await page.send<{ data: string }>("Page.captureScreenshot", {
          format: "png",
          fromSurface: true,
        });

        const safeRule = f.rule.replace(/[^a-z0-9-]/gi, "-");
        const filename = `${String(shotIndex).padStart(3, "0")}-${vp.name}-${safeRule}.png`;
        const fullPath = path.join(absDir, filename);
        writeFileSync(fullPath, Buffer.from(data, "base64"));
        f.screenshotPath = fullPath;

        manifest.push({
          index: shotIndex,
          file: filename,
          id: f.id,
          rule: f.rule,
          severity: f.severity,
          viewport: vp.name,
          trigger: f.trigger,
          selector: f.where.selector,
          source: f.where.source ? `${f.where.source.file}:${f.where.source.line}` : undefined,
          symptom: f.symptom,
          cause: f.cause,
          elementFound,
        });
        shotIndex++;
      } finally {
        if (forcedNodeId) await page.forcePseudoState(forcedNodeId, []).catch(() => {});
        if (isDarkFinding) await applyDarkMode(page, false);
        await page.evaluate(`window.__creakClearOverlay()`).catch(() => {});
      }
    }
  }

  writeFileSync(path.join(absDir, "manifest.json"), JSON.stringify(manifest, null, 2));

  const cardsHtml = manifest
    .map(
      (m, i) => `
      <article class="card" data-idx="${i}" data-sev="${escapeHtml(m.severity)}" data-rule="${escapeHtml(m.rule)}">
        <div class="meta">
          <span class="badge ${escapeHtml(m.severity)}">${escapeHtml(m.severity)}</span>
          <code>${escapeHtml(m.rule)}</code>
          <span class="vp">${escapeHtml(m.viewport)}</span>
          <span class="trig">${escapeHtml(m.trigger)}</span>
        </div>
        <button type="button" class="img-btn" data-open="${i}"><img src="${escapeHtml(m.file)}" loading="lazy" alt="${escapeHtml(m.rule)}" /></button>
        <p class="sym">${escapeHtml(m.symptom)}</p>
        <p class="cause">${escapeHtml(m.cause)}</p>
      </article>`,
    )
    .join("\n");

  const galleryHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>creak annotated findings (${manifest.length})</title>
<style>
  body { margin: 0; padding: 24px; background: #09090b; color: #fafafa; font: 14px/1.5 -apple-system, BlinkMacSystemFont, Inter, sans-serif; }
  h1 { margin: 0 0 16px; font-size: 18px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); gap: 16px; }
  .card { background: #111114; border: 1px solid #27272a; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12px; }
  .badge { padding: 2px 6px; border-radius: 4px; font-weight: 700; text-transform: uppercase; font-size: 10px; }
  .badge.error { background: #7f1d1d; color: #fecaca; }
  .badge.warn { background: #78350f; color: #fde68a; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #93c5fd; }
  .vp, .trig { color: #a1a1aa; }
  .img-btn { appearance: none; border: 0; background: transparent; padding: 0; cursor: pointer; display: block; width: 100%; }
  img { width: 100%; height: auto; border-radius: 6px; border: 1px solid #27272a; display: block; }
  .sym { margin: 0; font-size: 13px; color: #e4e4e7; }
  .cause { margin: 0; font-size: 12px; color: #a1a1aa; }
  .lb { position: fixed; inset: 0; background: rgba(0,0,0,0.85); display: flex; align-items: center; justify-content: center; padding: 20px; z-index: 99; }
  .lb[hidden] { display: none; }
  .lb-box { background: #111114; border: 1px solid #27272a; border-radius: 12px; padding: 16px; max-width: 1040px; width: 100%; max-height: 92vh; overflow: auto; display: flex; flex-direction: column; gap: 10px; }
  .lb-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .lb-nav { display: inline-flex; align-items: center; gap: 8px; }
  .lb-btn { appearance: none; border: 1px solid #3f3f46; background: #18181b; color: #fafafa; font: 600 12px/1 inherit; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
  .lb-box img { max-height: 70vh; width: auto; max-width: 100%; margin: 0 auto; object-fit: contain; }
</style>
</head>
<body>
  <h1>creak annotated findings (${manifest.length}) — click any shot &amp; use ← / →</h1>
  <div class="grid">${cardsHtml}</div>
  <div class="lb" id="lb" hidden tabindex="-1" role="dialog" aria-modal="true">
    <div class="lb-box">
      <div class="lb-top">
        <div class="meta" id="lbMeta"></div>
        <div class="lb-nav">
          <button type="button" class="lb-btn" id="lbPrev">← Prev</button>
          <span class="vp" id="lbCount"></span>
          <button type="button" class="lb-btn" id="lbNext">Next →</button>
          <button type="button" class="lb-btn" id="lbClose">Esc</button>
        </div>
      </div>
      <img id="lbImg" alt="Annotated finding" />
      <p class="sym" id="lbSym"></p>
      <p class="cause" id="lbCause"></p>
    </div>
  </div>
  <script>
    const items = ${JSON.stringify(manifest)};
    const lb = document.getElementById("lb");
    let cur = -1;
    function show(i) {
      cur = ((i % items.length) + items.length) % items.length;
      const m = items[cur];
      document.getElementById("lbMeta").innerHTML = '<span class="badge ' + m.severity + '">' + m.severity + '</span><code>' + m.rule + '</code><span class="vp">' + m.viewport + '</span><span class="trig">' + m.trigger + '</span>';
      document.getElementById("lbImg").src = m.file;
      document.getElementById("lbSym").textContent = m.symptom;
      document.getElementById("lbCause").textContent = m.cause;
      document.getElementById("lbCount").textContent = (cur + 1) + " / " + items.length;
      lb.hidden = false;
      lb.focus();
    }
    document.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => show(Number(b.dataset.open))));
    document.getElementById("lbPrev").addEventListener("click", () => show(cur - 1));
    document.getElementById("lbNext").addEventListener("click", () => show(cur + 1));
    document.getElementById("lbClose").addEventListener("click", () => { lb.hidden = true; });
    lb.addEventListener("click", (e) => { if (e.target === lb) lb.hidden = true; });
    document.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); show(cur < 0 ? 0 : cur + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); show(cur < 0 ? items.length - 1 : cur - 1); }
      else if (e.key === "Escape" && !lb.hidden) { e.preventDefault(); lb.hidden = true; }
    });
  </script>
</body>
</html>`;
  writeFileSync(path.join(absDir, "index.html"), galleryHtml);
}
