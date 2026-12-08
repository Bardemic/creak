import { describe, expect, test } from 'bun:test';
import {
  apcaContrast,
  defaultCreakTheme,
  defineTheme,
  generateThemeCss,
  SEMANTIC_TOKEN_PAIRS,
  ThemeContrastError,
  tokens,
  tokenVar,
  verifyTheme,
  wcagContrast,
  type ModeTokens,
} from '@creak/theme';

const VALID_LIGHT: ModeTokens = defaultCreakTheme.light;
const VALID_DARK: ModeTokens = defaultCreakTheme.dark;

describe('@creak/theme — WCAG 2.1 AA + APCA compile-time token gate', () => {
  test('computes accurate WCAG 2.1 contrast ratios', () => {
    expect(wcagContrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(wcagContrast('#ffffff', '#ffffff')).toBeCloseTo(1, 2);
    // Real-world StrataData coral bug: #ffffff on #f8455a fails WCAG AA (4.5:1)
    const coralRatio = wcagContrast('#ffffff', '#f8455a');
    expect(coralRatio).toBeGreaterThan(3.3);
    expect(coralRatio).toBeLessThan(3.8);
  });

  test('computes polarity-aware APCA-W3 Lc contrast and catches dark-on-dark failures WCAG misses', () => {
    // Dark text on light background -> positive Lc
    expect(apcaContrast('#0f172a', '#ffffff')).toBeGreaterThan(95);
    // Light text on dark background -> negative Lc
    expect(apcaContrast('#f8fafc', '#0b1120')).toBeLessThan(-95);
    // Dark blue #2563eb on dark navy #0b1120 passes WCAG 3:1 UI threshold (~3.8:1)
    // yet fails APCA perceptual contrast (|Lc| ~26 < 45)!
    expect(wcagContrast('#2563eb', '#0b1120')).toBeGreaterThan(3.0);
    expect(Math.abs(apcaContrast('#2563eb', '#0b1120'))).toBeLessThan(45);
  });

  test('catches bad coral #f8455a token and suggests darkening bg (NEVER #ffffff -> #fafafa)', () => {
    const badInput = {
      name: 'BrokenCoralTheme',
      light: {
        ...VALID_LIGHT,
        danger: '#f8455a' as const,
        inkOnDanger: '#ffffff' as const,
      },
      dark: VALID_DARK,
    };

    expect(() => defineTheme(badInput)).toThrow(ThemeContrastError);

    const report = verifyTheme(badInput);
    expect(report.valid).toBe(false);
    const coralViolation = report.violations.find(
      (v) => v.mode === 'light' && v.pair.id === 'inkOnDanger-on-danger',
    );
    expect(coralViolation).toBeDefined();
    expect(coralViolation!.suggestion).not.toBeNull();

    // Critical invariant: darken the bg token `danger`, NEVER suggest mutating #ffffff -> #fafafa
    expect(coralViolation!.suggestion!.tokenSide).toBe('bg');
    expect(coralViolation!.suggestion!.action).toBe('darken');
    expect(coralViolation!.suggestion!.from).toBe('#f8455a');
    expect(coralViolation!.suggestion!.to).not.toBe('#fafafa');
    expect(coralViolation!.suggestion!.resultingWcag).toBeGreaterThanOrEqual(4.5);
    expect(coralViolation!.suggestion!.resultingApca).toBeGreaterThanOrEqual(60);

    // Applying the suggested bg color makes the entire theme pass!
    const fixedTheme = defineTheme({
      ...badInput,
      light: {
        ...badInput.light,
        danger: coralViolation!.suggestion!.to,
      },
    });
    expect(fixedTheme.verification.valid).toBe(true);
  });

  test('adjusts fg (not page canvas surface) when muted body text fails contrast', () => {
    const report = verifyTheme({
      name: 'LowContrastMuted',
      light: {
        ...VALID_LIGHT,
        inkMuted: '#94a3b8', // too faint on #f8fafc
      },
      dark: VALID_DARK,
    });

    expect(report.valid).toBe(false);
    const mutedViolation = report.violations.find(
      (v) => v.mode === 'light' && v.pair.fg === 'inkMuted' && v.pair.bg === 'surface',
    );
    expect(mutedViolation).toBeDefined();
    expect(mutedViolation!.suggestion!.tokenSide).toBe('fg');
    expect(mutedViolation!.suggestion!.action).toBe('darken');
    expect(mutedViolation!.suggestion!.resultingWcag).toBeGreaterThanOrEqual(4.5);
  });

  test('defaultCreakTheme verifies all semantic pairs in both light and dark modes', () => {
    expect(defaultCreakTheme.verification.valid).toBe(true);
    expect(defaultCreakTheme.verification.violations).toHaveLength(0);
    expect(defaultCreakTheme.verification.checkedPairs).toBe(SEMANTIC_TOKEN_PAIRS.length * 2);
  });

  test('generates CSS custom properties and strict token variable references', () => {
    expect(tokenVar('surfaceRaised')).toBe('var(--creak-surface-raised)');
    expect(tokens.danger).toBe('var(--creak-danger)');
    const css = generateThemeCss(VALID_LIGHT, VALID_DARK, defaultCreakTheme.typography);
    expect(css).toContain(':root, [data-theme="light"]');
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain('--creak-danger: #bd112c;');
    expect(css).toContain('--creak-ink-on-danger: #ffffff;');
  });
});
