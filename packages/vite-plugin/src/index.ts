import path from "node:path";
import ts from "typescript";
export { creakCompiler, type CreakVitePlugin } from "@creak/compiler";

export interface CreakVitePluginOptions {
  /** Workspace root used to compute clean relative `file:line:col` stamps. Defaults to Vite root. */
  rootDir?: string;
  /** Inject an interactive floating dev HUD pill to toggle stress copy, digit jitter, and collision outlines live. Defaults to false. */
  hud?: boolean;
}

interface TextInsertion {
  pos: number;
  text: string;
}

/**
 * Transforms TSX/JSX source in dev mode to:
 *  1. Stamp `data-creak-src="rel/path.tsx:line:col@ComponentName"` on intrinsic HTML JSX tags.
 *  2. Compile immediately preceding `{/* @creak-ignore ... *\/}` and `{/* @creak-expect ... *\/}`
 *     comments into `data-creak-ignore` / `data-creak-expect` attributes so live CDP probes and
 *     stale `@creak-expect` detection work with 100% precision on React 18 & 19.
 */
export function transformJsxForCreak(
  code: string,
  filePath: string,
  rootDir: string,
): { code: string; changed: boolean } {
  const sf = ts.createSourceFile(
    filePath,
    code,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith(".tsx") || filePath.endsWith(".jsx")
      ? ts.ScriptKind.TSX
      : ts.ScriptKind.TS,
  );

  const relFile = path.relative(rootDir, filePath).replace(/\\/g, "/");
  const lines = code.split(/\r?\n/);

  // Map target 1-indexed line -> collected inline ignore/expect raw bodies
  const ignoreByLine = new Map<number, string[]>();
  const expectByLine = new Map<number, string[]>();
  const directiveRe = /@creak-(ignore|expect)\b([^\n*/>]*)/g;

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i]!;
    directiveRe.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = directiveRe.exec(lineText)) !== null) {
      // Skip @creak-ignore-file (handled at file level by core resolver)
      if (lineText.slice(m.index).startsWith("@creak-ignore-file")) continue;
      const kind = m[1] as "ignore" | "expect";
      const body = (m[2] ?? "").replace(/\*\/\s*\}?/g, "").replace(/-->/g, "").trim();
      // Target the next non-blank, non-comment line
      let next = i + 1;
      while (next < lines.length) {
        const trimmed = lines[next]!.trim();
        if (
          trimmed.length === 0 ||
          trimmed.startsWith("//") ||
          trimmed.startsWith("{/*") ||
          trimmed.startsWith("/*") ||
          trimmed.startsWith("*")
        ) {
          next++;
        } else {
          break;
        }
      }
      const targetLine = next + 1;
      const map = kind === "ignore" ? ignoreByLine : expectByLine;
      const arr = map.get(targetLine) ?? [];
      arr.push(body || "*");
      map.set(targetLine, arr);
    }
  }

  const insertions: TextInsertion[] = [];
  const componentStack: string[] = [];

  const escapeAttr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

  const getAttrNames = (attrs: ts.JsxAttributes): Set<string> => {
    const names = new Set<string>();
    for (const prop of attrs.properties) {
      if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name)) {
        names.add(prop.name.text);
      }
    }
    return names;
  };

  const maybeStampTag = (tagName: ts.JsxTagNameExpression, attrs: ts.JsxAttributes, nodeStart: number) => {
    if (!ts.isIdentifier(tagName)) return;
    const name = tagName.text;
    // Only stamp intrinsic HTML elements (lowercase tags, skipping Fragment/custom components)
    if (!/^[a-z][a-z0-9-]*$/.test(name)) return;

    const existing = getAttrNames(attrs);
    const lc = sf.getLineAndCharacterOfPosition(nodeStart);
    const lineNum = lc.line + 1;
    const colNum = lc.character + 1;
    const currentComp = componentStack[componentStack.length - 1];

    const parts: string[] = [];
    if (!existing.has("data-creak-src")) {
      const stamp = currentComp
        ? `${relFile}:${lineNum}:${colNum}@${currentComp}`
        : `${relFile}:${lineNum}:${colNum}`;
      parts.push(` data-creak-src="${escapeAttr(stamp)}"`);
    }

    const ignores = ignoreByLine.get(lineNum);
    if (ignores && ignores.length > 0 && !existing.has("data-creak-ignore")) {
      parts.push(` data-creak-ignore="${escapeAttr(ignores.join(", "))}"`);
    }

    const expects = expectByLine.get(lineNum);
    if (expects && expects.length > 0 && !existing.has("data-creak-expect")) {
      parts.push(` data-creak-expect="${escapeAttr(expects.join(", "))}"`);
    }

    if (parts.length > 0) {
      insertions.push({ pos: tagName.getEnd(), text: parts.join("") });
    }
  };

  const visit = (node: ts.Node) => {
    let pushedComp = false;

    if (ts.isFunctionDeclaration(node) && node.name && /^[A-Z]/.test(node.name.text)) {
      componentStack.push(node.name.text);
      pushedComp = true;
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      /^[A-Z]/.test(node.name.text) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      componentStack.push(node.name.text);
      pushedComp = true;
    }

    if (ts.isJsxOpeningElement(node)) {
      maybeStampTag(node.tagName, node.attributes, node.getStart(sf));
    } else if (ts.isJsxSelfClosingElement(node)) {
      maybeStampTag(node.tagName, node.attributes, node.getStart(sf));
    }

    ts.forEachChild(node, visit);

    if (pushedComp) {
      componentStack.pop();
    }
  };

  visit(sf);

  if (insertions.length === 0) {
    return { code, changed: false };
  }

  // Apply insertions from end to start so offsets stay exact
  insertions.sort((a, b) => b.pos - a.pos);
  let out = code;
  for (const ins of insertions) {
    out = out.slice(0, ins.pos) + ins.text + out.slice(ins.pos);
  }
  return { code: out, changed: true };
}

const DEV_HUD_SCRIPT = `
(() => {
  if (window.__creakHudMounted || typeof document === "undefined") return;
  window.__creakHudMounted = true;

  const origText = new Map();
  let stressed = false;
  let jitterTimer = null;
  let outlines = false;

  const host = document.createElement("div");
  host.id = "__creak-dev-hud";
  host.setAttribute("data-creak-ignore", "*");
  host.style.cssText = "position:fixed;bottom:14px;right:14px;z-index:2147483646;font:600 12px/1.3 -apple-system,BlinkMacSystemFont,Inter,sans-serif;";

  const panel = document.createElement("div");
  panel.style.cssText = "display:flex;align-items:center;gap:6px;background:rgba(15,15,18,0.92);color:#fafafa;border:1px solid rgba(255,255,255,0.14);border-radius:999px;padding:5px 8px;box-shadow:0 10px 28px rgba(0,0,0,0.35);backdrop-filter:blur(10px);";

  const badge = document.createElement("span");
  badge.textContent = "creak";
  badge.style.cssText = "background:linear-gradient(135deg,#f97316,#ec4899);color:#fff;padding:2px 7px;border-radius:999px;font-weight:800;letter-spacing:-0.02em;";
  panel.appendChild(badge);

  const makeBtn = (label, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.style.cssText = "background:transparent;color:#d4d4d8;border:1px solid rgba(255,255,255,0.12);border-radius:999px;padding:3px 9px;cursor:pointer;font:inherit;";
    b.onclick = () => {
      const active = onClick();
      b.style.background = active ? "#f97316" : "transparent";
      b.style.color = active ? "#fff" : "#d4d4d8";
    };
    panel.appendChild(b);
    return b;
  };

  makeBtn("Stress Copy", () => {
    stressed = !stressed;
    if (stressed) {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        if (!n.parentElement || n.parentElement.closest("#__creak-dev-hud, script, style, svg")) continue;
        const t = (n.textContent || "").trim();
        if (t.length < 4 || t.length > 60) continue;
        if (t.includes("@") || t.split(" ").length >= 2) {
          origText.set(n, n.textContent);
          n.textContent = t.includes("@")
            ? "bartholomew.van.der.bergen.longname@enterprise-subdomain.example.com"
            : t + " — Extended Worst-Case Enterprise Label Overflow Check";
        }
      }
    } else {
      for (const [n, prev] of origText.entries()) n.textContent = prev;
      origText.clear();
    }
    return stressed;
  });

  makeBtn("Digit Jitter", () => {
    if (jitterTimer) {
      clearInterval(jitterTimer);
      jitterTimer = null;
      for (const [n, prev] of origText.entries()) n.textContent = prev;
      origText.clear();
      return false;
    }
    const nodes = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (!n.parentElement || n.parentElement.closest("#__creak-dev-hud, script, style")) continue;
      const t = (n.textContent || "").trim();
      if (t.length <= 24 && /\\d{2}/.test(t) && /[$€£%.:]/.test(t)) {
        origText.set(n, n.textContent);
        nodes.push([n, n.textContent]);
      }
    }
    let flip = false;
    jitterTimer = setInterval(() => {
      flip = !flip;
      for (const [node, orig] of nodes) {
        node.textContent = orig.replace(/\\d/g, flip ? "8" : "1");
      }
    }, 450);
    return true;
  });

  makeBtn("Clip & Collide", () => {
    outlines = !outlines;
    document.getElementById("__creak-hud-overlay")?.remove();
    if (!outlines) return false;
    const ov = document.createElement("div");
    ov.id = "__creak-hud-overlay";
    ov.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483645;";
    for (const el of document.querySelectorAll("p, span, a, button, h1, h2, h3, div")) {
      if (el.closest("#__creak-dev-hud")) continue;
      const cs = getComputedStyle(el);
      if ((cs.overflowX === "hidden" || cs.overflowY === "hidden") && cs.textOverflow !== "ellipsis") {
        if (el.scrollWidth > el.clientWidth + 4 || el.scrollHeight > el.clientHeight + 4) {
          const r = el.getBoundingClientRect();
          if (r.width > 10 && r.height > 10) {
            const box = document.createElement("div");
            box.style.cssText = "position:fixed;left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;border:2px solid #ef4444;background:rgba(239,68,68,0.12);border-radius:4px;";
            ov.appendChild(box);
          }
        }
      }
    }
    document.body.appendChild(ov);
    return true;
  });

  host.appendChild(panel);
  document.body.appendChild(host);
})();
`;

/**
 * Vite plugin that instruments JSX in dev mode (`apply: "serve"`) with exact `data-creak-src`
 * locations, compiled `@creak-ignore` / `@creak-expect` attributes, and optional live Dev HUD.
 * Zero production overhead.
 */
export function creakVitePlugin(options: CreakVitePluginOptions = {}) {
  let resolvedRoot = options.rootDir ?? process.cwd();

  return {
    name: "creak-source-stamp",
    enforce: "pre" as const,
    apply: "serve" as const,
    configResolved(config: { root: string }) {
      if (!options.rootDir) {
        resolvedRoot = config.root;
      }
    },
    transformIndexHtml(html: string) {
      if (!options.hud) return html;
      return html.replace("</body>", `<script type="module">${DEV_HUD_SCRIPT}</script></body>`);
    },
    transform(code: string, id: string) {
      const cleanId = id.split("?")[0] ?? id;
      if (cleanId.includes("node_modules")) return null;
      if (!cleanId.endsWith(".tsx") && !cleanId.endsWith(".jsx")) return null;

      const res = transformJsxForCreak(code, cleanId, resolvedRoot);
      if (!res.changed) return null;
      return { code: res.code, map: null };
    },
  };
}

export default creakVitePlugin;
