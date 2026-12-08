/**
 * Color math: sRGB parsing, WCAG 2.1 relative luminance & contrast ratio,
 * APCA-W3 (0.0.98G-4g) perceptual lightness contrast (Lc), and
 * smart contrast-fix suggestions that preserve intent.
 */

export type HexColor = `#${string}`;

export interface RgbColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
}

export interface HslColor {
  h: number; // 0..360
  s: number; // 0..1
  l: number; // 0..1
}

const HEX_6_RE = /^#([0-9a-fA-F]{6})$/;
const HEX_3_RE = /^#([0-9a-fA-F]{3})$/;

export function isValidHexColor(value: string): value is HexColor {
  return HEX_6_RE.test(value) || HEX_3_RE.test(value);
}

export function normalizeHex(hex: string): HexColor {
  const trimmed = hex.trim();
  const match3 = HEX_3_RE.exec(trimmed);
  if (match3 && match3[1]) {
    const [r, g, b] = match3[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase() as HexColor;
  }
  const match6 = HEX_6_RE.exec(trimmed);
  if (match6 && match6[1]) {
    return `#${match6[1].toLowerCase()}` as HexColor;
  }
  throw new Error(`Invalid hex color "${hex}". Expected 6-digit hex like #1a2b3c.`);
}

export function parseHex(hex: string): RgbColor {
  const norm = normalizeHex(hex);
  const num = Number.parseInt(norm.slice(1), 16);
  return {
    r: (num >> 16) & 0xff,
    g: (num >> 8) & 0xff,
    b: num & 0xff,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): HexColor {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const hex = [clampByte(r), clampByte(g), clampByte(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
  return `#${hex}` as HexColor;
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    case bn:
      h = (rn - gn) / d + 4;
      break;
  }
  return { h: h * 60, s, l };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hue < 60) {
    rn = c;
    gn = x;
  } else if (hue < 120) {
    rn = x;
    gn = c;
  } else if (hue < 180) {
    gn = c;
    bn = x;
  } else if (hue < 240) {
    gn = x;
    bn = c;
  } else if (hue < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }

  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}

/**
 * WCAG 2.1 sRGB relative luminance (0 = black, 1 = white).
 */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * WCAG 2.1 contrast ratio in [1, 21].
 */
export function wcagContrast(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * APCA-W3 0.0.98G-4g perceptual lightness contrast (Lc).
 * Positive Lc = dark text on light background; negative Lc = light text on dark background.
 */
export function apcaContrast(fgHex: string, bgHex: string): number {
  const fg = parseHex(fgHex);
  const bg = parseHex(bgHex);

  const srgbToY = ({ r, g, b }: RgbColor): number => {
    const rY = (r / 255) ** 2.4 * 0.2126729;
    const gY = (g / 255) ** 2.4 * 0.7151522;
    const bY = (b / 255) ** 2.4 * 0.072175;
    return rY + gY + bY;
  };

  const softClamp = (y: number): number =>
    y < 0.022 ? y + (0.022 - y) ** 1.414 : y;

  const txtY = softClamp(srgbToY(fg));
  const bgY = softClamp(srgbToY(bg));

  if (Math.abs(bgY - txtY) < 0.0005) {
    return 0;
  }

  const normBG = 0.56;
  const normTXT = 0.57;
  const revTXT = 0.62;
  const revBG = 0.65;
  const scaleBoW = 1.14;
  const scaleWoB = 1.14;
  const loConThresh = 0.1;
  const loConOffset = 0.027;

  if (bgY > txtY) {
    // Dark text on light background (positive Lc)
    const sapc = (bgY ** normBG - txtY ** normTXT) * scaleBoW;
    if (sapc < loConThresh) return 0;
    return (sapc - loConOffset) * 100;
  } else {
    // Light text on dark background (negative Lc)
    const sapc = (bgY ** revBG - txtY ** revTXT) * scaleWoB;
    if (sapc > -loConThresh) return 0;
    return (sapc + loConOffset) * 100;
  }
}

export interface ContrastSuggestion {
  tokenSide: 'fg' | 'bg';
  action: 'darken' | 'lighten';
  from: HexColor;
  to: HexColor;
  resultingWcag: number;
  resultingApca: number;
}

/**
 * Computes a concrete, intent-preserving color adjustment that satisfies BOTH
 * WCAG 2.1 AA and APCA thresholds.
 *
 * Key invariant:
 * - When `adjustTarget === 'bg'` (e.g. `#ffffff` text on `#f8455a` coral button/badge),
 *   we NEVER suggest mutating `#ffffff -> #fafafa` (which makes contrast worse or meaningless).
 *   Instead we darken `bg` (for light fg) or lighten `bg` (for dark fg) while preserving hue.
 * - When `adjustTarget === 'fg'` (e.g. text/accent on a fixed page surface),
 *   we darken `fg` on light surfaces or lighten `fg` on dark surfaces.
 */
export function suggestContrastFix(params: {
  fg: HexColor;
  bg: HexColor;
  adjustTarget: 'fg' | 'bg';
  minWcag: number;
  minApca: number;
}): ContrastSuggestion | null {
  const fg = normalizeHex(params.fg);
  const bg = normalizeHex(params.bg);
  const { adjustTarget, minWcag, minApca } = params;

  const passes = (candFg: HexColor, candBg: HexColor): boolean =>
    wcagContrast(candFg, candBg) >= minWcag &&
    Math.abs(apcaContrast(candFg, candBg)) >= minApca;

  const searchLightness = (
    baseHex: HexColor,
    direction: 'darken' | 'lighten',
    evaluate: (candidate: HexColor) => boolean,
  ): HexColor | null => {
    const hsl = rgbToHsl(parseHex(baseHex));
    const extreme = direction === 'darken' ? 0 : 1;
    const extremeHex = rgbToHex(hslToRgb({ h: hsl.h, s: hsl.s, l: extreme }));
    if (!evaluate(extremeHex)) {
      return null;
    }

    // Binary search for the closest lightness to the original that passes both WCAG & APCA.
    let failL = hsl.l;
    let passL = extreme;
    let bestHex: HexColor = extremeHex;

    for (let i = 0; i < 24; i++) {
      const midL = (failL + passL) / 2;
      const candHex = rgbToHex(hslToRgb({ h: hsl.h, s: hsl.s, l: midL }));
      if (evaluate(candHex)) {
        bestHex = candHex;
        passL = midL;
      } else {
        failL = midL;
      }
    }

    // Add a tiny safety margin step if rounding dropped just under threshold
    if (!evaluate(bestHex)) {
      const nudgeL = direction === 'darken' ? Math.max(0, passL - 0.008) : Math.min(1, passL + 0.008);
      bestHex = rgbToHex(hslToRgb({ h: hsl.h, s: hsl.s, l: nudgeL }));
    }

    return evaluate(bestHex) ? bestHex : null;
  };

  if (adjustTarget === 'bg') {
    const fgLum = relativeLuminance(fg);
    // Light ink (like #ffffff) -> darken bg; dark ink -> lighten bg
    const primaryDir: 'darken' | 'lighten' = fgLum >= 0.4 ? 'darken' : 'lighten';
    const found = searchLightness(bg, primaryDir, (candBg) => passes(fg, candBg));
    if (found) {
      return {
        tokenSide: 'bg',
        action: primaryDir,
        from: bg,
        to: found,
        resultingWcag: round2(wcagContrast(fg, found)),
        resultingApca: round1(Math.abs(apcaContrast(fg, found))),
      };
    }
    const fallbackDir: 'darken' | 'lighten' = primaryDir === 'darken' ? 'lighten' : 'darken';
    const fallbackFound = searchLightness(bg, fallbackDir, (candBg) => passes(fg, candBg));
    if (fallbackFound) {
      return {
        tokenSide: 'bg',
        action: fallbackDir,
        from: bg,
        to: fallbackFound,
        resultingWcag: round2(wcagContrast(fg, fallbackFound)),
        resultingApca: round1(Math.abs(apcaContrast(fg, fallbackFound))),
      };
    }
    return null;
  }

  // adjustTarget === 'fg'
  const bgLum = relativeLuminance(bg);
  const primaryDir: 'darken' | 'lighten' = bgLum >= 0.35 ? 'darken' : 'lighten';
  const found = searchLightness(fg, primaryDir, (candFg) => passes(candFg, bg));
  if (found) {
    return {
      tokenSide: 'fg',
      action: primaryDir,
      from: fg,
      to: found,
      resultingWcag: round2(wcagContrast(found, bg)),
      resultingApca: round1(Math.abs(apcaContrast(found, bg))),
    };
  }
  const fallbackDir: 'darken' | 'lighten' = primaryDir === 'darken' ? 'lighten' : 'darken';
  const fallbackFound = searchLightness(fg, fallbackDir, (candFg) => passes(candFg, bg));
  if (fallbackFound) {
    return {
      tokenSide: 'fg',
      action: fallbackDir,
      from: fg,
      to: fallbackFound,
      resultingWcag: round2(wcagContrast(fallbackFound, bg)),
      resultingApca: round1(Math.abs(apcaContrast(fallbackFound, bg))),
    };
  }
  return null;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
