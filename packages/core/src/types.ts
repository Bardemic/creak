export type RuleId =
  | "state-contrast"
  | "missing-focus-indicator"
  | "flex-truncate-min-w"
  | "flex-item-squish"
  | "control-text-wrap"
  | "ugly-text-wrap"
  | "pluralization-bug"
  | "line-height-clip"
  | "text-collision"
  | "silent-text-clip"
  | "container-overflow"
  | "numeric-jitter"
  | "unsized-media"
  | "layout-shift"
  | "interaction-shift"
  | "horizontal-overflow"
  | "mobile-input-zoom"
  | "hit-target"
  | "touch-hover"
  | "clipped-focus"
  | "nested-focus-ring"
  | "nested-interactive"
  | "dead-control"
  | "layout-animation"
  | "row-column-misalignment"
  | "icon-text-misalignment"
  | "control-inset-alignment"
  | "inconsistent-sibling-controls"
  | "ragged-card-heights"
  | "nested-border-radius"
  | "truncated-without-tooltip"
  | "viewport-100vh"
  | "unused-expect";

export type RuleCategory =
  | "state-contrast"
  | "data-stress"
  | "layout-shift"
  | "viewport-touch"
  | "clipping-motion"
  | "visual-rhythm"
  | "suppression";

export type Severity = "error" | "warn" | "off";

export type Confidence = "measured" | "inferred" | "static";

export interface RuleDefinition {
  id: RuleId;
  category: RuleCategory;
  title: string;
  description: string;
  defaultSeverity: Severity;
  confidence: Confidence;
  /** Which probe group executes this rule in Tier 1. */
  probe:
    | "contrast"
    | "text-stress"
    | "typography-wrap"
    | "collision-clip"
    | "layout-shift"
    | "viewport-touch"
    | "dead-control"
    | "clipping-motion"
    | "visual-rhythm"
    | "static"
    | "meta";
}

export interface SourceLocation {
  /** Workspace-relative or absolute file path. */
  file: string;
  line: number;
  column?: number;
  component?: string;
  /** Raw dev-server script URL for exact source-map resolution in Node. */
  rawUrl?: string;
  /** True when captured from React 18 `_debugSource` (which may carry a constant Vite Refresh preamble offset). */
  fromDebugSource?: boolean;
}

export interface ElementRef {
  selector: string;
  tag: string;
  text?: string;
  classes?: string;
  source?: SourceLocation;
  /** Inline suppression attributes stamped by @creak/vite-plugin or authored directly in HTML. */
  domIgnores?: string[];
  domExpects?: string[];
}

export interface CounterfactualFix {
  verified: boolean;
  hint: string;
  /** Measured metric after applying the fix live in CDP. */
  after?: Record<string, string | number | boolean>;
  /** Any new finding IDs introduced by the candidate patch. */
  regressions?: string[];
}

export interface Finding {
  /** Deterministic, stable ID suitable for `creak verify <id>`. */
  id: string;
  rule: RuleId;
  severity: Exclude<Severity, "off">;
  confidence: Confidence;
  /** Condition tags like `hover`, `dark`, `mobile`, `text-stress`, `cold-load`. */
  conditions: string[];
  /** Human-readable trigger summary, e.g. `hover + dark @ 1280x800`. */
  trigger: string;
  where: ElementRef;
  /** Deduplicated count of identical component/style instances. */
  instances: number;
  symptom: string;
  cause: string;
  evidence: Record<string, string | number | boolean | null | undefined>;
  fix?: CounterfactualFix;
  verifyCommand?: string;
  /** True when this finding was not present in the immediately preceding run against the same URL. */
  isRegression?: boolean;
  /** Optional path to an auto-annotated PNG screenshot when `--annotate <dir>` is enabled. */
  screenshotPath?: string;
}

export type SuppressionKind = "ignore" | "expect" | "ignore-file" | "config";

export interface SuppressionDirective {
  kind: SuppressionKind;
  /** Rule ID or `*` for all rules. */
  rule: RuleId | "*";
  /** Optional condition scope like `hover`, `dark`, `mobile`, `disabled`. */
  condition?: string;
  reason?: string;
  source?: {
    file: string;
    line: number;
  };
  /** Element selector/source for DOM-attribute directives. */
  elementSelector?: string;
}

export interface SuppressedFinding {
  finding: Finding;
  directive: SuppressionDirective;
}

export interface ConfigIgnoreEntry {
  rule: RuleId | "*";
  condition?: string;
  selector?: string;
  path?: string;
  component?: string;
  reason?: string;
}

export interface ViewportSpec {
  name: string;
  width: number;
  height: number;
  mobile?: boolean;
  hasTouch?: boolean;
}

export interface CreakConfig {
  rules?: Partial<Record<RuleId, Severity>>;
  ignore?: ConfigIgnoreEntry[];
  viewports?: ViewportSpec[];
  /** Color schemes to sweep during state checks. Defaults to ["light", "dark"]. */
  colorSchemes?: Array<"light" | "dark">;
  /** Fail exit code on "error" (default) or "warn". */
  failOn?: "error" | "warn";
  /** Report unused @creak-expect directives as errors. Defaults to true. */
  strictExpect?: boolean;
  /** Enable strict WCAG/APCA Lc 60 accessibility thresholds (default false: focuses on genuinely broken/unreadable UI). */
  strictA11y?: boolean;
  /** Optional workspace root used to resolve relative source paths and comments. */
  rootDir?: string;
}

export interface CheckReport {
  url: string;
  durationMs: number;
  findings: Finding[];
  suppressed: SuppressedFinding[];
  unusedExpects: SuppressionDirective[];
  /** Suppressions lacking a `-- reason` (surfaced by `--audit-ignores`). */
  unreasonedIgnores: SuppressionDirective[];
  /** Run-over-run regression delta compared against the prior check of the same URL. */
  delta?: {
    fixed: number;
    introduced: number;
    remaining: number;
  };
  summary: {
    errors: number;
    warnings: number;
    suppressed: number;
    unusedExpects: number;
    rulesRun: RuleId[];
  };
}

export interface VerifyReport {
  findingId: string;
  url: string;
  status: "fixed" | "still-failing" | "fixed-but-introduced";
  durationMs: number;
  remaining?: Finding;
  introduced?: Finding[];
}
