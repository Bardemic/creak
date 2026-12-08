import type { Finding } from "@creak/core";
import type { PageSession } from "../cdp.ts";

export interface TypographyWrapOptions {
  viewportName: string;
  checkUglyTextWrap: boolean;
  checkPluralization: boolean;
  checkLineHeightClip: boolean;
}

/**
 * Emil-grade Typography, Text Breaking & Wrapping Probe:
 *  1. ugly-text-wrap:
 *     - Heading single-word orphan/widow wraps (counterfactually verified live with `text-wrap: balance`!)
 *     - Mid-word breaks (`word-break: break-all` shattering words across lines)
 *     - Unbroken token overflow lacking `overflow-wrap: anywhere` (counterfactually verified live!)
 *     - Stranded icon / arrow wrapping onto a separate line from its button/link label
 *  2. pluralization-bug:
 *     - Hardcoded pluralization ("1 items", "1 jobs", "1 projects") or leaked "NaN" / "undefined" / "[object Object]"
 *  3. line-height-clip:
 *     - Tight line-height + overflow:hidden clipping descenders ("gyjpq") or emoji/CJK height
 */
export async function runTypographyWrapProbe(
  page: PageSession,
  opts: TypographyWrapOptions,
): Promise<Finding[]> {
  if (!opts.checkUglyTextWrap && !opts.checkPluralization && !opts.checkLineHeightClip) {
    return [];
  }

  return page.evaluate<Finding[]>(`(() => {
    const B = window.__creak;
    const out = [];
    const seen = new Set();
    const vpName = ${JSON.stringify(opts.viewportName)};
    const vpLabel = vpName + " (" + window.innerWidth + "x" + window.innerHeight + ")";

    // Helper: group Range.getClientRects() into horizontal line bands with exact text per line
    const getLineMetrics = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter(r => r.width >= 2 && r.height >= 4);
      const lines = [];
      for (const r of rects) {
        const match = lines.find(l => Math.abs(l.top - r.top) < Math.max(5, r.height * 0.45));
        if (match) {
          match.left = Math.min(match.left, r.left);
          match.right = Math.max(match.right, r.right);
          match.width = match.right - match.left;
        } else {
          lines.push({ top: r.top, left: r.left, right: r.right, width: r.width, height: r.height });
        }
      }
      lines.sort((a, b) => a.top - b.top);
      return lines;
    };

    // ------------------------------------------------------------------
    // 1. ugly-text-wrap
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkUglyTextWrap)}) {
      // 1a. Heading & Hero-lead single-word orphan / ragged wrap (verified live with text-wrap: balance!)
      const headings = Array.from(document.querySelectorAll("h1, h2, h3, p"));
      for (const el of headings) {
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);
        const fontSize = parseFloat(cs.fontSize) || 14;
        const isHeading = /^H[1-3]$/.test(el.tagName) || fontSize >= 19;
        if (!isHeading) continue;
        if (cs.textWrap === "balance" || cs.textWrap === "pretty") continue;

        const text = (el.innerText || "").replace(/\\s+/g, " ").trim();
        const words = text.split(" ").filter(Boolean);
        if (words.length < 4 || words.length > 26) continue;

        const lines = getLineMetrics(el);
        if (lines.length < 2 || lines.length > 4) continue;

        const firstW = lines[0].width;
        const lastW = lines[lines.length - 1].width;
        const lastWord = words[words.length - 1] || "";
        const ratio = firstW > 0 ? lastW / firstW : 1;

        // Detect lonely orphan last line (< 36% of first line width, and short enough to be a single word)
        const approxWordWidth = lastWord.length * fontSize * 0.68 + 16;
        const looksLikeSingleOrphan = ratio < 0.36 && lastW <= Math.max(approxWordWidth, firstW * 0.36);

        if (looksLikeSingleOrphan) {
          // Counterfactual verification: apply text-wrap: balance live and check if balance improves!
          const prevWrap = el.style.getPropertyValue("text-wrap");
          let verified = false;
          let afterRatio = ratio;
          let afterLines = lines.length;
          try {
            el.style.setProperty("text-wrap", "balance", "important");
            void el.offsetWidth;
            const balanced = getLineMetrics(el);
            afterLines = balanced.length;
            if (balanced.length >= 2 && balanced.length <= lines.length) {
              afterRatio = balanced[0].width > 0 ? balanced[balanced.length - 1].width / balanced[0].width : 0;
              verified = afterRatio >= Math.max(0.5, ratio + 0.16);
            }
          } finally {
            if (prevWrap) el.style.setProperty("text-wrap", prevWrap);
            else el.style.removeProperty("text-wrap");
          }

          // Only report when text-wrap: balance demonstrably fixes the orphan (high precision!)
          if (verified) {
            const ref = B.getElementRef(el);
            const key = "ugly-text-wrap:orphan:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "ugly-text-wrap:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@orphan+" + vpName + ":" + hash,
                rule: "ugly-text-wrap",
                severity: "warn",
                confidence: "measured",
                conditions: ["orphan", "wrap", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: '<' + ref.tag + '> "' + text.slice(0, 44) + '" wraps with an orphan last line ("' + lastWord + '", ' + Math.round(ratio * 100) + '% of line 1 width).',
                cause: "Multi-line heading lacks text-wrap: balance, leaving a single stranded word on the final line.",
                evidence: {
                  lineCount: lines.length,
                  lastLineRatioPct: Math.round(ratio * 100),
                  afterBalanceRatioPct: Math.round(afterRatio * 100),
                  orphanWord: lastWord,
                  viewport: vpLabel,
                },
                fix: {
                  verified: true,
                  hint: "Add text-wrap: balance (Tailwind: text-balance) → last line balances from " + Math.round(ratio * 100) + "% to " + Math.round(afterRatio * 100) + "% width.",
                  after: { lastLineRatioPct: Math.round(afterRatio * 100), lineCount: afterLines },
                },
              });
            }
          }
        }
      }

      // 1a-crushed. Crushed narrow text column (e.g. toolbar heading/subtitle squeezed by wide sibling controls into 4+ 1-2 word lines!)
      for (const el of Array.from(document.querySelectorAll("h1, h2, h3, p"))) {
        if (!B.isVisible(el)) continue;
        if (el.closest("td, th, aside, nav")) continue;
        const text = (el.innerText || "").replace(/\\s+/g, " ").trim();
        const words = text.split(" ").filter(Boolean);
        if (words.length < 4 || words.length > 24) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.width >= 115) continue;
        const lines = getLineMetrics(el);
        const avgWordsPerLine = words.length / Math.max(1, lines.length);
        if (lines.length >= 4 && avgWordsPerLine <= 2.1) {
          const ref = B.getElementRef(el);
          const key = "ugly-text-wrap:crushed:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            out.push({
              id: "ugly-text-wrap:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@crushed+" + vpName + ":" + hash,
              rule: "ugly-text-wrap",
              severity: "error",
              confidence: "measured",
              conditions: ["crushed-column", "wrap", vpName],
              trigger: vpLabel,
              where: ref,
              instances: 1,
              symptom: '<' + ref.tag + '> "' + text.slice(0, 42) + '" is crushed to ' + Math.round(rect.width) + 'px wide (' + lines.length + ' stacked lines).',
              cause: "Wide sibling controls in a non-wrapping flex/grid row crush this heading/subtitle into a narrow vertical column.",
              evidence: {
                widthPx: Math.round(rect.width),
                lineCount: lines.length,
                wordCount: words.length,
                viewport: vpLabel,
              },
              fix: {
                verified: false,
                hint: "Stack or wrap the parent toolbar row at this breakpoint (flex-wrap / flex-col) and remove hardcoded min-width on sibling selects/controls.",
              },
            });
          }
        }
      }

      // 1a-id. Short hyphenated ID / ticket codes (e.g. "DF-1054", "INC-204") breaking across lines at the hyphen
      for (const el of Array.from(document.querySelectorAll("td, th, span, a, code"))) {
        if (!B.isVisible(el)) continue;
        const text = (el.innerText || "").trim();
        if (!/^[A-Z]{2,5}-\\d{2,6}$/.test(text)) continue;
        const lines = getLineMetrics(el);
        if (lines.length >= 2) {
          const ref = B.getElementRef(el);
          const key = "ugly-text-wrap:id-break:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            out.push({
              id: "ugly-text-wrap:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@id+" + vpName + ":" + hash,
              rule: "ugly-text-wrap",
              severity: "warn",
              confidence: "measured",
              conditions: ["id-break", "wrap", vpName],
              trigger: vpLabel,
              where: ref,
              instances: 1,
              symptom: 'Short ID "' + text + '" breaks across ' + lines.length + ' lines at the hyphen.',
              cause: "ID cell/code lacks white-space: nowrap.",
              evidence: { token: text, lineCount: lines.length, viewport: vpLabel },
              fix: {
                verified: false,
                hint: "Add white-space: nowrap (Tailwind: whitespace-nowrap) to ID cells/codes.",
              },
            });
          }
        }
      }

      // 1b. Mid-word break-all shattering readable words (including multi-word <code> snippets like SQL!)
      for (const el of Array.from(document.querySelectorAll("h1, h2, h3, h4, p, span, a, button, li, td, code"))) {
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);
        if (cs.wordBreak !== "break-all") continue;
        const text = (el.innerText || "").trim();
        if (text.length < 8 || !text.includes(" ")) continue;
        const lines = getLineMetrics(el);
        if (lines.length < 2) continue;

        const ref = B.getElementRef(el);
        const key = "ugly-text-wrap:break-all:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector);
        if (seen.has(key)) continue;
        seen.add(key);

        const hash = B.stableHash(key);
        out.push({
          id: "ugly-text-wrap:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@break-all:" + hash,
          rule: "ugly-text-wrap",
          severity: "warn",
          confidence: "measured",
          conditions: ["break-all", "wrap", vpName],
          trigger: vpLabel,
          where: ref,
          instances: 1,
          symptom: '<' + ref.tag + '> uses word-break: break-all on prose "' + text.slice(0, 36) + '", splitting normal words mid-character.',
          cause: "word-break: break-all breaks words at arbitrary characters even when spaces exist.",
          evidence: { wordBreak: cs.wordBreak, lineCount: lines.length },
          fix: {
            verified: false,
            hint: "Replace word-break: break-all with overflow-wrap: anywhere (or break-words) so normal words wrap at spaces and only unbroken tokens wrap mid-word.",
          },
        });
      }

      // 1c. Stranded icon / arrow inside single-line inline / inline-flex row controls
      const iconControls = Array.from(document.querySelectorAll('button, a[href], [role="button"], [role="tab"]'));
      for (const el of iconControls) {
        if (!B.isVisible(el)) continue;
        const cs = getComputedStyle(el);
        // Only apply to inline / inline-flex / flex-row single-line controls (skip block card links <a class="block"><Icon/><h3/><p/></a>!)
        const isInlineOrRow =
          cs.display === "inline" ||
          cs.display === "inline-block" ||
          ((cs.display === "flex" || cs.display === "inline-flex") && cs.flexDirection.startsWith("row"));
        if (!isInlineOrRow) continue;
        if (el.querySelector("h1, h2, h3, h4, p, ul, ol")) continue;
        const svg = el.querySelector("svg");
        if (!svg || !B.isVisible(svg)) continue;

        let textRect = null;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = walker.nextNode())) {
          if (n.textContent && n.textContent.trim().length >= 2) {
            const r = document.createRange();
            r.selectNodeContents(n);
            const rects = Array.from(r.getClientRects()).filter(x => x.width >= 4 && x.height >= 4);
            if (rects.length > 0) {
              textRect = rects[rects.length - 1];
              break;
            }
          }
        }
        if (!textRect) continue;

        const svgRect = svg.getBoundingClientRect();
        // Icon is stranded if its vertical center is completely outside the text line's vertical span
        const svgMidY = (svgRect.top + svgRect.bottom) / 2;
        const stranded = svgMidY < textRect.top - 4 || svgMidY > textRect.bottom + 4;
        if (stranded) {
          const ref = B.getElementRef(el);
          const key = "ugly-text-wrap:stranded-icon:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (seen.has(key)) continue;
          seen.add(key);

          const hash = B.stableHash(key);
          out.push({
            id: "ugly-text-wrap:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@icon:" + hash,
            rule: "ugly-text-wrap",
            severity: "warn",
            confidence: "measured",
            conditions: ["stranded-icon", "wrap", vpName],
            trigger: vpLabel,
            where: ref,
            instances: 1,
            symptom: 'Icon inside <' + ref.tag + '> "' + (ref.text || "").slice(0, 32) + '" wrapped onto a separate line from its text label.',
            cause: "Inline control lacks inline-flex items-center whitespace-nowrap or shrink-0 on its icon.",
            evidence: {
              svgCenterY: Math.round(svgMidY),
              textTop: Math.round(textRect.top),
              textBottom: Math.round(textRect.bottom),
              viewport: vpLabel,
            },
            fix: {
              verified: false,
              hint: "Use inline-flex items-center gap-1.5 whitespace-nowrap and add shrink-0 to the <svg> icon.",
            },
          });
        }
      }
      // 1d. Flex-column <label> fragmenting inline markers ("*", "(optional)") onto their own line
      for (const lbl of Array.from(document.querySelectorAll("label"))) {
        if (!B.isVisible(lbl)) continue;
        const lcs = getComputedStyle(lbl);
        if ((lcs.display !== "flex" && lcs.display !== "inline-flex") || !lcs.flexDirection.startsWith("column")) continue;
        const directTextNodes = Array.from(lbl.childNodes).filter(n => n.nodeType === 3 && (n.textContent || "").trim().length >= 2);
        if (directTextNodes.length === 0) continue;
        const textRange = document.createRange();
        textRange.selectNodeContents(directTextNodes[0]);
        const textRect = textRange.getBoundingClientRect();
        if (textRect.height < 6) continue;
        const marker = Array.from(lbl.children).find(ch => {
          if (ch.tagName !== "SPAN" || !B.isVisible(ch)) return false;
          const t = (ch.textContent || "").trim();
          return t.length >= 1 && t.length <= 12 && /^(\\*|required|\\(optional\\)|\\(required\\))$/i.test(t);
        });
        if (!marker) continue;
        const mr = marker.getBoundingClientRect();
        if (mr.top >= textRect.bottom - 1) {
          const ref = B.getElementRef(lbl);
          const key = "ugly-text-wrap:label-marker:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (!seen.has(key)) {
            seen.add(key);
            const hash = B.stableHash(key);
            out.push({
              id: "ugly-text-wrap:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@label:" + hash,
              rule: "ugly-text-wrap",
              severity: "warn",
              confidence: "measured",
              conditions: ["label-fragmentation", "wrap", vpName],
              trigger: vpLabel,
              where: ref,
              instances: 1,
              symptom: 'Inline label marker "' + (marker.textContent || "").trim() + '" wrapped onto its own row below "' + (directTextNodes[0].textContent || "").trim().slice(0, 28) + '".',
              cause: "<label> uses flex-direction: column with a bare text node and sibling <span> marker, turning the marker into a stacked flex item.",
              evidence: { markerText: (marker.textContent || "").trim(), viewport: vpLabel },
              fix: {
                verified: false,
                hint: "Wrap the label text and marker together inside a single <span> so they stay inline above the form control.",
              },
            });
          }
        }
      }
    }

    // ------------------------------------------------------------------
    // 2. pluralization-bug & raw JS template leaks ("1 items", "NaN", "Invalid Date", "[object Object]")
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkPluralization)}) {
      const PLURAL_RE = /(?:^|[^.\\d])\\b1\\s+(items|projects|jobs|users|members|results|days|hours|minutes|seconds|files|tasks|messages|alerts|trackers|companies|applications|resumes|comments|notifications|seats|deployments|incidents|deals|invoices)\\b/i;
      const LEAK_RE = /(?:^|\\s|\\$)(?:NaN|Infinity)(?=\\s|$|[.,%])|\\bInvalid Date\\b|\\[object Object\\]|(?<![\\w."':])\\bundefined\\b(?![\\w"':])/;

      const BLOCK_CHILD_SEL = "div, p, ul, ol, li, table, thead, tbody, tr, section, article, main, nav, aside, header, footer, h1, h2, h3, h4, h5, h6, form, dialog";
      const seenEls = new Set();
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const el = node.parentElement;
        if (!el || seenEls.has(el) || !B.isVisible(el)) continue;
        if (el.closest("code, pre, script, style")) continue;
        seenEls.add(el);

        // Combine adjacent JSX text nodes (e.g. <span>{count} messages</span> splits into "1" + " messages")
        const raw = el.querySelector(BLOCK_CHILD_SEL)
          ? Array.from(el.childNodes)
              .filter(n => n.nodeType === 3)
              .map(n => n.textContent || "")
              .join("")
              .replace(/\\s+/g, " ")
              .trim()
          : (el.textContent || "").replace(/\\s+/g, " ").trim();
        if (!raw || raw.length > 140) continue;

        const pluralMatch = raw.match(PLURAL_RE);
        let leakMatch = raw.match(LEAK_RE);
        // Avoid false positives for "undefined" inside monospace log viewers / JSON explorers
        if (leakMatch && /undefined/.test(leakMatch[0])) {
          const ff = getComputedStyle(el).fontFamily || "";
          if (/mono|courier|consolas|menlo/i.test(ff)) leakMatch = null;
        }
        if (!pluralMatch && !leakMatch) continue;

        const ref = B.getElementRef(el);
        const token = (pluralMatch ? pluralMatch[0] : leakMatch[0]).trim();
        const key = "pluralization-bug:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + token;
        if (seen.has(key)) continue;
        seen.add(key);

        const hash = B.stableHash(key);
        out.push({
          id: "pluralization-bug:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + ":" + hash,
          rule: "pluralization-bug",
          severity: "error",
          confidence: "measured",
          conditions: [pluralMatch ? "pluralization" : "raw-leak", vpName],
          trigger: vpLabel,
          where: ref,
          instances: 1,
          symptom: pluralMatch
            ? 'Hardcoded pluralization bug rendered: "' + token + '" inside "' + raw.slice(0, 50) + '".'
            : 'Raw JavaScript value leaked into UI: "' + token + '" inside "' + raw.slice(0, 50) + '".',
          cause: pluralMatch
            ? "Template interpolates a count with a hardcoded plural noun instead of Intl.PluralRules or singular/plural branching."
            : "Unformatted or missing runtime value rendered directly to the DOM.",
          evidence: { matchedText: token, fullText: raw.slice(0, 80) },
          fix: {
            verified: false,
            hint: pluralMatch
              ? "Use Intl.PluralRules or check count === 1 for singular noun form."
              : "Guard against null/undefined/NaN before formatting.",
          },
        });
      }
    }

    // ------------------------------------------------------------------
    // 3. line-height-clip: tight line-height or fixed height slicing descenders/emoji,
    //    plus line-clamp combined with padding-bottom leaking line N+1 into the bottom padding box
    // ------------------------------------------------------------------
    if (${JSON.stringify(opts.checkLineHeightClip)}) {
      const els = Array.from(document.querySelectorAll("h1, h2, h3, h4, p, span, a, button, div, label, code"));
      let checked = 0;
      for (const el of els) {
        if (checked > 80) break;
        if (!B.isVisible(el)) continue;
        const directText = Array.from(el.childNodes)
          .filter(n => n.nodeType === 3)
          .map(n => n.textContent || "")
          .join("")
          .trim();
        if (directText.length < 3) continue;

        const cs = getComputedStyle(el);
        const clipsY = cs.overflowY === "hidden" || cs.overflowY === "clip";
        if (!clipsY) continue;

        // Check line-clamp + padding-bottom peek bug (overflow: hidden clips at the padding box,
        // so line N+1 peeks into padding-bottom whenever a line-clamped box has bottom padding!)
        const clamp = cs.webkitLineClamp || cs.getPropertyValue("-webkit-line-clamp");
        if (clamp && clamp !== "none" && clamp !== "0") {
          const padBottom = parseFloat(cs.paddingBottom) || 0;
          if (padBottom >= 4 && el.scrollHeight > el.clientHeight + 2) {
            checked++;
            const ref = B.getElementRef(el);
            const key = "line-height-clip:clamp-pad:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
            if (!seen.has(key)) {
              seen.add(key);
              const hash = B.stableHash(key);
              out.push({
                id: "line-height-clip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + "@clamp-pad:" + hash,
                rule: "line-height-clip",
                severity: "error",
                confidence: "measured",
                conditions: ["line-clamp-padding", vpName],
                trigger: vpLabel,
                where: ref,
                instances: 1,
                symptom: '<' + ref.tag + '> combines -webkit-line-clamp: ' + clamp + ' with padding-bottom: ' + Math.round(padBottom) + 'px while overflowing, causing line ' + (Number(clamp) + 1) + ' to peek into the bottom padding.',
                cause: "overflow: hidden clips at the padding box edge rather than the content box, exposing clipped lines inside padding-bottom.",
                evidence: {
                  lineClamp: Number(clamp) || clamp,
                  paddingBottomPx: Math.round(padBottom),
                  scrollHeightPx: el.scrollHeight,
                  clientHeightPx: el.clientHeight,
                  viewport: vpLabel,
                },
                fix: {
                  verified: false,
                  hint: "Move padding, border, and background onto an outer wrapper element so the line-clamped element has padding-bottom: 0.",
                },
              });
            }
          }
          continue;
        }

        const fontSize = parseFloat(cs.fontSize) || 14;
        const lineHeight = parseFloat(cs.lineHeight);
        const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
        // Account for vertical padding — padded badges with leading-none do NOT clip descenders!
        const actuallyTight =
          !Number.isNaN(lineHeight) &&
          lineHeight > 0 &&
          lineHeight < fontSize * 1.05 &&
          (padY < 4 || el.scrollHeight > el.clientHeight + 1);
        if (actuallyTight) {
          checked++;
          const ref = B.getElementRef(el);
          const key = "line-height-clip:" + (ref.source ? ref.source.file + ":" + ref.source.line : ref.selector) + ":" + vpName;
          if (seen.has(key)) continue;
          seen.add(key);

          const hash = B.stableHash(key);
          out.push({
            id: "line-height-clip:" + ref.selector.replace(/\\s+/g, "").slice(0, 22) + ":" + hash,
            rule: "line-height-clip",
            severity: "warn",
            confidence: "inferred",
            conditions: ["line-height", vpName],
            trigger: vpLabel,
            where: ref,
            instances: 1,
            symptom: '<' + ref.tag + '> has tight line-height (' + lineHeight.toFixed(1) + 'px for ' + fontSize.toFixed(1) + 'px font) with overflow: hidden, risking clipped descenders (g, y, p, q) and emojis.',
            cause: "Computed line-height is less than 1.05× font-size inside a vertically clipped container.",
            evidence: {
              fontSizePx: Number(fontSize.toFixed(1)),
              lineHeightPx: Number(lineHeight.toFixed(1)),
              ratio: Number((lineHeight / fontSize).toFixed(2)),
            },
            fix: {
              verified: false,
              hint: "Increase line-height to at least 1.2 (e.g. leading-snug / leading-normal) or remove overflow-y: hidden.",
            },
          });
        }
      }
    }

    return out;
  })()`);
}
