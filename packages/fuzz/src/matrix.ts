import type { ComponentSchema, PropFieldSchema, PropTypeSchema } from "./prop-analyzer.ts";

export interface FuzzCase {
  label: string;
  props: Record<string, any>;
  /** Prop key stressed with a shrinkable adversarial string (if applicable). */
  stressedStringKey?: string;
}

const AVATAR_SVG_DATA_URI =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="#18181b"/><text x="32" y="39" text-anchor="middle" fill="#fff" font-size="22" font-family="sans-serif">BP</text></svg>',
  );

export const CREAK_FN_SENTINEL = "__CREAK_FN__";

type ValueMode = "normal" | "long" | "empty" | "i18n";

function synthesizeString(propName: string, mode: ValueMode): string {
  const lower = propName.toLowerCase();

  if (lower.includes("avatar") || lower.includes("image") || lower.includes("src") || lower.includes("logo")) {
    return mode === "empty" ? "" : AVATAR_SVG_DATA_URI;
  }
  if (lower.includes("href") || lower.includes("url") || lower.includes("link")) {
    return mode === "long"
      ? "https://enterprise-subdomain.very-long-organization-domain.example.com/settings/workspace/billing/invoices/2026-12"
      : "https://example.com";
  }
  if (lower.includes("email")) {
    if (mode === "empty") return "";
    if (mode === "long") return "bartholomew.van.der.bergen.longname@enterprise-subdomain.example.com";
    if (mode === "i18n") return "taro.yamada+日本語@example.jp";
    return "jo@example.com";
  }
  if (lower.includes("initial") || lower.includes("monogram")) {
    return mode === "long" ? "WM" : "JP";
  }
  if (lower.includes("price") || lower.includes("amount") || lower.includes("salary")) {
    return mode === "long" ? "$1,888,888.99" : "$124.50";
  }

  // General label / title / name / children
  if (mode === "empty") return "";
  if (mode === "long") {
    return "Supercalifragilisticexpialidocious Enterprise Workspace Configuration Settings Overview";
  }
  if (mode === "i18n") {
    return "ワークスペース設定 · إعدادات مساحة العمل 🚀🔥";
  }
  if (lower === "children" || lower.includes("label")) return "Save changes";
  if (lower.includes("name")) return "Jo Park";
  if (lower.includes("role") || lower.includes("badge") || lower.includes("tag")) return "Admin";
  return "Sample " + propName;
}

function synthesizeNumber(propName: string, mode: ValueMode): number {
  const lower = propName.toLowerCase();
  if (mode === "empty") return 0;
  if (mode === "long") return 988_888;
  if (mode === "i18n") return 1; // catches "${n} items" singularization bugs!
  if (lower.includes("percent") || lower.includes("progress")) return 64;
  return 12;
}

function synthesizeValue(
  schema: PropTypeSchema,
  propName: string,
  mode: ValueMode,
): any {
  switch (schema.kind) {
    case "string":
    case "reactNode":
      return synthesizeString(propName, mode);
    case "number":
      return synthesizeNumber(propName, mode);
    case "boolean":
      return false;
    case "literal":
      return schema.value;
    case "function":
      return CREAK_FN_SENTINEL;
    case "union": {
      const first = schema.members[0];
      return first ? synthesizeValue(first, propName, mode) : undefined;
    }
    case "array": {
      if (mode === "empty") return [];
      const count = mode === "long" ? 8 : mode === "i18n" ? 1 : 3;
      return Array.from({ length: count }, (_, i) =>
        synthesizeValue(schema.element, `${propName}_${i}`, mode),
      );
    }
    case "object": {
      const obj: Record<string, any> = {};
      for (const f of schema.properties) {
        if (f.optional && mode === "empty") continue;
        obj[f.name] = synthesizeValue(f.type, f.name, mode);
      }
      return obj;
    }
    case "unknown":
    default:
      return synthesizeString(propName, mode);
  }
}

function buildPropsObject(fields: PropFieldSchema[], mode: ValueMode): Record<string, any> {
  const out: Record<string, any> = {};
  for (const f of fields) {
    if (f.optional && mode === "empty" && f.type.kind !== "boolean") continue;
    out[f.name] = synthesizeValue(f.type, f.name, mode);
  }
  return out;
}

/**
 * Synthesizes a high-signal adversarial prop matrix directly from a component's TypeScript Props schema:
 *  - Baseline realistic props
 *  - Every literal value of every union prop (`variant`, `size`, `status`, ...)
 *  - Boolean state flips (`disabled`, `loading`, `error`, ...)
 *  - Worst-case long strings / huge numbers / dense arrays
 *  - Empty & singular values (`""`, `0`, `1`, `[]`)
 *  - CJK + RTL Arabic + emoji stress
 */
export function generateFuzzMatrix(
  component: ComponentSchema,
  maxCases = 14,
): FuzzCase[] {
  const cases: FuzzCase[] = [];
  const base = buildPropsObject(component.props, "normal");
  cases.push({ label: "baseline", props: base });

  // 1. Enumerate union literal variants (e.g. variant="primary" | "ghost" | "destructive")
  for (const field of component.props) {
    if (field.type.kind === "union") {
      const literals = field.type.members.filter(
        (m): m is { kind: "literal"; value: string | number | boolean } => m.kind === "literal",
      );
      for (const lit of literals.slice(1, 5)) {
        if (cases.length >= maxCases - 3) break;
        cases.push({
          label: `${field.name}=${String(lit.value)}`,
          props: { ...base, [field.name]: lit.value },
        });
      }
    }
  }

  // 2. Flip boolean state flags (disabled, loading, active, error — skip Radix `asChild` Slot prop!)
  for (const field of component.props) {
    if (field.type.kind === "boolean" && field.name !== "asChild" && cases.length < maxCases - 3) {
      cases.push({
        label: `${field.name}=true`,
        props: { ...base, [field.name]: true },
      });
    }
  }

  // 3. Adversarial data stress cases
  const stringField = component.props.find(
    (p) =>
      (p.type.kind === "string" || p.type.kind === "reactNode") &&
      !/avatar|src|logo|image|href|url|class/i.test(p.name),
  );

  cases.push({
    label: "worst-case-long",
    props: buildPropsObject(component.props, "long"),
    stressedStringKey: stringField?.name,
  });

  cases.push({
    label: "empty-and-singular",
    props: buildPropsObject(component.props, "empty"),
  });

  cases.push({
    label: "i18n-rtl-emoji",
    props: buildPropsObject(component.props, "i18n"),
  });

  return cases.slice(0, maxCases);
}

/**
 * QuickCheck-style grapheme-cluster binary-search shrinker:
 * Reduces a failing string prop down to the shortest prefix that still triggers a violation.
 */
export async function shrinkFailingString(
  failingValue: string,
  stillFails: (candidate: string) => Promise<boolean>,
): Promise<string> {
  const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
  const graphemes = Array.from(segmenter.segment(failingValue), (s) => s.segment);
  if (graphemes.length <= 4) return failingValue;

  let lo = 1;
  let hi = graphemes.length;
  let best = failingValue;

  // At most 7 binary-search probes (~100ms total!)
  for (let iter = 0; iter < 7 && lo < hi; iter++) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = graphemes.slice(0, mid).join("");
    if (await stillFails(candidate)) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  return best;
}
