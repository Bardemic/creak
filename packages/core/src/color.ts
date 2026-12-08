export interface RGBA {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

function parseAlpha(raw: string | undefined): number {
  if (raw === undefined || raw === "none") return 1;
  if (raw.endsWith("%")) return clamp(Number(raw.slice(0, -1)) / 100, 0, 1);
  return clamp(Number(raw), 0, 1);
}

function parseAngleDeg(raw: string): number {
  if (raw === "none") return 0;
  if (raw.endsWith("rad")) return (Number(raw.slice(0, -3)) * 180) / Math.PI;
  if (raw.endsWith("turn")) return Number(raw.slice(0, -4)) * 360;
  if (raw.endsWith("grad")) return Number(raw.slice(0, -4)) * 0.9;
  if (raw.endsWith("deg")) return Number(raw.slice(0, -3));
  return Number(raw);
}

function linearToSrgb255(lin: number): number {
  const c = clamp(lin, 0, 1);
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return clamp(Math.round(s * 255), 0, 255);
}

/**
 * Converts Oklab (L in 0..1, a, b) to clamped 8-bit sRGB RGBA.
 * Reference: Björn Ottosson / CSS Color Level 4 §12.2.
 */
function oklabToSrgb(L: number, a: number, b: number, alpha: number): RGBA {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const linR = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const linG = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const linB = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return {
    r: linearToSrgb255(linR),
    g: linearToSrgb255(linG),
    b: linearToSrgb255(linB),
    a: clamp(alpha, 0, 1),
  };
}

/**
 * Parses CSS rgb(), rgba(), hex, hsl(), oklch(), oklab(), and color(srgb/srgb-linear/display-p3)
 * into 8-bit sRGB RGBA (full CSS Color Level 4 / Tailwind v4 support).
 */
export function parseCssColor(input: string): RGBA | null {
  const s = input.trim().toLowerCase();
  if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

  const rgbMatch = s.match(
    /^rgba?\(\s*([\d.]+%?|none)\s*[,\s]\s*([\d.]+%?|none)\s*[,\s]\s*([\d.]+%?|none)(?:\s*[,/]\s*([\d.]+%?|none))?\s*\)$/,
  );
  if (rgbMatch) {
    const parseChan = (v: string) => {
      if (v === "none") return 0;
      return v.endsWith("%") ? (Number(v.slice(0, -1)) / 100) * 255 : Number(v);
    };
    return {
      r: clamp(Math.round(parseChan(rgbMatch[1]!)), 0, 255),
      g: clamp(Math.round(parseChan(rgbMatch[2]!)), 0, 255),
      b: clamp(Math.round(parseChan(rgbMatch[3]!)), 0, 255),
      a: parseAlpha(rgbMatch[4]),
    };
  }

  const hexMatch = s.match(/^#([0-9a-f]{3,8})$/);
  if (hexMatch) {
    const hex = hexMatch[1]!;
    if (hex.length === 3 || hex.length === 4) {
      const r = parseInt(hex[0]! + hex[0]!, 16);
      const g = parseInt(hex[1]! + hex[1]!, 16);
      const b = parseInt(hex[2]! + hex[2]!, 16);
      const a = hex.length === 4 ? parseInt(hex[3]! + hex[3]!, 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
  }

  // oklch(L C H [/ alpha]) — Tailwind v4 default color space!
  const oklchMatch = s.match(
    /^oklch\(\s*([+-]?[\d.]+%?|none)\s+([+-]?[\d.]+%?|none)\s+([+-]?[\d.]+(?:deg|rad|turn|grad)?|none)(?:\s*\/\s*([\d.]+%?|none))?\s*\)$/,
  );
  if (oklchMatch) {
    const rawL = oklchMatch[1]!;
    const rawC = oklchMatch[2]!;
    const rawH = oklchMatch[3]!;
    const L = rawL === "none" ? 0 : rawL.endsWith("%") ? Number(rawL.slice(0, -1)) / 100 : Number(rawL);
    const C = rawC === "none" ? 0 : rawC.endsWith("%") ? (Number(rawC.slice(0, -1)) / 100) * 0.4 : Number(rawC);
    const hRad = (parseAngleDeg(rawH) * Math.PI) / 180;
    return oklabToSrgb(L, C * Math.cos(hRad), C * Math.sin(hRad), parseAlpha(oklchMatch[4]));
  }

  // oklab(L a b [/ alpha])
  const oklabMatch = s.match(
    /^oklab\(\s*([+-]?[\d.]+%?|none)\s+([+-]?[\d.]+%?|none)\s+([+-]?[\d.]+%?|none)(?:\s*\/\s*([\d.]+%?|none))?\s*\)$/,
  );
  if (oklabMatch) {
    const parseL = (v: string) => (v === "none" ? 0 : v.endsWith("%") ? Number(v.slice(0, -1)) / 100 : Number(v));
    const parseAB = (v: string) => (v === "none" ? 0 : v.endsWith("%") ? (Number(v.slice(0, -1)) / 100) * 0.4 : Number(v));
    return oklabToSrgb(
      parseL(oklabMatch[1]!),
      parseAB(oklabMatch[2]!),
      parseAB(oklabMatch[3]!),
      parseAlpha(oklabMatch[4]),
    );
  }

  // color(srgb r g b [/ alpha]), color(srgb-linear ...), color(display-p3 ...)
  const colorFnMatch = s.match(
    /^color\(\s*(srgb|srgb-linear|display-p3)\s+([+-]?[\d.]+%?|none)\s+([+-]?[\d.]+%?|none)\s+([+-]?[\d.]+%?|none)(?:\s*\/\s*([\d.]+%?|none))?\s*\)$/,
  );
  if (colorFnMatch) {
    const space = colorFnMatch[1]!;
    const parseUnit = (v: string) => (v === "none" ? 0 : v.endsWith("%") ? Number(v.slice(0, -1)) / 100 : Number(v));
    const c1 = parseUnit(colorFnMatch[2]!);
    const c2 = parseUnit(colorFnMatch[3]!);
    const c3 = parseUnit(colorFnMatch[4]!);
    const a = parseAlpha(colorFnMatch[5]);
    if (space === "srgb") {
      return {
        r: clamp(Math.round(c1 * 255), 0, 255),
        g: clamp(Math.round(c2 * 255), 0, 255),
        b: clamp(Math.round(c3 * 255), 0, 255),
        a,
      };
    }
    if (space === "srgb-linear") {
      return {
        r: linearToSrgb255(c1),
        g: linearToSrgb255(c2),
        b: linearToSrgb255(c3),
        a,
      };
    }
    // display-p3 -> linear display-p3 -> linear sRGB -> sRGB
    const lin = (x: number) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
    const lr = lin(c1), lg = lin(c2), lb = lin(c3);
    const sLinR = 1.2249401 * lr - 0.2249401 * lg;
    const sLinG = -0.0420569 * lr + 1.0420569 * lg;
    const sLinB = -0.0196376 * lr - 0.078636 * lg + 1.0982736 * lb;
    return {
      r: linearToSrgb255(sLinR),
      g: linearToSrgb255(sLinG),
      b: linearToSrgb255(sLinB),
      a,
    };
  }

  // hsl() / hsla()
  const hslMatch = s.match(
    /^hsla?\(\s*([+-]?[\d.]+(?:deg|rad|turn|grad)?|none)\s*[,\s]\s*([\d.]+%|none)\s*[,\s]\s*([\d.]+%|none)(?:\s*[,/]\s*([\d.]+%?|none))?\s*\)$/,
  );
  if (hslMatch) {
    const h = ((parseAngleDeg(hslMatch[1]!) % 360) + 360) % 360;
    const sat = hslMatch[2] === "none" ? 0 : Number(hslMatch[2]!.slice(0, -1)) / 100;
    const lit = hslMatch[3] === "none" ? 0 : Number(hslMatch[3]!.slice(0, -1)) / 100;
    const c = (1 - Math.abs(2 * lit - 1)) * sat;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lit - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return {
      r: clamp(Math.round((r + m) * 255), 0, 255),
      g: clamp(Math.round((g + m) * 255), 0, 255),
      b: clamp(Math.round((b + m) * 255), 0, 255),
      a: parseAlpha(hslMatch[4]),
    };
  }

  return null;
}

export function formatHex(c: RGBA): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

/**
 * Alpha-composites `fg` over opaque or translucent `bg`.
 */
export function compositeOver(fg: RGBA, bg: RGBA): RGBA {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a <= 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
    a,
  };
}

function linearizeSrgb(channel255: number): number {
  const c = clamp(channel255 / 255, 0, 1);
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * WCAG 2.1 relative luminance (0..1).
 */
export function relativeLuminance(c: RGBA): number {
  return (
    0.2126 * linearizeSrgb(c.r) +
    0.7152 * linearizeSrgb(c.g) +
    0.0722 * linearizeSrgb(c.b)
  );
}

/**
 * WCAG 2.1 contrast ratio (1..21).
 */
export function wcagContrastRatio(fg: RGBA, bg: RGBA): number {
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * APCA-W3 0.0.98G-4g lightness contrast (Lc, signed roughly -108..+106).
 * Positive = dark text on light background; negative = light text on dark background.
 * Magnitude |Lc| determines perceptual legibility.
 */
export function apcaContrast(text: RGBA, bg: RGBA): number {
  const effectiveText = text.a < 1 ? compositeOver(text, bg) : text;

  const sRco = 0.2126729;
  const sGco = 0.7151522;
  const sBco = 0.072175;
  const mainTRC = 2.4;

  const blkThrs = 0.022;
  const blkClmp = 1.414;

  const normBG = 0.56;
  const normTXT = 0.57;
  const revTXT = 0.62;
  const revBG = 0.65;

  const scaleBoW = 1.14;
  const scaleWoB = 1.14;
  const loBoWoffset = 0.027;
  const loWoBoffset = 0.027;
  const loClip = 0.1;
  const deltaYmin = 0.0005;

  const toY = (c: RGBA) =>
    sRco * Math.pow(clamp(c.r / 255, 0, 1), mainTRC) +
    sGco * Math.pow(clamp(c.g / 255, 0, 1), mainTRC) +
    sBco * Math.pow(clamp(c.b / 255, 0, 1), mainTRC);

  let txtY = toY(effectiveText);
  let bgY = toY(bg);

  if (txtY < blkThrs) txtY += Math.pow(blkThrs - txtY, blkClmp);
  if (bgY < blkThrs) bgY += Math.pow(blkThrs - bgY, blkClmp);

  if (Math.abs(bgY - txtY) < deltaYmin) return 0;

  let sapc = 0;
  let outputContrast = 0;

  if (bgY > txtY) {
    // Dark text on light background (BoW)
    sapc = (Math.pow(bgY, normBG) - Math.pow(txtY, normTXT)) * scaleBoW;
    outputContrast = sapc < loClip ? 0 : sapc - loBoWoffset;
  } else {
    // Light text on dark background (WoB)
    sapc = (Math.pow(bgY, revBG) - Math.pow(txtY, revTXT)) * scaleWoB;
    outputContrast = sapc > -loClip ? 0 : sapc + loWoBoffset;
  }

  return outputContrast * 100;
}

/**
 * Returns required APCA |Lc| and WCAG 2.1 minimum thresholds scaled by font size & weight.
 *
 * By default (`strictA11y: false`), targets genuinely unreadable/broken UI text (e.g. invisible
 * hover states or washed-out gradients) rather than nagging about brand accent links at Lc 52-59.
 * Pass `strictA11y: true` (`--strict-a11y`) for full WCAG AA / APCA Lc 60 compliance auditing.
 */
export function requiredContrastThresholds(opts: {
  fontSizePx: number;
  fontWeight: number;
  disabled?: boolean;
  strictA11y?: boolean;
}): { minApcaLc: number; minWcag: number } {
  if (opts.disabled) {
    return opts.strictA11y
      ? { minApcaLc: 22, minWcag: 2.0 }
      : { minApcaLc: 15, minWcag: 1.5 };
  }
  const isLarge =
    opts.fontSizePx >= 24 || (opts.fontSizePx >= 18.66 && opts.fontWeight >= 700);

  if (!opts.strictA11y) {
    // High-signal mode: require BOTH APCA and WCAG to agree so brand accent links (e.g. blue-400 at 6.9:1 / Lc 51)
    // pass cleanly while genuinely dim text (e.g. zinc-500 on zinc-900 at 3.67:1 / Lc 27) is reliably caught.
    if (isLarge) return { minApcaLc: 35, minWcag: 3.0 };
    return { minApcaLc: 45, minWcag: 4.5 };
  }

  if (isLarge) {
    return { minApcaLc: 35, minWcag: 3.0 };
  }
  return { minApcaLc: 45, minWcag: 4.5 };
}

/**
 * Picks the nearest passing shade of the current foreground color (preserving visual hierarchy
 * so muted labels stay muted instead of jumping to pure #fafafa/#18181b), falling back to
 * zinc-900 / zinc-50 when no current foreground is given or when contrast collapse is total.
 */
export function suggestContrastingTextHex(
  bg: RGBA,
  currentFg?: RGBA,
  opts?: { minApcaLc?: number; minWcag?: number },
): string {
  const darkInk: RGBA = { r: 24, g: 24, b: 27, a: 1 }; // zinc-900
  const lightInk: RGBA = { r: 250, g: 250, b: 250, a: 1 }; // zinc-50
  const lcDark = Math.abs(apcaContrast(darkInk, bg));
  const lcLight = Math.abs(apcaContrast(lightInk, bg));
  const pole = lcDark >= lcLight ? darkInk : lightInk;

  if (!currentFg) return formatHex(pole);

  const targetLc = (opts?.minApcaLc ?? 45) + 4; // small headroom above threshold
  const targetWcag = (opts?.minWcag ?? 4.5) + 0.3;

  // Walk from currentFg toward the contrasting pole in 24 steps and pick the closest passing shade
  for (let step = 1; step <= 24; step++) {
    const t = step / 24;
    const cand: RGBA = {
      r: Math.round(currentFg.r + (pole.r - currentFg.r) * t),
      g: Math.round(currentFg.g + (pole.g - currentFg.g) * t),
      b: Math.round(currentFg.b + (pole.b - currentFg.b) * t),
      a: 1,
    };
    const lc = Math.abs(apcaContrast(cand, bg));
    const wcag = wcagContrastRatio(cand, bg);
    if (lc >= targetLc && wcag >= targetWcag) {
      return formatHex(cand);
    }
  }
  return formatHex(pole);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
