import {
  apcaContrast,
  isValidHexColor,
  normalizeHex,
  round1,
  round2,
  suggestContrastFix,
  wcagContrast,
  type ContrastSuggestion,
  type HexColor,
} from './color.ts';

export type ThemeMode = 'light' | 'dark';

export interface ModeTokens {
  surface: HexColor;
  surfaceRaised: HexColor;
  surfaceSunken: HexColor;
  border: HexColor;
  borderStrong: HexColor;
  ink: HexColor;
  inkMuted: HexColor;
  inkSubtle: HexColor;
  accent: HexColor;
  accentHover: HexColor;
  inkOnAccent: HexColor;
  accentSoft: HexColor;
  inkOnAccentSoft: HexColor;
  danger: HexColor;
  inkOnDanger: HexColor;
  dangerSoft: HexColor;
  inkOnDangerSoft: HexColor;
  success: HexColor;
  inkOnSuccess: HexColor;
  warning: HexColor;
  inkOnWarning: HexColor;
  focusRing: HexColor;
}

export type ModeTokenKey = keyof ModeTokens;

export const REQUIRED_MODE_TOKEN_KEYS: readonly ModeTokenKey[] = [
  'surface',
  'surfaceRaised',
  'surfaceSunken',
  'border',
  'borderStrong',
  'ink',
  'inkMuted',
  'inkSubtle',
  'accent',
  'accentHover',
  'inkOnAccent',
  'accentSoft',
  'inkOnAccentSoft',
  'danger',
  'inkOnDanger',
  'dangerSoft',
  'inkOnDangerSoft',
  'success',
  'inkOnSuccess',
  'warning',
  'inkOnWarning',
  'focusRing',
] as const;

export interface SemanticPairSpec {
  id: string;
  fg: ModeTokenKey;
  bg: ModeTokenKey;
  usage: string;
  minWcag: number;
  minApca: number;
  adjustTarget: 'fg' | 'bg';
}

/**
 * Exhaustive semantic foreground/background contrast contract.
 * Every pair is verified in both `light` and `dark` modes at theme definition
 * and build time.
 */
export const SEMANTIC_TOKEN_PAIRS: readonly SemanticPairSpec[] = [
  // Primary body copy
  { id: 'ink-on-surface', fg: 'ink', bg: 'surface', usage: 'Primary text on page canvas', minWcag: 4.5, minApca: 60, adjustTarget: 'fg' },
  { id: 'ink-on-surfaceRaised', fg: 'ink', bg: 'surfaceRaised', usage: 'Primary text on cards/panels', minWcag: 4.5, minApca: 60, adjustTarget: 'fg' },
  { id: 'ink-on-surfaceSunken', fg: 'ink', bg: 'surfaceSunken', usage: 'Primary text on inputs/code', minWcag: 4.5, minApca: 60, adjustTarget: 'fg' },

  // Muted / secondary copy
  { id: 'inkMuted-on-surface', fg: 'inkMuted', bg: 'surface', usage: 'Secondary text on canvas', minWcag: 4.5, minApca: 55, adjustTarget: 'fg' },
  { id: 'inkMuted-on-surfaceRaised', fg: 'inkMuted', bg: 'surfaceRaised', usage: 'Secondary text on cards', minWcag: 4.5, minApca: 55, adjustTarget: 'fg' },
  { id: 'inkSubtle-on-surface', fg: 'inkSubtle', bg: 'surface', usage: 'Metadata/captions on canvas', minWcag: 4.5, minApca: 45, adjustTarget: 'fg' },
  { id: 'inkSubtle-on-surfaceRaised', fg: 'inkSubtle', bg: 'surfaceRaised', usage: 'Metadata/captions on cards', minWcag: 4.5, minApca: 45, adjustTarget: 'fg' },

  // Solid semantic fills (adjust bg when inkOn* is white/dark!)
  { id: 'inkOnAccent-on-accent', fg: 'inkOnAccent', bg: 'accent', usage: 'Primary button & active pill text', minWcag: 4.5, minApca: 60, adjustTarget: 'bg' },
  { id: 'inkOnAccent-on-accentHover', fg: 'inkOnAccent', bg: 'accentHover', usage: 'Primary button hover text', minWcag: 4.5, minApca: 60, adjustTarget: 'bg' },
  { id: 'inkOnDanger-on-danger', fg: 'inkOnDanger', bg: 'danger', usage: 'Destructive button & error badge text', minWcag: 4.5, minApca: 60, adjustTarget: 'bg' },
  { id: 'inkOnSuccess-on-success', fg: 'inkOnSuccess', bg: 'success', usage: 'Success badge text', minWcag: 4.5, minApca: 60, adjustTarget: 'bg' },
  { id: 'inkOnWarning-on-warning', fg: 'inkOnWarning', bg: 'warning', usage: 'Warning badge text', minWcag: 4.5, minApca: 60, adjustTarget: 'bg' },

  // Soft tinted banners & badges
  { id: 'inkOnAccentSoft-on-accentSoft', fg: 'inkOnAccentSoft', bg: 'accentSoft', usage: 'Soft accent badge/banner text', minWcag: 4.5, minApca: 60, adjustTarget: 'fg' },
  { id: 'inkOnDangerSoft-on-dangerSoft', fg: 'inkOnDangerSoft', bg: 'dangerSoft', usage: 'Soft danger alert text', minWcag: 4.5, minApca: 60, adjustTarget: 'fg' },

  // Interactive links, icons, focus rings & strong UI borders (WCAG 1.4.11 non-text 3:1)
  { id: 'accent-on-surface', fg: 'accent', bg: 'surface', usage: 'Interactive link/icon on canvas', minWcag: 3.0, minApca: 45, adjustTarget: 'fg' },
  { id: 'accent-on-surfaceRaised', fg: 'accent', bg: 'surfaceRaised', usage: 'Interactive link/icon on card', minWcag: 3.0, minApca: 45, adjustTarget: 'fg' },
  { id: 'focusRing-on-surface', fg: 'focusRing', bg: 'surface', usage: 'Focus ring visibility on canvas', minWcag: 3.0, minApca: 35, adjustTarget: 'fg' },
  { id: 'focusRing-on-surfaceRaised', fg: 'focusRing', bg: 'surfaceRaised', usage: 'Focus ring visibility on card', minWcag: 3.0, minApca: 35, adjustTarget: 'fg' },
  { id: 'borderStrong-on-surface', fg: 'borderStrong', bg: 'surface', usage: 'Form/control border on canvas', minWcag: 3.0, minApca: 25, adjustTarget: 'fg' },
] as const;

export interface ThemeTypography {
  sans: string;
  mono: string;
}

export interface ThemeInput {
  name: string;
  light: ModeTokens;
  dark: ModeTokens;
  typography?: Partial<ThemeTypography>;
  breakpoints?: readonly number[];
}

export interface PairCheckResult {
  mode: ThemeMode;
  pair: SemanticPairSpec;
  fgHex: HexColor;
  bgHex: HexColor;
  wcag: number;
  apca: number;
  apcaAbs: number;
  passed: boolean;
  suggestion: ContrastSuggestion | null;
}

export interface ContrastViolation extends PairCheckResult {
  passed: false;
  message: string;
}

export interface ThemeVerificationResult {
  valid: boolean;
  checkedPairs: number;
  results: PairCheckResult[];
  violations: ContrastViolation[];
}

export class ThemeContrastError extends Error {
  public readonly themeName: string;
  public readonly violations: readonly ContrastViolation[];

  constructor(themeName: string, violations: readonly ContrastViolation[]) {
    const lines = violations.map((v) => `  - ${v.message}`);
    super(
      `Creak Theme "${themeName}" failed compile-time WCAG 2.1 AA + APCA contrast verification (${violations.length} violation${violations.length === 1 ? '' : 's'}):\n${lines.join('\n')}`,
    );
    this.name = 'ThemeContrastError';
    this.themeName = themeName;
    this.violations = violations;
  }
}

export const DEFAULT_BREAKPOINTS: readonly number[] = [320, 599, 600, 768, 1024, 1280] as const;

export const DEFAULT_TYPOGRAPHY: ThemeTypography = {
  sans: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};

export const TOKEN_CSS_VAR_MAP: Readonly<Record<ModeTokenKey, `--creak-${string}`>> = {
  surface: '--creak-surface',
  surfaceRaised: '--creak-surface-raised',
  surfaceSunken: '--creak-surface-sunken',
  border: '--creak-border',
  borderStrong: '--creak-border-strong',
  ink: '--creak-ink',
  inkMuted: '--creak-ink-muted',
  inkSubtle: '--creak-ink-subtle',
  accent: '--creak-accent',
  accentHover: '--creak-accent-hover',
  inkOnAccent: '--creak-ink-on-accent',
  accentSoft: '--creak-accent-soft',
  inkOnAccentSoft: '--creak-ink-on-accent-soft',
  danger: '--creak-danger',
  inkOnDanger: '--creak-ink-on-danger',
  dangerSoft: '--creak-danger-soft',
  inkOnDangerSoft: '--creak-ink-on-danger-soft',
  success: '--creak-success',
  inkOnSuccess: '--creak-ink-on-success',
  warning: '--creak-warning',
  inkOnWarning: '--creak-ink-on-warning',
  focusRing: '--creak-focus-ring',
} as const;

export type TokenCssVar = `var(--creak-${string})`;

export function tokenVar(key: ModeTokenKey): TokenCssVar {
  return `var(${TOKEN_CSS_VAR_MAP[key]})` as TokenCssVar;
}

/**
 * Strongly-typed CSS variable references for component styles.
 * Components consume `tokens.accent` instead of raw hex strings.
 */
export const tokens: Readonly<Record<ModeTokenKey, TokenCssVar>> = Object.freeze(
  Object.fromEntries(
    REQUIRED_MODE_TOKEN_KEYS.map((key) => [key, tokenVar(key)]),
  ) as Record<ModeTokenKey, TokenCssVar>,
);

function normalizeModeTokens(mode: ThemeMode, raw: ModeTokens): ModeTokens {
  const out = {} as Record<ModeTokenKey, HexColor>;
  for (const key of REQUIRED_MODE_TOKEN_KEYS) {
    const val = raw[key];
    if (typeof val !== 'string' || !isValidHexColor(val)) {
      throw new Error(
        `Theme token "${mode}.${key}" must be a valid hex color (e.g. #1a2b3c), received: ${String(val)}`,
      );
    }
    out[key] = normalizeHex(val);
  }
  return Object.freeze(out) as ModeTokens;
}

/**
 * Verifies every semantic (fg, bg) token pair in both light and dark modes
 * against WCAG 2.1 AA and APCA thresholds without throwing.
 */
export function verifyTheme(input: ThemeInput): ThemeVerificationResult {
  const modes: readonly [ThemeMode, ModeTokens][] = [
    ['light', normalizeModeTokens('light', input.light)],
    ['dark', normalizeModeTokens('dark', input.dark)],
  ];

  const results: PairCheckResult[] = [];
  const violations: ContrastViolation[] = [];

  for (const [mode, modeTokens] of modes) {
    for (const pair of SEMANTIC_TOKEN_PAIRS) {
      const fgHex = modeTokens[pair.fg];
      const bgHex = modeTokens[pair.bg];
      const wcag = round2(wcagContrast(fgHex, bgHex));
      const apca = round1(apcaContrast(fgHex, bgHex));
      const apcaAbs = round1(Math.abs(apca));
      const passed = wcag >= pair.minWcag && apcaAbs >= pair.minApca;

      if (passed) {
        results.push({
          mode,
          pair,
          fgHex,
          bgHex,
          wcag,
          apca,
          apcaAbs,
          passed: true,
          suggestion: null,
        });
      } else {
        const suggestion = suggestContrastFix({
          fg: fgHex,
          bg: bgHex,
          adjustTarget: pair.adjustTarget,
          minWcag: pair.minWcag,
          minApca: pair.minApca,
        });

        const failedMetrics: string[] = [];
        if (wcag < pair.minWcag) {
          failedMetrics.push(`WCAG ${wcag.toFixed(2)}:1 < ${pair.minWcag.toFixed(1)}:1`);
        }
        if (apcaAbs < pair.minApca) {
          failedMetrics.push(`APCA Lc ${apcaAbs.toFixed(1)} < ${pair.minApca}`);
        }

        const tokenToFix = suggestion?.tokenSide === 'bg' ? pair.bg : pair.fg;
        const fixText = suggestion
          ? `Fix: ${suggestion.action} ${suggestion.tokenSide} token "${mode}.${tokenToFix}" from ${suggestion.from} -> ${suggestion.to} (WCAG ${suggestion.resultingWcag.toFixed(2)}:1, APCA Lc ${suggestion.resultingApca.toFixed(1)}).`
          : `Fix: increase luminance separation between "${mode}.${pair.fg}" and "${mode}.${pair.bg}".`;

        const violation: ContrastViolation = {
          mode,
          pair,
          fgHex,
          bgHex,
          wcag,
          apca,
          apcaAbs,
          passed: false,
          suggestion,
          message: `[${mode}] ${pair.fg} (${fgHex}) on ${pair.bg} (${bgHex}) [${pair.usage}] failed ${failedMetrics.join(' & ')}. ${fixText}`,
        };

        results.push(violation);
        violations.push(violation);
      }
    }
  }

  return {
    valid: violations.length === 0,
    checkedPairs: results.length,
    results,
    violations,
  };
}

export interface VerifiedTheme {
  readonly __brand: 'CreakVerifiedTheme';
  readonly name: string;
  readonly light: ModeTokens;
  readonly dark: ModeTokens;
  readonly typography: ThemeTypography;
  readonly breakpoints: readonly number[];
  readonly verification: ThemeVerificationResult;
  readonly cssText: string;
  readonly tokens: Readonly<Record<ModeTokenKey, TokenCssVar>>;
}

export function generateThemeCss(
  light: ModeTokens,
  dark: ModeTokens,
  typography: ThemeTypography,
): string {
  const renderBlock = (modeTokens: ModeTokens): string =>
    REQUIRED_MODE_TOKEN_KEYS.map(
      (key) => `  ${TOKEN_CSS_VAR_MAP[key]}: ${modeTokens[key]};`,
    ).join('\n');

  return [
    `:root, [data-theme="light"] {`,
    `  color-scheme: light;`,
    `  --creak-font-sans: ${typography.sans};`,
    `  --creak-font-mono: ${typography.mono};`,
    renderBlock(light),
    `}`,
    ``,
    `[data-theme="dark"] {`,
    `  color-scheme: dark;`,
    renderBlock(dark),
    `}`,
    ``,
  ].join('\n');
}

export interface DefineThemeOptions {
  /**
   * Defaults to true. Throws ThemeContrastError if any semantic pair fails
   * WCAG 2.1 AA or APCA contrast verification.
   */
  strict?: boolean;
}

/**
 * Defines and verifies a CreakStart design token theme.
 * Throws `ThemeContrastError` immediately if any semantic (fg, bg) pair in
 * `light` or `dark` fails WCAG 2.1 AA or APCA contrast requirements.
 */
export function defineTheme(
  input: ThemeInput,
  options: DefineThemeOptions = {},
): VerifiedTheme {
  const light = normalizeModeTokens('light', input.light);
  const dark = normalizeModeTokens('dark', input.dark);
  const typography: ThemeTypography = {
    sans: input.typography?.sans ?? DEFAULT_TYPOGRAPHY.sans,
    mono: input.typography?.mono ?? DEFAULT_TYPOGRAPHY.mono,
  };
  const breakpoints = Object.freeze(
    Array.from(new Set(input.breakpoints ?? DEFAULT_BREAKPOINTS)).sort((a, b) => a - b),
  );

  const verification = verifyTheme({ ...input, light, dark });

  if (options.strict !== false && !verification.valid) {
    throw new ThemeContrastError(input.name, verification.violations);
  }

  const cssText = generateThemeCss(light, dark, typography);

  return Object.freeze({
    __brand: 'CreakVerifiedTheme',
    name: input.name,
    light,
    dark,
    typography,
    breakpoints,
    verification,
    cssText,
    tokens,
  });
}

/**
 * Default verified Creak light/dark palette passing all 38 semantic WCAG 2.1 AA + APCA pairs.
 */
export const defaultCreakTheme = defineTheme({
  name: 'CreakDefault',
  light: {
    surface: '#f8fafc',
    surfaceRaised: '#ffffff',
    surfaceSunken: '#f1f5f9',
    border: '#cbd5e1',
    borderStrong: '#64748b',
    ink: '#0f172a',
    inkMuted: '#334155',
    inkSubtle: '#475569',
    accent: '#1d4ed8',
    accentHover: '#1e40af',
    inkOnAccent: '#ffffff',
    accentSoft: '#dbeafe',
    inkOnAccentSoft: '#1e3a8a',
    danger: '#bd112c',
    inkOnDanger: '#ffffff',
    dangerSoft: '#ffe4e6',
    inkOnDangerSoft: '#881337',
    success: '#156038',
    inkOnSuccess: '#ffffff',
    warning: '#92400e',
    inkOnWarning: '#ffffff',
    focusRing: '#1d4ed8',
  },
  dark: {
    surface: '#0b1120',
    surfaceRaised: '#111827',
    surfaceSunken: '#1e293b',
    border: '#334155',
    borderStrong: '#94a3b8',
    ink: '#f8fafc',
    inkMuted: '#cbd5e1',
    inkSubtle: '#94a3b8',
    accent: '#8ab3fb',
    accentHover: '#a3c4fc',
    inkOnAccent: '#090e1a',
    accentSoft: '#1e3a8a',
    inkOnAccentSoft: '#dbeafe',
    danger: '#b8112b',
    inkOnDanger: '#ffffff',
    dangerSoft: '#4c0519',
    inkOnDangerSoft: '#ffe4e6',
    success: '#166534',
    inkOnSuccess: '#ffffff',
    warning: '#9a3412',
    inkOnWarning: '#ffffff',
    focusRing: '#60a5fa',
  },
  breakpoints: [320, 599, 600, 768, 900, 1024, 1280],
});

/**
 * Applies a VerifiedTheme's CSS custom properties to the browser document and sets `data-theme`.
 */
export function applyThemeToDocument(
  theme: VerifiedTheme,
  mode: ThemeMode = 'light',
  doc: Document = document,
): void {
  const styleId = 'creak-theme-tokens';
  let styleEl = doc.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = styleId;
    doc.head.appendChild(styleEl);
  }
  styleEl.textContent = theme.cssText;
  doc.documentElement.setAttribute('data-theme', mode);
}
