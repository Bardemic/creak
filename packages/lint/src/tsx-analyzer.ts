import {
  apcaContrast,
  formatHex,
  requiredContrastThresholds,
  suggestContrastingTextHex,
  wcagContrastRatio,
  type Finding,
  type RGBA,
  type RuleId,
} from "@creak/core";
import ts from "typescript";
import { resolveTailwindColor } from "./tailwind-colors.ts";

function hashStr(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function extractClassBranches(attrs: ts.JsxAttributes): string[][] {
  const expandExpr = (expr: ts.Expression): string[][] => {
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
      return [expr.text.split(/\s+/).filter(Boolean)];
    }
    if (ts.isTemplateExpression(expr)) {
      let branches: string[][] = [expr.head.text.split(/\s+/).filter(Boolean)];
      for (const span of expr.templateSpans) {
        const sub = expandExpr(span.expression);
        const tail = span.literal.text.split(/\s+/).filter(Boolean);
        const next: string[][] = [];
        for (const b of branches) {
          for (const s of sub) {
            next.push([...b, ...s, ...tail]);
            if (next.length >= 8) break;
          }
          if (next.length >= 8) break;
        }
        branches = next;
      }
      return branches;
    }
    if (ts.isConditionalExpression(expr)) {
      return [...expandExpr(expr.whenTrue), ...expandExpr(expr.whenFalse)].slice(0, 8);
    }
    if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      return [[], ...expandExpr(expr.right)].slice(0, 8);
    }
    if (ts.isCallExpression(expr)) {
      let branches: string[][] = [[]];
      for (const arg of expr.arguments) {
        if (!ts.isExpression(arg)) continue;
        const sub = expandExpr(arg);
        const next: string[][] = [];
        for (const b of branches) {
          for (const s of sub) {
            next.push([...b, ...s]);
            if (next.length >= 8) break;
          }
          if (next.length >= 8) break;
        }
        branches = next;
      }
      return branches;
    }
    return [[]];
  };

  for (const prop of attrs.properties) {
    if (!ts.isJsxAttribute(prop) || !ts.isIdentifier(prop.name)) continue;
    if (prop.name.text !== "className" && prop.name.text !== "class") continue;
    if (!prop.initializer) continue;
    if (ts.isStringLiteral(prop.initializer)) {
      return [prop.initializer.text.split(/\s+/).filter(Boolean)];
    }
    if (ts.isJsxExpression(prop.initializer) && prop.initializer.expression) {
      return expandExpr(prop.initializer.expression);
    }
  }
  return [[]];
}

function extractClassTokens(attrs: ts.JsxAttributes): string[] {
  const seen = new Set<string>();
  for (const branch of extractClassBranches(attrs)) {
    for (const tok of branch) seen.add(tok);
  }
  return Array.from(seen);
}

function getPropNames(attrs: ts.JsxAttributes): Set<string> {
  const set = new Set<string>();
  for (const prop of attrs.properties) {
    if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name)) {
      set.add(prop.name.text);
    }
  }
  return set;
}

function getStringProp(attrs: ts.JsxAttributes, name: string): string | undefined {
  for (const prop of attrs.properties) {
    if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name) && prop.name.text === name) {
      if (prop.initializer && ts.isStringLiteral(prop.initializer)) {
        return prop.initializer.text;
      }
    }
  }
  return undefined;
}

export interface StaticAnalyzeOptions {
  enabledRules: Set<RuleId>;
  strictA11y?: boolean;
}

interface AncestorFrame {
  tag: string;
  classes: string[];
  line: number;
}

/**
 * Sub-second TypeScript + Tailwind static JSX craft analyzer (Tier 3).
 */
export function analyzeTsxFile(
  code: string,
  relFile: string,
  opts: StaticAnalyzeOptions,
): Finding[] {
  const sf = ts.createSourceFile(relFile, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const findings: Finding[] = [];
  const componentStack: string[] = [];
  const jsxStack: AncestorFrame[] = [];

  const emit = (
    rule: RuleId,
    line: number,
    col: number,
    tag: string,
    classes: string[],
    conditions: string[],
    symptom: string,
    cause: string,
    hint: string,
    evidence: Record<string, string | number | boolean | null | undefined>,
    severity: "error" | "warn" = "error",
  ) => {
    if (!opts.enabledRules.has(rule)) return;
    const comp = componentStack[componentStack.length - 1];
    const hash = hashStr(`${rule}|${relFile}|${line}|${conditions.join(",")}`);
    findings.push({
      id: `${rule}:${relFile}:${line}@${conditions.join("+")}:${hash}`,
      rule,
      severity,
      confidence: "static",
      conditions: ["static", ...conditions],
      trigger: `static JSX/Tailwind pass @ ${relFile}:${line}`,
      where: {
        selector: `<${tag}>`,
        tag,
        classes: classes.join(" ").slice(0, 140) || undefined,
        source: { file: relFile, line, column: col, component: comp },
      },
      instances: 1,
      symptom,
      cause,
      evidence,
      fix: { verified: false, hint },
    });
  };

  const inspectElement = (
    tagName: ts.JsxTagNameExpression,
    attrs: ts.JsxAttributes,
    nodeStart: number,
  ): AncestorFrame | null => {
    if (!ts.isIdentifier(tagName)) return null;
    const tag = tagName.text;
    const lc = sf.getLineAndCharacterOfPosition(nodeStart);
    const line = lc.line + 1;
    const col = lc.character + 1;
    const classBranches = extractClassBranches(attrs);
    const classes = extractClassTokens(attrs);
    const propNames = getPropNames(attrs);

    // ------------------------------------------------------------------
    // 1. Static Tailwind contrast (rest, hover, focus, dark-mode leaks, & placeholder — per branch!)
    // ------------------------------------------------------------------
    if (opts.enabledRules.has("state-contrast") && classes.length >= 2) {
      let emittedRest = false;
      let emittedHover = false;
      let emittedFocus = false;
      let emittedDarkFocus = false;
      let emittedDarkHover = false;
      let emittedPlaceholder = false;
      const isTextColor = (tok: string) =>
        !/^(xs|sm|base|lg|xl|\dxl|left|center|right|justify|wrap|nowrap|balance|pretty|ellipsis|clip)$/.test(tok);

      for (const branch of classBranches) {
        let restBgToken: string | null = null;
        let restTextToken: string | null = null;
        let hoverBgToken: string | null = null;
        let hoverTextToken: string | null = null;
        let focusBgToken: string | null = null;
        let focusTextToken: string | null = null;
        let darkBgToken: string | null = null;
        let darkTextToken: string | null = null;
        let darkHoverBgToken: string | null = null;
        let darkHoverTextToken: string | null = null;
        let darkFocusBgToken: string | null = null;
        let darkFocusTextToken: string | null = null;
        let phTextToken: string | null = null;
        let darkPhTextToken: string | null = null;

        for (const cls of branch) {
          if (cls.startsWith("bg-")) restBgToken = cls.slice(3);
          else if (cls.startsWith("text-") && isTextColor(cls.slice(5))) restTextToken = cls.slice(5);
          else if (cls.startsWith("hover:bg-")) hoverBgToken = cls.slice(9);
          else if (cls.startsWith("hover:text-") && isTextColor(cls.slice(11))) hoverTextToken = cls.slice(11);
          else if (cls.startsWith("focus:bg-")) focusBgToken = cls.slice(9);
          else if (cls.startsWith("focus:text-") && isTextColor(cls.slice(11))) focusTextToken = cls.slice(11);
          else if (cls.startsWith("dark:bg-")) darkBgToken = cls.slice(8);
          else if (cls.startsWith("dark:text-") && isTextColor(cls.slice(10))) darkTextToken = cls.slice(10);
          else if (cls.startsWith("dark:hover:bg-")) darkHoverBgToken = cls.slice(14);
          else if (cls.startsWith("dark:hover:text-") && isTextColor(cls.slice(16))) darkHoverTextToken = cls.slice(16);
          else if (cls.startsWith("dark:focus:bg-")) darkFocusBgToken = cls.slice(14);
          else if (cls.startsWith("dark:focus:text-") && isTextColor(cls.slice(16))) darkFocusTextToken = cls.slice(16);
          else if (cls.startsWith("placeholder:text-") && isTextColor(cls.slice(17))) phTextToken = cls.slice(17);
          else if (cls.startsWith("dark:placeholder:text-") && isTextColor(cls.slice(22))) darkPhTextToken = cls.slice(22);
        }

        const restBg = restBgToken ? resolveTailwindColor(restBgToken) : null;
        const restText = restTextToken ? resolveTailwindColor(restTextToken) : null;
        const hoverBg = hoverBgToken ? resolveTailwindColor(hoverBgToken) : null;
        const hoverText = hoverTextToken ? resolveTailwindColor(hoverTextToken) : restText;
        const focusBg = focusBgToken ? resolveTailwindColor(focusBgToken) : null;
        const focusText = focusTextToken ? resolveTailwindColor(focusTextToken) : restText;

        const darkBg = darkBgToken ? resolveTailwindColor(darkBgToken) : null;
        const darkText = darkTextToken ? resolveTailwindColor(darkTextToken) : null;
        const effDarkHoverBgToken = darkHoverBgToken ?? hoverBgToken;
        const effDarkHoverBg = effDarkHoverBgToken ? resolveTailwindColor(effDarkHoverBgToken) : null;
        const effDarkHoverText = darkHoverTextToken
          ? resolveTailwindColor(darkHoverTextToken)
          : hoverTextToken
            ? resolveTailwindColor(hoverTextToken)
            : darkText;
        const effDarkFocusBgToken = darkFocusBgToken ?? focusBgToken;
        const effDarkFocusBg = effDarkFocusBgToken ? resolveTailwindColor(effDarkFocusBgToken) : null;
        const effDarkFocusText = darkFocusTextToken
          ? resolveTailwindColor(darkFocusTextToken)
          : focusTextToken
            ? resolveTailwindColor(focusTextToken)
            : darkText;

        const thresholds = requiredContrastThresholds({
          fontSizePx: branch.includes("text-2xl") || branch.includes("text-3xl") ? 24 : 14,
          fontWeight: branch.includes("font-bold") || branch.includes("font-semibold") ? 600 : 400,
          strictA11y: opts.strictA11y,
        });
        const failsThreshold = (lcVal: number, wcag: number) =>
          opts.strictA11y
            ? wcag < thresholds.minWcag || lcVal < thresholds.minApcaLc
            : wcag < 3.0 || (lcVal < thresholds.minApcaLc && wcag < thresholds.minWcag);

        if (!emittedRest && restBg && restText && restBg.a >= 0.85 && restText.a >= 0.85) {
          const lcVal = Math.abs(apcaContrast(restText, restBg));
          const wcag = wcagContrastRatio(restText, restBg);
          if (failsThreshold(lcVal, wcag)) {
            emittedRest = true;
            const suggested = suggestContrastingTextHex(restBg);
            emit(
              "state-contrast",
              line,
              col,
              tag,
              branch,
              ["rest", "light"],
              `Static Tailwind classes bg-${restBgToken} + text-${restTextToken} have low contrast (APCA Lc ${lcVal.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1).`,
              `Foreground ${formatHex(restText)} over ${formatHex(restBg)} does not separate perceptually.`,
              `Switch text color to a higher-contrast token (e.g. text-[${suggested}]).`,
              { bg: `bg-${restBgToken}`, text: `text-${restTextToken}`, apcaLc: Number(lcVal.toFixed(1)), wcag: Number(wcag.toFixed(2)) },
              "error",
            );
          }
        }

        if (!emittedHover && hoverBg && hoverText && hoverBg.a >= 0.85 && hoverText.a >= 0.85) {
          const lcVal = Math.abs(apcaContrast(hoverText, hoverBg));
          const wcag = wcagContrastRatio(hoverText, hoverBg);
          if (failsThreshold(lcVal, wcag)) {
            emittedHover = true;
            const suggested = suggestContrastingTextHex(hoverBg);
            emit(
              "state-contrast",
              line,
              col,
              tag,
              branch,
              ["hover", "light"],
              `Hover classes hover:bg-${hoverBgToken} with ${hoverTextToken ? `hover:text-${hoverTextToken}` : `inherited text-${restTextToken}`} become unreadable on :hover (APCA Lc ${lcVal.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1).`,
              `Hover background shifts to ${formatHex(hoverBg)} without updating text color from ${formatHex(hoverText)}.`,
              `Add hover:text-[${suggested}] (e.g. ${suggested === "#18181b" ? "hover:text-zinc-900" : "hover:text-white"}).`,
              { hoverBg: `hover:bg-${hoverBgToken}`, hoverText: formatHex(hoverText), apcaLc: Number(lcVal.toFixed(1)), wcag: Number(wcag.toFixed(2)) },
              "error",
            );
          }
        }

        if (!emittedFocus && focusBg && focusText && focusBg.a >= 0.85 && focusText.a >= 0.85) {
          const lcVal = Math.abs(apcaContrast(focusText, focusBg));
          const wcag = wcagContrastRatio(focusText, focusBg);
          if (failsThreshold(lcVal, wcag)) {
            emittedFocus = true;
            const suggested = suggestContrastingTextHex(focusBg);
            emit(
              "state-contrast",
              line,
              col,
              tag,
              branch,
              ["focus", "light"],
              `Focus classes focus:bg-${focusBgToken} with ${focusTextToken ? `focus:text-${focusTextToken}` : `inherited text-${restTextToken}`} become unreadable on :focus (APCA Lc ${lcVal.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1).`,
              `Focus background shifts to ${formatHex(focusBg)} without matching text contrast from ${formatHex(focusText)}.`,
              `Add focus:text-[${suggested}] or adjust focus:bg-*.`,
              { focusBg: `focus:bg-${focusBgToken}`, focusText: formatHex(focusText), apcaLc: Number(lcVal.toFixed(1)), wcag: Number(wcag.toFixed(2)) },
              "error",
            );
          }
        }

        // Dark-mode focus leak (e.g. focus:bg-white + dark:text-slate-100 without dark:focus:bg-*)
        if (!emittedDarkFocus && (darkBgToken || darkTextToken) && effDarkFocusBg && effDarkFocusText && effDarkFocusBg.a >= 0.85 && effDarkFocusText.a >= 0.85) {
          const lcVal = Math.abs(apcaContrast(effDarkFocusText, effDarkFocusBg));
          const wcag = wcagContrastRatio(effDarkFocusText, effDarkFocusBg);
          if (failsThreshold(lcVal, wcag)) {
            emittedDarkFocus = true;
            emit(
              "state-contrast",
              line,
              col,
              tag,
              branch,
              ["focus", "dark"],
              `Dark-mode focus background ${darkFocusBgToken ? `dark:focus:bg-${darkFocusBgToken}` : `inherited focus:bg-${focusBgToken}`} with ${darkFocusTextToken ? `dark:focus:text-${darkFocusTextToken}` : `dark:text-${darkTextToken}`} becomes unreadable (APCA Lc ${lcVal.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1).`,
              `Light focus:bg-${focusBgToken} leaks into dark mode over ${formatHex(effDarkFocusText)} text without a dark:focus:bg-* override.`,
              `Add a dark focus background such as dark:focus:bg-slate-900.`,
              { darkFocusBg: formatHex(effDarkFocusBg), darkFocusText: formatHex(effDarkFocusText), apcaLc: Number(lcVal.toFixed(1)), wcag: Number(wcag.toFixed(2)) },
              "error",
            );
          }
        }

        // Dark-mode hover leak (e.g. hover:bg-white + dark:text-slate-100 without dark:hover:bg-*)
        if (!emittedDarkHover && (darkBgToken || darkTextToken) && effDarkHoverBg && effDarkHoverText && effDarkHoverBg.a >= 0.85 && effDarkHoverText.a >= 0.85) {
          const lcVal = Math.abs(apcaContrast(effDarkHoverText, effDarkHoverBg));
          const wcag = wcagContrastRatio(effDarkHoverText, effDarkHoverBg);
          if (failsThreshold(lcVal, wcag)) {
            emittedDarkHover = true;
            emit(
              "state-contrast",
              line,
              col,
              tag,
              branch,
              ["hover", "dark"],
              `Dark-mode hover background ${darkHoverBgToken ? `dark:hover:bg-${darkHoverBgToken}` : `inherited hover:bg-${hoverBgToken}`} with ${darkHoverTextToken ? `dark:hover:text-${darkHoverTextToken}` : `dark:text-${darkTextToken}`} becomes unreadable (APCA Lc ${lcVal.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1).`,
              `Light hover:bg-${hoverBgToken} leaks into dark mode over ${formatHex(effDarkHoverText)} text without a dark:hover:bg-* override.`,
              `Add a dark hover background such as dark:hover:bg-slate-800.`,
              { darkHoverBg: formatHex(effDarkHoverBg), darkHoverText: formatHex(effDarkHoverText), apcaLc: Number(lcVal.toFixed(1)), wcag: Number(wcag.toFixed(2)) },
              "error",
            );
          }
        }

        // Static Tailwind placeholder contrast (light & dark, rest & focus)
        if (!emittedPlaceholder) {
          const phMinWcag = opts.strictA11y ? 4.5 : 3.0;
          const phMinLc = opts.strictA11y ? 45 : 35;
          const phPairs: Array<{ scheme: "light" | "dark"; phTok: string; fg: RGBA | null; bg: RGBA | null }> = [];
          if (phTextToken) {
            const phFg = resolveTailwindColor(phTextToken);
            if (restBg) phPairs.push({ scheme: "light", phTok: phTextToken, fg: phFg, bg: restBg });
            if (focusBg) phPairs.push({ scheme: "light", phTok: phTextToken, fg: phFg, bg: focusBg });
          }
          const effDarkPhToken = darkPhTextToken ?? phTextToken;
          if (effDarkPhToken && (darkBgToken || darkFocusBgToken || darkPhTextToken)) {
            const effDarkPhFg = resolveTailwindColor(effDarkPhToken);
            if (darkBg) phPairs.push({ scheme: "dark", phTok: effDarkPhToken, fg: effDarkPhFg, bg: darkBg });
            if (effDarkFocusBg) phPairs.push({ scheme: "dark", phTok: effDarkPhToken, fg: effDarkPhFg, bg: effDarkFocusBg });
          }
          for (const p of phPairs) {
            if (!p.fg || !p.bg || p.fg.a < 0.85 || p.bg.a < 0.85) continue;
            const lcVal = Math.abs(apcaContrast(p.fg, p.bg));
            const wcag = wcagContrastRatio(p.fg, p.bg);
            const phFailed = opts.strictA11y
              ? wcag < phMinWcag || lcVal < phMinLc
              : wcag < 3.0 || (lcVal < phMinLc && wcag < phMinWcag);
            if (phFailed) {
              emittedPlaceholder = true;
              emit(
                "state-contrast",
                line,
                col,
                tag,
                branch,
                ["placeholder", p.scheme],
                `Placeholder token ${p.scheme === "dark" && darkPhTextToken ? "dark:" : ""}placeholder:text-${p.phTok} has low contrast in ${p.scheme} mode (APCA Lc ${lcVal.toFixed(1)}, WCAG ${wcag.toFixed(2)}:1).`,
                `Placeholder ${formatHex(p.fg)} over ${formatHex(p.bg)} is too faint to read clearly.`,
                `Use ${p.scheme === "dark" ? "dark:placeholder:text-slate-400" : "placeholder:text-slate-600"} for >= 4.5:1 contrast.`,
                { placeholder: p.phTok, bg: formatHex(p.bg), apcaLc: Number(lcVal.toFixed(1)), wcag: Number(wcag.toFixed(2)) },
                "warn",
              );
              break;
            }
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. Static missing-focus-indicator (outline-none without ring/outline replacement)
    // ------------------------------------------------------------------
    if (
      opts.enabledRules.has("missing-focus-indicator") &&
      (tag === "button" || tag === "a" || tag === "input" || tag === "select" || tag === "textarea")
    ) {
      const stripsOutline = classes.some(
        (c) => c === "outline-none" || c === "focus:outline-none" || c === "focus-visible:outline-none",
      );
      const hasReplacement = classes.some((c) =>
        /^(focus|focus-visible):(ring|outline-(?!none)|border-|bg-|shadow-)/.test(c),
      );
      if (stripsOutline && !hasReplacement) {
        emit(
          "missing-focus-indicator",
          line,
          col,
          tag,
          classes,
          ["focus-visible"],
          `<${tag}> removes focus outline (outline-none) without adding a visible focus-visible ring or border.`,
          `Keyboard users will see no focus indicator on this interactive control.`,
          `Add focus-visible:ring-2 or focus-visible:outline-2 focus-visible:outline-offset-2.`,
          { classes: classes.join(" ") },
          "error",
        );
      }
    }

    // ------------------------------------------------------------------
    // 3. Static flex-truncate-min-w (CSS Flexbox §4.5 spec-correct!)
    //    Per Flexbox §4.5, an element with `truncate` (`overflow: hidden`) is itself a scroll container
    //    and does NOT get automatic `min-width: auto`. The bug happens when an intermediate flex-row
    //    child wrapper (without overflow-hidden/min-w-0) wraps a `truncate` descendant!
    // ------------------------------------------------------------------
    if (
      opts.enabledRules.has("flex-truncate-min-w") &&
      (classes.includes("truncate") || (classes.includes("overflow-hidden") && classes.includes("text-ellipsis")))
    ) {
      if (jsxStack.length >= 2) {
        const isFlexRow = (arr: string[]) =>
          (arr.includes("flex") || arr.includes("inline-flex")) &&
          !arr.includes("flex-col") &&
          !arr.includes("flex-wrap");
        const isScrollContainer = (arr: string[]) =>
          arr.includes("overflow-hidden") ||
          arr.includes("overflow-x-hidden") ||
          arr.includes("overflow-clip") ||
          arr.includes("overflow-auto") ||
          arr.includes("overflow-x-auto") ||
          arr.includes("truncate");

        const parent = jsxStack[jsxStack.length - 1]!;
        const grandparent = jsxStack[jsxStack.length - 2]!;
        if (
          isFlexRow(grandparent.classes) &&
          !parent.classes.includes("min-w-0") &&
          !isScrollContainer(parent.classes)
        ) {
          emit(
            "flex-truncate-min-w",
            parent.line,
            1,
            parent.tag,
            parent.classes,
            ["flex-row"],
            `Flex item <${parent.tag}> wraps truncated <${tag}> (line ${line}) without min-w-0.`,
            `The intermediate flex-row child defaults to min-width: auto and blocks ellipsis truncation.`,
            `Add min-w-0 to <${parent.tag}> at ${relFile}:${parent.line}.`,
            { childLine: line, wrapperLine: parent.line },
            "error",
          );
        }
      }
    }

    // ------------------------------------------------------------------
    // 4. Static unsized-media (<img> without width/height or aspect/h/size classes)
    // ------------------------------------------------------------------
    if (opts.enabledRules.has("unsized-media") && tag === "img") {
      const hasAttrs = propNames.has("width") && propNames.has("height");
      const hasClassSizing = classes.some((c) =>
        /^(aspect-|h-\d|h-\[|size-\d|size-\[|inset-0|w-full$)/.test(c) && !c.startsWith("w-full"),
      );
      const isAbsolute = classes.includes("absolute") || classes.includes("fixed");
      const parentIsolated = jsxStack.some(
        (a) =>
          (a.classes.includes("absolute") || a.classes.includes("fixed")) ||
          (a.classes.includes("overflow-hidden") && a.classes.some((c) => /^h-\d|^h-\[|^aspect-/.test(c))),
      );
      if (!hasAttrs && !hasClassSizing && !isAbsolute && !parentIsolated) {
        emit(
          "unsized-media",
          line,
          col,
          tag,
          classes,
          ["cold-load"],
          `<img> lacks explicit width/height attributes or CSS aspect-ratio/height class.`,
          `Unsized images expand from 0px height on load and shift content below them.`,
          `Add width & height props or an aspect-* / h-* class.`,
          {},
          "error",
        );
      }
    }

    // ------------------------------------------------------------------
    // 5. Static layout-animation (transition-all) — exempt thin progress/meter bars animating width
    // ------------------------------------------------------------------
    if (opts.enabledRules.has("layout-animation") && classes.includes("transition-all")) {
      const role = getStringProp(attrs, "role");
      const hasInlineStyle = attrs.properties.some(
        (a) => ts.isJsxAttribute(a) && a.name.getText(sf) === "style",
      );
      const isThinBar =
        role === "progressbar" ||
        (hasInlineStyle && classes.some((c) => /^h-(?:1|1\.5|2|2\.5|3|full)$/.test(c)));
      if (!isThinBar) {
        emit(
          "layout-animation",
          line,
          col,
          tag,
          classes,
          ["motion"],
          `<${tag}> uses transition-all, which animates layout properties on the main thread.`,
          `Unscoped transitions animate unexpected properties like width, height, and margin.`,
          `Replace transition-all with transition-colors, transition-opacity, or transition-transform.`,
          { className: "transition-all" },
          "warn",
        );
      }
    }

    // ------------------------------------------------------------------
    // 6. Static mobile-input-zoom (<input>/<textarea> with text-xs/text-sm; excludes <select>)
    // ------------------------------------------------------------------
    if (
      opts.enabledRules.has("mobile-input-zoom") &&
      (tag === "input" || tag === "textarea")
    ) {
      const inputType = getStringProp(attrs, "type");
      const isTextLike = !inputType || !["hidden", "checkbox", "radio", "range", "button", "submit", "file"].includes(inputType);
      const hasSmallMobileFont = classes.includes("text-xs") || classes.includes("text-sm");
      const hasBaseMobileFont = classes.includes("text-base") || classes.includes("text-lg");
      if (isTextLike && hasSmallMobileFont && !hasBaseMobileFont) {
        emit(
          "mobile-input-zoom",
          line,
          col,
          tag,
          classes,
          ["mobile"],
          `<${tag}> uses ${classes.includes("text-xs") ? "text-xs (12px)" : "text-sm (14px)"} on mobile (<16px).`,
          `iOS Safari auto-zooms the viewport when focusing inputs smaller than 16px.`,
          `Use text-base sm:text-sm so mobile renders at 16px while desktop stays compact.`,
          { classes: classes.join(" ") },
          "warn",
        );
      }
    }

    // ------------------------------------------------------------------
    // 7. Static viewport-100vh (h-screen / min-h-screen without dvh)
    // ------------------------------------------------------------------
    if (opts.enabledRules.has("viewport-100vh")) {
      const badVh = classes.find((c) => c === "h-screen" || c === "min-h-screen" || c === "h-[100vh]" || c === "min-h-[100vh]");
      const hasDvh = classes.some((c) => /dvh|svh/.test(c));
      if (badVh && !hasDvh) {
        emit(
          "viewport-100vh",
          line,
          col,
          tag,
          classes,
          ["mobile", "viewport"],
          `<${tag}> uses ${badVh} (100vh) without a dvh/svh viewport unit.`,
          `On mobile browsers, 100vh ignores the dynamic address bar and causes layout jumps or hidden footers.`,
          `Replace ${badVh} with ${badVh.startsWith("min-") ? "min-h-dvh" : "h-dvh"}.`,
          { className: badVh },
          "warn",
        );
      }
    }

    // ------------------------------------------------------------------
    // 8. Static ugly-text-wrap (Tailwind break-all on headings/buttons/prose)
    // ------------------------------------------------------------------
    if (
      opts.enabledRules.has("ugly-text-wrap") &&
      classes.includes("break-all") &&
      (tag === "h1" || tag === "h2" || tag === "h3" || tag === "p" || tag === "button" || tag === "a")
    ) {
      emit(
        "ugly-text-wrap",
        line,
        col,
        tag,
        classes,
        ["break-all", "wrap"],
        `<${tag}> uses break-all (word-break: break-all), which splits normal words mid-character.`,
        `break-all breaks words indiscriminately instead of only wrapping unbroken tokens.`,
        `Use break-words or [overflow-wrap:anywhere] instead of break-all.`,
        { className: "break-all" },
        "warn",
      );
    }

    return { tag, classes, line };
  };

  // Static pluralization check on template literals like `${count} projects`
  const PLURAL_TEMPLATE_RE = /^\s+(items|projects|jobs|users|members|results|days|hours|minutes|files|tasks|messages|alerts|trackers|companies|applications|resumes)\b/i;

  const visit = (node: ts.Node) => {
    if (opts.enabledRules.has("pluralization-bug") && ts.isTemplateExpression(node)) {
      for (const span of node.templateSpans) {
        const exprText = span.expression.getText(sf);
        const litText = span.literal.text;
        const m = litText.match(PLURAL_TEMPLATE_RE);
        if (m && /\b(count|total|len|length|num|size)\b/i.test(exprText) && !exprText.includes("?")) {
          const lc = sf.getLineAndCharacterOfPosition(node.getStart(sf));
          emit(
            "pluralization-bug",
            lc.line + 1,
            lc.character + 1,
            "template",
            [],
            ["pluralization"],
            `Template literal interpolates \`${exprText}\` directly before hardcoded plural "${m[1]}" (will render "1 ${m[1]}").`,
            `No singular/plural branching or Intl.PluralRules detected.`,
            `Use Intl.PluralRules or \`\${${exprText}} \${${exprText} === 1 ? "${m[1]!.replace(/s$/, "")}" : "${m[1]}"}\`.`,
            { expression: exprText, noun: m[1]! },
            "warn",
          );
        }
      }
    }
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

    if (ts.isJsxElement(node)) {
      const frame = inspectElement(
        node.openingElement.tagName,
        node.openingElement.attributes,
        node.openingElement.getStart(sf),
      );
      if (frame) jsxStack.push(frame);
      for (const child of node.children) visit(child);
      if (frame) jsxStack.pop();
    } else if (ts.isJsxSelfClosingElement(node)) {
      inspectElement(node.tagName, node.attributes, node.getStart(sf));
    } else {
      ts.forEachChild(node, visit);
    }

    if (pushedComp) componentStack.pop();
  };

  visit(sf);
  return findings;
}
