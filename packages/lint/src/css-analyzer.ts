import type { Finding, RuleId } from "@creak/core";

function hashStr(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/**
 * Sub-second static CSS / CSS Modules analyzer (Tier 3):
 *  - layout-animation: `transition: all` or layout-property transitions (`width`, `height`, `top`, `left`, `margin`, `padding`)
 *  - viewport-100vh: `100vh` without `100dvh` / `100svh` fallback
 *  - touch-hover (opt-in): `:hover` selector blocks outside `@media (hover: hover)`
 */
export function analyzeCssFile(
  code: string,
  relFile: string,
  enabledRules: Set<RuleId>,
): Finding[] {
  const findings: Finding[] = [];
  const lines = code.split(/\r?\n/);

  let mediaDepth = 0;
  let inHoverMedia = false;
  let inDesktopMedia = false;
  let braceDepth = 0;
  let hoverMediaDepth = -1;
  let desktopMediaDepth = -1;
  let currentSelector = "";

  for (let i = 0; i < lines.length; i++) {
    const origRaw = lines[i]!;
    const lineNum = i + 1;
    const raw = origRaw.replace(/\/\*[\s\S]*?\*\//g, "");
    const trimmed = raw.trim();

    if (!trimmed || trimmed.startsWith("/*") || (/^\*(?:\s|$)/.test(trimmed) && !trimmed.includes("{"))) continue;

    if (trimmed.includes("{") && !trimmed.startsWith("@")) {
      currentSelector = trimmed.split("{")[0]!.trim();
    }

    if (/@media\b/i.test(trimmed) && /hover\s*:\s*hover/i.test(trimmed)) {
      inHoverMedia = true;
      hoverMediaDepth = braceDepth;
      mediaDepth++;
    }
    const minWidthMatch = trimmed.match(/@media\b[^{]*min-width\s*:\s*([\d.]+)\s*(px|rem|em)/i);
    if (minWidthMatch) {
      const val = Number(minWidthMatch[1]);
      const px = minWidthMatch[2]!.toLowerCase() === "px" ? val : val * 16;
      if (px >= 600) {
        inDesktopMedia = true;
        desktopMediaDepth = braceDepth;
      }
    }

    const opens = (raw.match(/\{/g) || []).length;
    const closes = (raw.match(/\}/g) || []).length;

    // 0. mobile-input-zoom in CSS rules targeting input/textarea (skip <select> & desktop @media (min-width >= 600px))
    if (
      enabledRules.has("mobile-input-zoom") &&
      !inDesktopMedia &&
      /(?:^|[\s,>+~])(input|textarea)(?=[\s,.:#\[{]|$)/i.test(currentSelector) &&
      !/@media\b/i.test(currentSelector)
    ) {
      const fsMatch = raw.match(/\bfont-size\s*:\s*([\d.]+)\s*(px|rem)\b/i);
      if (fsMatch) {
        const val = Number(fsMatch[1]);
        const px = fsMatch[2]!.toLowerCase() === "rem" ? val * 16 : val;
        if (px > 0 && px < 16) {
          const hash = hashStr(`mobile-input-zoom:${relFile}:${lineNum}:${px}`);
          findings.push({
            id: `mobile-input-zoom:${relFile}:${lineNum}:${hash}`,
            rule: "mobile-input-zoom",
            severity: "warn",
            confidence: "static",
            conditions: ["static", "mobile", "touch"],
            trigger: `static CSS pass @ ${relFile}:${lineNum}`,
            where: {
              selector: currentSelector.slice(0, 60),
              tag: "css",
              source: { file: relFile, line: lineNum },
            },
            instances: 1,
            symptom: `Form control rule "${currentSelector.slice(0, 48)}" sets font-size: ${px}px (<16px), triggering iOS Safari auto-zoom on mobile.`,
            cause: "Mobile form control text size below 16px causes Safari to zoom the viewport on focus.",
            evidence: { selector: currentSelector, fontSizePx: px },
            fix: {
              verified: false,
              hint: "Use font-size: 16px on mobile (and optionally shrink inside @media (min-width: 640px)).",
            },
          });
        }
      }
    }

    // 1. layout-animation
    if (enabledRules.has("layout-animation")) {
      const transMatch = raw.match(/\btransition(?:-property)?\s*:\s*([^;]+)/i);
      if (transMatch) {
        const val = transMatch[1]!.toLowerCase();
        const isAll = /(?:^|[\s,])all(?=[\s,;\d]|$)/.test(val);
        const badProp = val.match(/(?:^|[\s,])(width|height|top|left|right|bottom|margin|padding|font-size)(?=[\s,;\d]|$)/);
        if (isAll || badProp) {
          const propName = isAll ? "all" : badProp![1]!;
          const hash = hashStr(`layout-animation:${relFile}:${lineNum}:${propName}`);
          findings.push({
            id: `layout-animation:${relFile}:${lineNum}:${hash}`,
            rule: "layout-animation",
            severity: "warn",
            confidence: "static",
            conditions: ["static", "motion"],
            trigger: `static CSS pass @ ${relFile}:${lineNum}`,
            where: {
              selector: relFile,
              tag: "css",
              source: { file: relFile, line: lineNum },
            },
            instances: 1,
            symptom: isAll
              ? `CSS rule uses "transition: all" (${trimmed}).`
              : `CSS rule transitions layout property "${propName}" (${trimmed}).`,
            cause: "Animating layout properties forces main-thread reflow on every frame.",
            evidence: { declaration: trimmed, property: propName },
            fix: {
              verified: false,
              hint: isAll
                ? "Transition specific compositor-friendly properties (color, background-color, opacity, transform)."
                : `Animate transform/opacity instead of ${propName}.`,
            },
          });
        }
      }
    }

    // 2. viewport-100vh (parse individual {...} rule blocks whenever a line contains multiple CSS rules!)
    if (enabledRules.has("viewport-100vh") && /\b100vh\b/i.test(raw)) {
      const isMultiBlockLine = (raw.match(/\{/g) || []).length >= 2 && raw.includes("}");
      if (isMultiBlockLine) {
        const blockRe = /([^{}@;][^{}]*?)\{([^{}]*)\}/g;
        let bm: RegExpExecArray | null;
        while ((bm = blockRe.exec(raw)) !== null) {
          const sel = bm[1]!.trim();
          const body = bm[2]!;
          if (/\b100vh\b/i.test(body) && !/\b100[ds]vh\b/i.test(body)) {
            const snippet = `${sel} { ${body.trim()} }`.slice(0, 120);
            const hash = hashStr(`viewport-100vh:${relFile}:${lineNum}:${sel}`);
            findings.push({
              id: `viewport-100vh:${relFile}:${lineNum}:${hash}`,
              rule: "viewport-100vh",
              severity: "warn",
              confidence: "static",
              conditions: ["static", "mobile", "viewport"],
              trigger: `static CSS pass @ ${relFile}:${lineNum}`,
              where: {
                selector: sel || relFile,
                tag: "css",
                source: { file: relFile, line: lineNum },
              },
              instances: 1,
              symptom: `Uses 100vh without a 100dvh/100svh fallback (${snippet}).`,
              cause: "Mobile Safari/Chrome dynamic toolbars make 100vh taller than the visible viewport.",
              evidence: { declaration: snippet },
              fix: {
                verified: false,
                hint: "Use 100dvh (or add a 100dvh override right after 100vh).",
              },
            });
          }
        }
      } else if (!/\b100[ds]vh\b/i.test(raw)) {
        // Check neighboring 2 lines for a 100dvh/100svh progressive enhancement fallback
        const windowText = [lines[i - 1] ?? "", raw, lines[i + 1] ?? "", lines[i + 2] ?? ""].join("\n");
        if (!/\b100[ds]vh\b/i.test(windowText)) {
          const hash = hashStr(`viewport-100vh:${relFile}:${lineNum}`);
          findings.push({
            id: `viewport-100vh:${relFile}:${lineNum}:${hash}`,
            rule: "viewport-100vh",
            severity: "warn",
            confidence: "static",
            conditions: ["static", "mobile", "viewport"],
            trigger: `static CSS pass @ ${relFile}:${lineNum}`,
            where: {
              selector: relFile,
              tag: "css",
              source: { file: relFile, line: lineNum },
            },
            instances: 1,
            symptom: `Uses 100vh without a 100dvh/100svh fallback (${trimmed.slice(0, 120)}).`,
            cause: "Mobile Safari/Chrome dynamic toolbars make 100vh taller than the visible viewport.",
            evidence: { declaration: trimmed.slice(0, 120) },
            fix: {
              verified: false,
              hint: "Use 100dvh (or add a 100dvh override right after 100vh).",
            },
          });
        }
      }
    }

    // 3. touch-hover (opt-in) — skip Tailwind @apply directives where dark:hover: utility classes appear
    if (
      enabledRules.has("touch-hover") &&
      !inHoverMedia &&
      !trimmed.startsWith("@apply") &&
      trimmed.includes("{") &&
      /(?:^|[\s,>+~.#\w\-\]])\:hover(?![\w-])/.test(trimmed.split("{")[0]!)
    ) {
      const sel = trimmed.split("{")[0]!.trim();
      const hash = hashStr(`touch-hover:${relFile}:${lineNum}:${sel}`);
      findings.push({
        id: `touch-hover:${relFile}:${lineNum}:${hash}`,
        rule: "touch-hover",
        severity: "warn",
        confidence: "static",
        conditions: ["static", "mobile", "touch", "hover"],
        trigger: `static CSS pass @ ${relFile}:${lineNum}`,
        where: {
          selector: sel,
          tag: "css",
          source: { file: relFile, line: lineNum },
        },
        instances: 1,
        symptom: `:hover selector "${sel.slice(0, 60)}" is outside @media (hover: hover).`,
        cause: "Unwrapped :hover styles can stick after tapping on touch devices.",
        evidence: { selector: sel },
        fix: {
          verified: false,
          hint: "Wrap in @media (hover: hover) and (pointer: fine) { ... }.",
        },
      });
    }

    braceDepth += opens - closes;
    if (inHoverMedia && braceDepth <= hoverMediaDepth) {
      inHoverMedia = false;
      hoverMediaDepth = -1;
      mediaDepth = Math.max(0, mediaDepth - 1);
    }
    if (inDesktopMedia && braceDepth <= desktopMediaDepth) {
      inDesktopMedia = false;
      desktopMediaDepth = -1;
    }
  }

  return findings;
}
