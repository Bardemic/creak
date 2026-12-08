import type { RuleDefinition, RuleId } from "./types.ts";

export const RULES: Record<RuleId, RuleDefinition> = {
  "state-contrast": {
    id: "state-contrast",
    category: "state-contrast",
    title: "Multi-State Composited Contrast",
    description:
      "Measures APCA (Lc) and WCAG contrast across rest, :hover, :focus-visible, :active, and :disabled states in light and dark mode using true composited pixels behind glyphs.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "contrast",
  },
  "missing-focus-indicator": {
    id: "missing-focus-indicator",
    category: "state-contrast",
    title: "Missing Focus-Visible Indicator",
    description:
      "Flags interactive controls whose :focus-visible state produces zero visual delta from their resting state (e.g., outline-none with no replacement ring).",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "contrast",
  },
  "flex-truncate-min-w": {
    id: "flex-truncate-min-w",
    category: "data-stress",
    title: "Broken Flex Truncation (Missing min-w-0)",
    description:
      "Stresses dynamic text slots with worst-case strings and detects flex-row ancestors with min-width: auto that prevent ellipsis truncation and cause overflow.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "text-stress",
  },
  "flex-item-squish": {
    id: "flex-item-squish",
    category: "data-stress",
    title: "Squished Flex Item (Missing shrink-0)",
    description:
      "Detects avatars, icons, and fixed badges whose rendered width shrinks when sibling text is stressed, and verifies flex-shrink: 0 live.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "text-stress",
  },
  "control-text-wrap": {
    id: "control-text-wrap",
    category: "data-stress",
    title: "Awkward Button or Badge Wrapping",
    description:
      "Detects buttons, badges, pills, or nav items whose label splits across multiple lines awkwardly under normal or narrow widths.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "text-stress",
  },
  "ugly-text-wrap": {
    id: "ugly-text-wrap",
    category: "data-stress",
    title: "Orphan Heading Wrap, Mid-Word Break, or Stranded Icon",
    description:
      "Detects headings wrapping with a lonely single-word orphan (verified live with text-wrap: balance), mid-word breaks (word-break: break-all / overflowing unbroken tokens), and buttons/links whose icon strands on a different line from its label.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "typography-wrap",
  },
  "pluralization-bug": {
    id: "pluralization-bug",
    category: "data-stress",
    title: "Pluralization or Raw Value Leak",
    description:
      "Detects hardcoded English pluralization mistakes ('1 items', '1 jobs') or leaked template artifacts ('NaN', 'undefined', '[object Object]') in rendered UI or JSX.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "typography-wrap",
  },
  "line-height-clip": {
    id: "line-height-clip",
    category: "data-stress",
    title: "Vertical Descender or Emoji Clipping",
    description:
      "Detects tight line-height or fixed height with overflow: hidden that slices descenders (g, y, p, q) or CJK/emoji glyphs vertically.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "typography-wrap",
  },
  "text-collision": {
    id: "text-collision",
    category: "data-stress",
    title: "Overlapping Text or Controls",
    description:
      "Detects visible text lines colliding with adjacent text or interactive controls (e.g., wrapped copy hitting a CTA button or badges colliding with titles).",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "collision-clip",
  },
  "silent-text-clip": {
    id: "silent-text-clip",
    category: "data-stress",
    title: "Silent Mid-Glyph Text Clipping",
    description:
      "Detects text visibly sliced off by overflow: hidden without text-overflow: ellipsis, line-clamp, or a fade mask, as well as <select> controls clipping their selected option.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "collision-clip",
  },
  "container-overflow": {
    id: "container-overflow",
    category: "data-stress",
    title: "Content Overflowing Card or Control Bounds",
    description:
      "Detects text, metrics, or badges visibly bleeding past the border/padding edge of their enclosing card or control container.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "collision-clip",
  },
  "numeric-jitter": {
    id: "numeric-jitter",
    category: "layout-shift",
    title: "Numeric Width Jitter (Missing tabular-nums)",
    description:
      "Substitutes narrow digits (111) with wide digits (888) in numeric text slots and flags width or sibling shifts lacking font-variant-numeric: tabular-nums.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "layout-shift",
  },
  "unsized-media": {
    id: "unsized-media",
    category: "layout-shift",
    title: "Unsized Media (Missing Dimensions / Aspect Ratio)",
    description:
      "Flags <img> elements without explicit width/height attributes or CSS aspect-ratio/fixed height that cause cold-load layout shifts.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "layout-shift",
  },
  "layout-shift": {
    id: "layout-shift",
    category: "layout-shift",
    title: "Cold-Load Layout Shift",
    description:
      "Stages asset loading (fonts and images) via CDP interception and attributes measured bounding-box shifts to the exact resource class that triggered them.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "layout-shift",
  },
  "interaction-shift": {
    id: "interaction-shift",
    category: "layout-shift",
    title: "Post-Interaction Geometry Shift",
    description:
      "Detects element or sibling layout shifts during :hover, :focus-visible, or :active (e.g., border added on hover or bold weight swap) that CLS ignores.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "layout-shift",
  },
  "horizontal-overflow": {
    id: "horizontal-overflow",
    category: "viewport-touch",
    title: "Horizontal Page Overflow",
    description:
      "Detects elements bleeding beyond the document viewport width at mobile (375px) or desktop widths, excluding intentional scroll containers.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "viewport-touch",
  },
  "mobile-input-zoom": {
    id: "mobile-input-zoom",
    category: "viewport-touch",
    title: "Mobile Input Auto-Zoom (<16px Font)",
    description:
      "Flags text inputs and textareas whose computed font-size is below 16px on mobile viewports, triggering iOS Safari zoom on focus. Opt-in by default (auto-enabled under --strict-a11y).",
    defaultSeverity: "off",
    confidence: "measured",
    probe: "viewport-touch",
  },
  "hit-target": {
    id: "hit-target",
    category: "viewport-touch",
    title: "Small or Occluded Hit Target",
    description:
      "Detects touch targets below WCAG 2.2 AA size/spacing floors (24x24px by default, 40x40px under --strict-a11y) at mobile widths or interactive controls occluded by overlapping layers via elementFromPoint probing.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "viewport-touch",
  },
  "touch-hover": {
    id: "touch-hover",
    category: "viewport-touch",
    title: "Sticky Touch Hover (Missing @media (hover: hover))",
    description:
      "Inspects matched CSS rules for :hover selectors outside @media (hover: hover), which stick on touch devices after tapping. Opt-in by default.",
    defaultSeverity: "off",
    confidence: "inferred",
    probe: "viewport-touch",
  },
  "clipped-focus": {
    id: "clipped-focus",
    category: "clipping-motion",
    title: "Clipped Focus Ring or Shadow",
    description:
      "Detects focus outlines, rings, or box-shadows that extend past an ancestor with overflow: hidden or clip.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "clipping-motion",
  },
  "nested-focus-ring": {
    id: "nested-focus-ring",
    category: "clipping-motion",
    title: "Box-in-Box or Double Focus Ring",
    description:
      "Detects wrapped <input>/<select>/<textarea> controls painting an inner focus outline or ring inside an already-bordered composite wrapper instead of styling :focus-within on the outer shell.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "clipping-motion",
  },
  "nested-interactive": {
    id: "nested-interactive",
    category: "viewport-touch",
    title: "Nested Interactive Control or Blocked Select Chevron",
    description:
      "Detects invalid HTML5 interactive elements nested inside <button> or <a> (e.g. <select> inside <button>) and decorative select chevrons blocking clicks.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "viewport-touch",
  },
  "dead-control": {
    id: "dead-control",
    category: "viewport-touch",
    title: "Non-Functional Control or Dead Shortcut",
    description:
      "Detects broken interactive promises: advertised <kbd> shortcuts (⌘K, /) that do nothing, search trigger buttons that fail to open search or focus an input, Copy buttons with no effect, and dropdown-chevron buttons that do nothing on click.",
    defaultSeverity: "error",
    confidence: "measured",
    probe: "dead-control",
  },
  "layout-animation": {
    id: "layout-animation",
    category: "clipping-motion",
    title: "Layout-Thrashing Animation or transition-all",
    description:
      "Flags transition: all or CSS transitions/animations targeting layout properties (width, height, top, left, margin, padding) instead of compositor-only transform/opacity.",
    defaultSeverity: "warn",
    confidence: "inferred",
    probe: "clipping-motion",
  },
  "row-column-misalignment": {
    id: "row-column-misalignment",
    category: "visual-rhythm",
    title: "Jagged Multi-Column Row Alignment",
    description:
      "Detects repeated list or feed rows whose inner columns jag horizontally across rows (e.g., per-row flex layouts or CSS grids with an auto track that shifts fr columns per row).",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "visual-rhythm",
  },
  "icon-text-misalignment": {
    id: "icon-text-misalignment",
    category: "visual-rhythm",
    title: "Icon & Label Vertical Misalignment",
    description:
      "Detects inline SVG icons sitting off-center vertically from their adjacent single-line text label (e.g. missing items-center).",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "visual-rhythm",
  },
  "control-inset-alignment": {
    id: "control-inset-alignment",
    category: "visual-rhythm",
    title: "Cramped Select Chevron or Border-Hugging Control Icon",
    description:
      "Detects custom-styled native <select> elements missing appearance-none (jamming the browser chevron against the right border) and positioned control icons/chevrons hugging a border or sitting off-center.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "visual-rhythm",
  },
  "inconsistent-sibling-controls": {
    id: "inconsistent-sibling-controls",
    category: "visual-rhythm",
    title: "Mismatched Toolbar Control Heights",
    description:
      "Detects framed sibling buttons, inputs, or selects on the same horizontal toolbar row with mismatched heights.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "visual-rhythm",
  },
  "ragged-card-heights": {
    id: "ragged-card-heights",
    category: "visual-rhythm",
    title: "Uneven Card Row Heights or Jagged Footers",
    description:
      "Detects side-by-side cards in the same horizontal row with uneven heights or misaligned bottom action buttons.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "visual-rhythm",
  },
  "nested-border-radius": {
    id: "nested-border-radius",
    category: "visual-rhythm",
    title: "Non-Concentric Nested Border Radius",
    description:
      "Detects nested rounded containers violating concentric radius geometry (inner radius >= outer radius instead of outerRadius - padding).",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "visual-rhythm",
  },
  "truncated-without-tooltip": {
    id: "truncated-without-tooltip",
    category: "visual-rhythm",
    title: "Truncated Data Missing Tooltip (title)",
    description:
      "Detects ellipsis-truncated data text with no title attribute or tooltip, leaving users unable to inspect the hidden content.",
    defaultSeverity: "warn",
    confidence: "measured",
    probe: "visual-rhythm",
  },
  "viewport-100vh": {
    id: "viewport-100vh",
    category: "viewport-touch",
    title: "Unsafe 100vh Height (Missing dvh/svh)",
    description:
      "Flags 100vh / h-screen / min-h-screen without 100dvh/100svh, which jumps when mobile browser address bars show or hide.",
    defaultSeverity: "warn",
    confidence: "static",
    probe: "static",
  },
  "unused-expect": {
    id: "unused-expect",
    category: "suppression",
    title: "Unused @creak-expect Directive",
    description:
      "Flags a @creak-expect suppression whose expected violation did not occur (the bug was fixed or moved).",
    defaultSeverity: "error",
    confidence: "static",
    probe: "meta",
  },
};

export const ALL_RULE_IDS = Object.keys(RULES) as RuleId[];

export function isRuleId(value: string): value is RuleId {
  return Object.prototype.hasOwnProperty.call(RULES, value);
}
