import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Finding, ViewportSpec } from "@creak/core";
import type { PageSession } from "./cdp.ts";

const ANNOTATOR_SCRIPT = `(() => {
  window.__creakClearOverlay = () => {
    document.getElementById("__creak-annot-overlay")?.remove();
  };

  window.__creakDrawOverlay = (items) => {
    window.__creakClearOverlay();
    const layer = document.createElement("div");
    layer.id = "__creak-annot-overlay";
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    document.body.appendChild(layer);

    const usedLabels = [];

    for (const item of items) {
      const el = document.querySelector(item.selector);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;

      const color = item.severity === "error" ? "#ef4444" : "#f59e0b";
      const bg = item.severity === "error" ? "rgba(239,68,68,0.14)" : "rgba(245,158,11,0.14)";

      const box = document.createElement("div");
      box.style.cssText =
        "position:fixed;" +
        "left:" + Math.max(2, r.left - 3) + "px;" +
        "top:" + Math.max(2, r.top - 3) + "px;" +
        "width:" + Math.min(window.innerWidth - 4, r.width + 6) + "px;" +
        "height:" + Math.min(window.innerHeight - 4, r.height + 6) + "px;" +
        "border:2.5px solid " + color + ";" +
        "background:" + bg + ";" +
        "border-radius:6px;box-sizing:border-box;box-shadow:0 0 0 1.5px rgba(255,255,255,0.9);";
      layer.appendChild(box);

      const tag = document.createElement("div");
      tag.textContent = item.label;
      let topPos = r.bottom + 8;
      if (topPos > window.innerHeight - 38) topPos = Math.max(8, r.top - 32);
      // Avoid vertical collisions with prior labels in the same screenshot
      for (const prev of usedLabels) {
        if (Math.abs(topPos - prev) < 28) topPos = Math.min(window.innerHeight - 34, prev + 30);
      }
      usedLabels.push(topPos);

      const maxTagW = Math.max(180, Math.min(440, window.innerWidth - 16));
      const leftPos = Math.max(8, Math.min(r.left - 3, window.innerWidth - maxTagW - 8));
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
  };
})()`;

/**
 * First-class `--annotate <dir>` screenshot annotator:
 * Captures high-DPI annotated PNG screenshots for every active finding, grouped by viewport
 * and scroll position so every issue is clearly highlighted with its rule ID, location, and symptom.
 */
export async function annotateFindings(
  page: PageSession,
  findings: Finding[],
  outDir: string,
  viewports: ViewportSpec[],
  url?: string,
): Promise<void> {
  if (findings.length === 0) return;
  const absDir = path.resolve(outDir);
  mkdirSync(absDir, { recursive: true });

  const desktopVp = viewports.find((v) => !v.mobile && v.width >= 1024) ?? viewports[0]!;
  const halfVp = viewports.find((v) => !v.mobile && v.width >= 600 && v.width < 1024);
  const mobileVp = viewports.find((v) => v.mobile);

  const pickViewport = (f: Finding): ViewportSpec => {
    if (f.conditions.includes("mobile") && mobileVp) return mobileVp;
    if (f.conditions.includes("half-screen") && halfVp) return halfVp;
    return desktopVp;
  };

  // Group findings by target viewport
  const byVp = new Map<string, { vp: ViewportSpec; list: Finding[] }>();
  for (const f of findings) {
    const vp = pickViewport(f);
    const entry = byVp.get(vp.name) ?? { vp, list: [] };
    entry.list.push(f);
    byVp.set(vp.name, entry);
  }

  let shotIndex = 1;

  for (const { vp, list } of byVp.values()) {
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
    await page.evaluate(ANNOTATOR_SCRIPT);

    // Capture up to 12 clean annotated screenshots per viewport
    const capturedSelectors = new Set<string>();
    for (const f of list) {
      if (shotIndex > 20) break;
      const selKey = `${vp.name}:${f.rule}:${f.where.selector}`;
      if (capturedSelectors.has(selKey)) continue;
      capturedSelectors.add(selKey);

      const exists = await page.evaluate<boolean>(`(() => {
        const el = document.querySelector(${JSON.stringify(f.where.selector)});
        if (!el) return false;
        el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        return true;
      })()`);
      if (!exists) continue;

      await page.waitFrames(2);

      // If finding is a dark-mode issue, switch into dark mode using the app's real dark-mode root with transitions frozen!
      const isDarkFinding = f.conditions.includes("dark");
      if (isDarkFinding) {
        await page.setColorScheme("dark");
        await page.evaluate(`(() => {
          let style = document.getElementById("__creak-freeze-transitions");
          if (!style) {
            style = document.createElement("style");
            style.id = "__creak-freeze-transitions";
            style.textContent = "*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }";
            document.head.appendChild(style);
          }
          const appRoot = document.querySelector(".app") || document.querySelector("#root > div") || document.querySelector("#app > div");
          const html = document.documentElement;
          if (html.hasAttribute("data-theme")) {
            html.setAttribute("data-theme", "dark");
          } else {
            html.classList.add("dark");
            if (appRoot) appRoot.classList.add("dark");
          }
          void document.documentElement.offsetHeight;
          if (typeof document.getAnimations === "function") {
            for (const a of document.getAnimations()) { try { a.finish(); } catch {} }
          }
        })()`);
        await page.waitFrames(2);
      }

      // If finding is a hover/focus state issue, temporarily force the pseudo-state so the screenshot shows the exact bug!
      let forcedNodeId: number | null = null;
      if (f.conditions.includes("hover")) {
        forcedNodeId = await page.queryNodeId(f.where.selector);
        if (forcedNodeId) await page.forcePseudoState(forcedNodeId, ["hover"]);
      } else if (f.conditions.includes("focus-visible")) {
        forcedNodeId = await page.queryNodeId(f.where.selector);
        if (forcedNodeId) await page.forcePseudoState(forcedNodeId, ["focus", "focus-visible"]);
      }

      try {
        const loc = f.where.source ? `${path.basename(f.where.source.file)}:${f.where.source.line}` : f.where.tag;
        const label = `[${f.rule}] ${loc} — ${f.symptom.slice(0, 72)}`;

        await page.evaluate(
          `window.__creakDrawOverlay(${JSON.stringify([{ selector: f.where.selector, severity: f.severity, label }])})`,
        );
        await page.waitFrames(1);

        const { data } = await page.send<{ data: string }>("Page.captureScreenshot", {
          format: "png",
          fromSurface: true,
        });

        const safeRule = f.rule.replace(/[^a-z0-9-]/gi, "-");
        const filename = `${String(shotIndex).padStart(2, "0")}-${vp.name}-${safeRule}.png`;
        const fullPath = path.join(absDir, filename);
        writeFileSync(fullPath, Buffer.from(data, "base64"));
        f.screenshotPath = fullPath;
        shotIndex++;
      } finally {
        if (forcedNodeId) await page.forcePseudoState(forcedNodeId, []).catch(() => {});
        if (isDarkFinding) {
          await page.setColorScheme("light").catch(() => {});
          await page.evaluate(`(() => {
            const appRoot = document.querySelector(".app") || document.querySelector("#root > div") || document.querySelector("#app > div");
            document.documentElement.classList.remove("dark");
            if (appRoot) appRoot.classList.remove("dark");
            if (document.documentElement.getAttribute("data-theme") === "dark") {
              document.documentElement.setAttribute("data-theme", "light");
            }
            void document.documentElement.offsetHeight;
            document.getElementById("__creak-freeze-transitions")?.remove();
          })()`).catch(() => {});
        }
        await page.evaluate(`window.__creakClearOverlay()`).catch(() => {});
      }
    }
  }
}
