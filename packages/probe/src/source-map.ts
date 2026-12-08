import path from "node:path";
import type { Finding } from "@creak/core";
import { originalPositionFor, TraceMap } from "@jridgewell/trace-mapping";
import type { PageSession } from "./cdp.ts";

/**
 * In-page helper library injected into the target page once per navigation.
 * Provides:
 *  - Stable CSS selector generation
 *  - Zero-config React Fiber source attribution + @creak/vite-plugin `data-creak-src` support
 *  - Collection of `data-creak-ignore` and `data-creak-expect` attributes
 *  - Visibility & intentional-exemption filters (sr-only, hidden accordions, scroll containers)
 *  - Deterministic short hash for stable finding IDs
 */
export const IN_PAGE_HELPERS_SCRIPT = `
(() => {
  if (window.__creak) return;

  function stableHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  function cssEscape(value) {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      return CSS.escape(value);
    }
    return String(value).replace(/([^a-zA-Z0-9_-])/g, "\\\\$1");
  }

  let nextUid = 1;

  function isUniqueSelector(sel, target) {
    try {
      const list = document.querySelectorAll(sel);
      return list.length === 1 && list[0] === target;
    } catch {
      return false;
    }
  }

  function getSelector(el) {
    if (!el || el.nodeType !== 1) return "unknown";
    if (el.id) {
      const idSel = "#" + cssEscape(el.id);
      if (isUniqueSelector(idSel, el)) return idSel;
    }
    const existingUid = el.getAttribute("data-creak-uid");
    if (existingUid) {
      const uidSel = '[data-creak-uid="' + existingUid + '"]';
      if (isUniqueSelector(uidSel, el)) return uidSel;
    }

    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement && depth < 12) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        const candidate = "#" + cssEscape(cur.id) + (parts.length ? " > " + parts.join(" > ") : "");
        if (isUniqueSelector(candidate, el)) return candidate;
      }
      const creakTestId = cur.getAttribute("data-testid") || cur.getAttribute("data-creak-id");
      if (creakTestId) {
        const attrName = cur.hasAttribute("data-testid") ? "data-testid" : "data-creak-id";
        const piece = part + '[' + attrName + '="' + creakTestId.replace(/"/g, '\\\\"') + '"]';
        const candidate = piece + (parts.length ? " > " + parts.join(" > ") : "");
        if (isUniqueSelector(candidate, el)) return candidate;
      }
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(c => c.tagName === cur.tagName);
        if (siblings.length > 1) {
          const idx = siblings.indexOf(cur) + 1;
          part += ":nth-of-type(" + idx + ")";
        }
      }
      parts.unshift(part);
      const candidate = parts.join(" > ");
      if (depth >= 2 && isUniqueSelector(candidate, el)) return candidate;
      cur = parent;
      depth++;
    }
    const built = parts.join(" > ") || el.tagName.toLowerCase();
    if (isUniqueSelector(built, el)) return built;
    const uid = "b" + (nextUid++);
    el.setAttribute("data-creak-uid", uid);
    return '[data-creak-uid="' + uid + '"]';
  }

  function parseCreakSrcAttr(raw) {
    if (!raw) return null;
    // Format: "src/App.tsx:42:7" or "src/App.tsx:42:7@ComponentName"
    const [locPart, compPart] = raw.split("@");
    const m = locPart.match(/^(.*?):(\\d+)(?::(\\d+))?$/);
    if (!m) return null;
    return {
      file: m[1],
      line: Number(m[2]),
      column: m[3] ? Number(m[3]) : undefined,
      component: compPart || undefined,
    };
  }

  function extractReactFiberSource(el) {
    const keys = Object.keys(el);
    const fiberKey = keys.find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
    if (!fiberKey) return null;

    let fiber = el[fiberKey];
    let firstSource = null;
    let callSiteSource = null;
    let firstComponent = null;
    let callSiteComponent = null;

    const isSharedUiFile = (f) => /components\\/ui\\/|\\bui\\/(button|badge|card|input|dialog|dropdown|select|tabs|sheet)\\./i.test(f || "");

    let hops = 0;
    while (fiber && hops < 30) {
      let fFile = null;
      let fLine = null;
      let fCol = null;
      let fRawUrl = null;
      let fFromDebugSource = false;
      if (fiber._debugSource) {
        // React 18 + @vitejs/plugin-react stamps _debugSource after injecting the React Refresh preamble;
        // mark fromDebugSource so Node computes the exact constant preamble offset against the .tsx file on disk!
        fFile = fiber._debugSource.fileName;
        fLine = fiber._debugSource.lineNumber;
        fCol = fiber._debugSource.columnNumber;
        fFromDebugSource = true;
      } else if (fiber._debugStack && typeof fiber._debugStack.stack === "string") {
        const stackLines = fiber._debugStack.stack.split("\\n");
        for (const sl of stackLines) {
          const m = sl.match(/(https?:\\/\\/[^/\\s]+[^\\s():]*\\.[jt]sx?(?:\\?[^\\s():]*)?):(\\d+):(\\d+)/) ||
            sl.match(/(?:file:\\/\\/)?([^\\s():]+\\.[jt]sx?)(?:\\?[^:]*)?:(\\d+):(\\d+)/);
          if (m && !m[1].includes("node_modules") && !m[1].includes("react-dom")) {
            fRawUrl = m[1].startsWith("http") ? m[1] : null;
            fFile = m[1].replace(/^https?:\\/\\/[^/]+\\//, "").replace(/\\?.*$/, "");
            fLine = Number(m[2]);
            fCol = Number(m[3]);
            break;
          }
        }
      }
      let fComp = null;
      if (typeof fiber.type === "function") {
        const name = fiber.type.displayName || fiber.type.name;
        if (name && /^[A-Z]/.test(name)) fComp = name;
      }
      if (fFile && !firstSource) firstSource = { file: fFile, line: fLine || 0, column: fCol || undefined, rawUrl: fRawUrl || undefined, fromDebugSource: fFromDebugSource || undefined };
      if (fComp && !firstComponent) firstComponent = fComp;

      // Prefer the first owner outside shared components/ui/ primitives so findings point to the call site!
      if (fFile && !isSharedUiFile(fFile) && !callSiteSource) {
        callSiteSource = { file: fFile, line: fLine || 0, column: fCol || undefined, rawUrl: fRawUrl || undefined, fromDebugSource: fFromDebugSource || undefined };
      }
      if (fComp && callSiteSource && !callSiteComponent) {
        callSiteComponent = fComp;
      }
      if (callSiteSource && callSiteComponent) break;
      fiber = fiber._debugOwner || fiber.return;
      hops++;
    }

    const chosen = callSiteSource || firstSource;
    const comp = callSiteComponent || firstComponent;
    if (!chosen && !comp) return null;
    return {
      file: chosen?.file || "unknown",
      line: chosen?.line || 0,
      column: chosen?.column || undefined,
      component: comp || undefined,
      rawUrl: chosen?.rawUrl || undefined,
      fromDebugSource: chosen?.fromDebugSource || undefined,
    };
  }

  function getSourceLocation(el) {
    // 1. Prefer explicit @creak/vite-plugin stamp on element or nearest stamped ancestor
    let cur = el;
    let depth = 0;
    let stamped = null;
    while (cur && cur.nodeType === 1 && depth < 4) {
      const attr = cur.getAttribute("data-creak-src");
      if (attr) {
        stamped = parseCreakSrcAttr(attr);
        if (stamped) break;
      }
      cur = cur.parentElement;
      depth++;
    }

    const fiber = extractReactFiberSource(el);
    if (stamped) {
      return {
        file: stamped.file,
        line: stamped.line,
        column: stamped.column,
        component: stamped.component || fiber?.component,
      };
    }
    return fiber;
  }

  function collectDomAttributes(el, attrName) {
    const values = [];
    // Check element itself and direct container ancestors (up to 3 levels) for ignore/expect scoping
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 4) {
      const v = cur.getAttribute(attrName);
      if (v) {
        values.push(v);
      }
      // data-creak-expect applies strictly to the annotated element itself
      if (attrName === "data-creak-expect") break;
      cur = cur.parentElement;
      depth++;
    }
    return values;
  }

  function getElementRef(el) {
    const text = (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 80);
    const classes = typeof el.className === "string"
      ? el.className.trim().slice(0, 140)
      : (el.getAttribute("class") || "").trim().slice(0, 140);
    const source = getSourceLocation(el);
    const domIgnores = collectDomAttributes(el, "data-creak-ignore");
    const domExpects = collectDomAttributes(el, "data-creak-expect");

    return {
      selector: getSelector(el),
      tag: el.tagName.toLowerCase(),
      text: text || undefined,
      classes: classes || undefined,
      source: source || undefined,
      domIgnores: domIgnores.length ? domIgnores : undefined,
      domExpects: domExpects.length ? domExpects : undefined,
    };
  }

  function isScreenReaderOnly(el, cs) {
    const rect = el.getBoundingClientRect();
    if (rect.width <= 1 && rect.height <= 1 && (cs.overflow === "hidden" || cs.overflow === "clip")) {
      return true;
    }
    if (cs.clip === "rect(0px, 0px, 0px, 0px)" || cs.clipPath === "inset(50%)") {
      return true;
    }
    return false;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) < 0.05) {
      return false;
    }
    if (isScreenReaderOnly(el, cs)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    if (el.closest("details:not([open])") && !el.closest("summary")) return false;
    // Skip collapsed disclosure / CSS accordion containers (grid-template-rows: 0px, max-height: 0, height: 0 + overflow:hidden)
    let cur = el.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.hasAttribute("hidden") || cur.getAttribute("data-state") === "closed" || cur.getAttribute("aria-hidden") === "true") {
        const pcs = getComputedStyle(cur);
        if (pcs.display === "none" || cur.getBoundingClientRect().height < 2 || cur.getAttribute("aria-hidden") === "true") {
          return false;
        }
      }
      const pcs = getComputedStyle(cur);
      if (pcs.visibility === "hidden" || parseFloat(pcs.opacity) < 0.05) return false;
      if (pcs.overflow === "hidden" || pcs.overflowY === "hidden" || pcs.overflow === "clip" || pcs.overflowY === "clip") {
        const pr = cur.getBoundingClientRect();
        if (pr.height < 2 || pr.width < 2) return false;
        if (rect.bottom <= pr.top + 1 || rect.top >= pr.bottom - 1 || rect.right <= pr.left + 1 || rect.left >= pr.right - 1) {
          return false;
        }
      }
      cur = cur.parentElement;
    }
    return true;
  }

  function getStyleSignature(el) {
    const cs = getComputedStyle(el);
    const src = getSourceLocation(el);
    const srcKey = src ? src.file + ":" + src.line : "";
    const cls = typeof el.className === "string" ? el.className.trim() : "";
    return [el.tagName, srcKey, cls, cs.fontSize, cs.fontWeight, cs.color, cs.backgroundColor].join("|");
  }

  function collectPageExpects() {
    const out = [];
    const nodes = document.querySelectorAll("[data-creak-expect]");
    for (const el of nodes) {
      const raw = el.getAttribute("data-creak-expect");
      if (!raw) continue;
      const src = getSourceLocation(el);
      out.push({
        raw,
        selector: getSelector(el),
        file: src?.file,
        line: src?.line,
      });
    }
    return out;
  }

  window.__creak = {
    stableHash,
    getSelector,
    getSourceLocation,
    getElementRef,
    isVisible,
    isScreenReaderOnly,
    getStyleSignature,
    collectPageExpects,
  };
})();
`;

export async function injectCreakHelpers(page: PageSession): Promise<void> {
  await page.evaluate(IN_PAGE_HELPERS_SCRIPT);
}

/**
 * Normalizes Vite/dev-server source URLs (e.g. "/src/App.tsx" or "/@fs/abs/path")
 * into workspace-relative paths when possible.
 */
export function normalizeSourceFile(rawFile: string, rootDir: string): string {
  let f = rawFile.trim();
  if (f.startsWith("/@fs/")) {
    f = f.slice(4);
  }
  f = f.replace(/\?.*$/, "");
  const absRoot = path.resolve(rootDir);
  if (f.startsWith(absRoot)) {
    const rel = f.slice(absRoot.length).replace(/^[/\\]+/, "");
    return rel || f;
  }
  if (f.startsWith(rootDir)) {
    const rel = f.slice(rootDir.length).replace(/^[/\\]+/, "");
    return rel || f;
  }
  // Only strip leading "/" for Vite dev-server root-relative paths (/src/..., /app/..., /pages/...)
  if (/^\/(src|app|pages|components|lib|views)\//.test(f)) {
    return f.replace(/^\/+/, "");
  }
  return f;
}

/**
 * Resolves Vite/Next/Turbopack compiled stack frames (from React 19 `_debugStack`) back to
 * exact original TypeScript/TSX source `file:line:column` using inline or linked source maps!
 */
export async function resolveFindingSourceMaps(
  findings: Finding[],
  rootDir: string,
): Promise<void> {
  const uniqueUrls = new Set<string>();
  for (const f of findings) {
    if (f.where.source?.rawUrl) {
      uniqueUrls.add(f.where.source.rawUrl);
    }
  }
  const traceMapCache = new Map<string, TraceMap | null>();

  if (uniqueUrls.size > 0) {
    await Promise.all(
    Array.from(uniqueUrls).map(async (url) => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
        if (!res.ok) {
          traceMapCache.set(url, null);
          return;
        }
        const code = await res.text();
        // Match last //# sourceMappingURL=... comment
        const matches = Array.from(code.matchAll(/\/\/[#@]\s*sourceMappingURL=([^\s'"]+)/g));
        const mapRef = matches.length > 0 ? matches[matches.length - 1]![1]! : null;
        if (!mapRef) {
          traceMapCache.set(url, null);
          return;
        }

        let rawMapJson: string | null = null;
        if (mapRef.startsWith("data:")) {
          const b64Idx = mapRef.indexOf("base64,");
          if (b64Idx !== -1) {
            rawMapJson = Buffer.from(mapRef.slice(b64Idx + 7), "base64").toString("utf8");
          } else {
            const commaIdx = mapRef.indexOf(",");
            if (commaIdx !== -1) {
              rawMapJson = decodeURIComponent(mapRef.slice(commaIdx + 1));
            }
          }
        } else {
          const mapUrl = new URL(mapRef, url).toString();
          const mapRes = await fetch(mapUrl, { signal: AbortSignal.timeout(4000) });
          if (mapRes.ok) rawMapJson = await mapRes.text();
        }

        if (rawMapJson) {
          traceMapCache.set(url, new TraceMap(rawMapJson));
        } else {
          traceMapCache.set(url, null);
        }
      } catch {
        traceMapCache.set(url, null);
      }
    }),
  );
  }

  const { existsSync, readFileSync } = await import("node:fs");
  const fileLinesCache = new Map<string, string[] | null>();
  const readDiskLines = (relOrAbs: string): string[] | null => {
    const normRel = normalizeSourceFile(relOrAbs, rootDir);
    const absCandidate = path.isAbsolute(normRel) ? normRel : path.resolve(rootDir, normRel);
    if (fileLinesCache.has(absCandidate)) return fileLinesCache.get(absCandidate)!;
    if (!existsSync(absCandidate)) {
      fileLinesCache.set(absCandidate, null);
      return null;
    }
    try {
      const lines = readFileSync(absCandidate, "utf8").split(/\r?\n/);
      fileLinesCache.set(absCandidate, lines);
      return lines;
    } catch {
      fileLinesCache.set(absCandidate, null);
      return null;
    }
  };

  // Pass A: Solve constant per-file React 18 `_debugSource` preamble offset (e.g. Vite Refresh +19 lines)
  // directly against the real .tsx files on disk!
  const debugSourceByFile = new Map<string, Finding[]>();
  for (const f of findings) {
    const src = f.where.source;
    if (!src) continue;
    if (src.file) src.file = normalizeSourceFile(src.file, rootDir);
    if (src.fromDebugSource && src.file && src.line > 0) {
      const list = debugSourceByFile.get(src.file) ?? [];
      list.push(f);
      debugSourceByFile.set(src.file, list);
    }
  }

  for (const [file, group] of debugSourceByFile.entries()) {
    const fileLines = readDiskLines(file);
    if (!fileLines) continue;

    // Score candidate constant preamble shifts delta ∈ [0..30], preferring 0 on ties
    let bestDelta = 0;
    let bestScore = -1;
    for (let delta = 0; delta <= 30; delta++) {
      let score = 0;
      for (const f of group) {
        const candLine = f.where.source!.line - delta;
        if (candLine < 1 || candLine > fileLines.length) continue;
        const ltxt = fileLines[candLine - 1]!;
        const tag = f.where.tag;
        if (tag && ltxt.includes(`<${tag}`)) {
          score += 10;
          const snippet = (f.where.text ?? "").trim().slice(0, 14);
          if (snippet.length >= 3 && ltxt.includes(snippet)) score += 6;
          const firstClass = (f.where.classes ?? "").trim().split(/\s+/)[0];
          if (firstClass && firstClass.length >= 4 && ltxt.includes(firstClass)) score += 3;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestDelta = delta;
      }
    }

    if (bestDelta > 0 && bestScore >= 10) {
      for (const f of group) {
        if (f.where.source && f.where.source.line > bestDelta) {
          f.where.source.line -= bestDelta;
        }
      }
    }
  }

  for (const f of findings) {
    const src = f.where.source;
    if (!src) continue;
    delete src.fromDebugSource;
    if (!src.rawUrl || !src.line) {
      delete src.rawUrl;
      continue;
    }
    const tm = traceMapCache.get(src.rawUrl);
    if (tm) {
      try {
        const col0 = Math.max(0, (src.column ?? 1) - 1);
        const orig = originalPositionFor(tm, { line: src.line, column: col0 });
        if (orig && orig.line !== null) {
          if (orig.source) {
            // Resolve relative source-map paths (e.g. "DeploymentsView.tsx") against the served module URL
            // so directory prefixes like "src/views/" are preserved before normalizing!
            let resolvedSource = orig.source;
            if (!path.isAbsolute(resolvedSource) && !resolvedSource.includes("/")) {
              try {
                resolvedSource = new URL(resolvedSource, src.rawUrl).pathname.replace(/^\/+/, "");
              } catch {
                // keep orig.source
              }
            }
            src.file = normalizeSourceFile(resolvedSource, rootDir);
          }
          src.line = orig.line;
          if (orig.column !== null) src.column = orig.column + 1;
        }
      } catch {
        // Keep fallback position
      }
    }
    // Disk safeguard: if resolved line is out of bounds or doesn't contain <tag>, snap to exact JSX line on disk!
    if (src.file && src.line > 0) {
      const fileLines = readDiskLines(src.file);
      if (fileLines) {
        const tag = f.where.tag;
        const curLineText = fileLines[src.line - 1] ?? "";
        if (src.line > fileLines.length || !curLineText.includes(`<${tag}`)) {
          const snippet = (f.where.text ?? "").trim().slice(0, 14);
          let bestLine = -1;
          let bestDist = Infinity;
          for (let idx = Math.max(0, src.line - 25); idx < Math.min(fileLines.length, src.line + 25); idx++) {
            const ltxt = fileLines[idx]!;
            if (ltxt.includes(`<${tag}`)) {
              const scoreBoost = snippet && ltxt.includes(snippet) ? -100 : 0;
              const dist = Math.abs(idx + 1 - src.line) + scoreBoost;
              if (dist < bestDist) {
                bestDist = dist;
                bestLine = idx + 1;
              }
            }
          }
          if (bestLine > 0) src.line = bestLine;
        }
      }
    }
    delete src.rawUrl;
  }
}

/**
 * Builds a stable deduplication location key: uses `file:line` when a real source
 * location is present, and falls back to the DOM `selector` on production bundles
 * where source attribution is missing or `{ file: "unknown", line: 0 }`.
 */
export function sourceOrSelectorKey(
  source: { file?: string; line?: number } | undefined,
  selector: string,
): string {
  if (source?.file && source.file !== "unknown" && (source.line ?? 0) > 0) {
    return `${source.file}:${source.line}`;
  }
  return selector;
}
