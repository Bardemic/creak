import { describe, expect, test } from "bun:test";
import {
  apcaContrast,
  compositeOver,
  parseCssColor,
  requiredContrastThresholds,
  suggestContrastingTextHex,
  wcagContrastRatio,
} from "../src/color.ts";

describe("color & APCA contrast", () => {
  test("parses rgb, rgba, and hex colors", () => {
    expect(parseCssColor("rgb(255, 255, 255)")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor("rgba(24, 24, 27, 0.5)")).toEqual({ r: 24, g: 24, b: 27, a: 0.5 });
    expect(parseCssColor("#f4f4f5")).toEqual({ r: 244, g: 244, b: 245, a: 1 });
    expect(parseCssColor("transparent")).toEqual({ r: 0, g: 0, b: 0, a: 0 });
  });

  test("parses Tailwind v4 oklch(), oklab(), color(srgb ...), and hsl() colors", () => {
    // Pure white and near-black in oklch
    const white = parseCssColor("oklch(1 0 0)")!;
    expect(white).toEqual({ r: 255, g: 255, b: 255, a: 1 });

    // Tailwind v4 zinc-500 ~ oklch(0.552 0.016 285.938) -> approx #71717b
    const zinc500 = parseCssColor("oklch(0.552 0.016 285.938)")!;
    expect(zinc500).not.toBeNull();
    expect(zinc500.r).toBeGreaterThan(105);
    expect(zinc500.r).toBeLessThan(125);
    expect(zinc500.a).toBe(1);

    // Alpha in oklch
    const translucent = parseCssColor("oklch(0.623 0.214 259.815 / 0.5)")!;
    expect(translucent).not.toBeNull();
    expect(translucent.a).toBeCloseTo(0.5, 2);

    // oklab & color(srgb) & hsl
    const labWhite = parseCssColor("oklab(1 0 0)")!;
    expect(labWhite).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    const srgbRed = parseCssColor("color(srgb 1 0 0 / 0.8)")!;
    expect(srgbRed).toEqual({ r: 255, g: 0, b: 0, a: 0.8 });
    const hslBlue = parseCssColor("hsl(240 100% 50%)")!;
    expect(hslBlue).toEqual({ r: 0, g: 0, b: 255, a: 1 });
  });

  test("white text on zinc-100 hover bg fails both APCA and WCAG", () => {
    const white = parseCssColor("#ffffff")!;
    const zinc100 = parseCssColor("#f4f4f5")!;
    expect(wcagContrastRatio(white, zinc100)).toBeLessThan(1.2);
    expect(Math.abs(apcaContrast(white, zinc100))).toBeLessThan(10);
  });

  test("black text on white bg has ~106 APCA Lc and 21 WCAG ratio", () => {
    const black = parseCssColor("#000000")!;
    const white = parseCssColor("#ffffff")!;
    expect(wcagContrastRatio(black, white)).toBeCloseTo(21, 1);
    expect(apcaContrast(black, white)).toBeGreaterThan(100);
  });

  test("light text on dark bg produces negative APCA Lc with high magnitude", () => {
    const white = parseCssColor("#fafafa")!;
    const zinc950 = parseCssColor("#09090b")!;
    const lc = apcaContrast(white, zinc950);
    expect(lc).toBeLessThan(-95);
  });

  test("alpha compositing blends translucent foreground over background", () => {
    const blended = compositeOver(
      { r: 0, g: 0, b: 0, a: 0.5 },
      { r: 255, g: 255, b: 255, a: 1 },
    );
    expect(Math.round(blended.r)).toBe(128);
    expect(blended.a).toBe(1);
  });

  test("disabled controls get lower contrast floor than enabled body text", () => {
    const enabled = requiredContrastThresholds({ fontSizePx: 14, fontWeight: 400 });
    const disabled = requiredContrastThresholds({ fontSizePx: 14, fontWeight: 400, disabled: true });
    expect(disabled.minApcaLc).toBeLessThan(enabled.minApcaLc);
    expect(disabled.minWcag).toBeLessThan(enabled.minWcag);
  });

  test("suggests dark ink on light surface and light ink on dark surface", () => {
    expect(suggestContrastingTextHex(parseCssColor("#f4f4f5")!)).toBe("#18181b");
    expect(suggestContrastingTextHex(parseCssColor("#18181b")!)).toBe("#fafafa");
  });

  test("strictA11y accepts readable Tailwind dark slate-400 on slate-900 while still catching WCAG AA & APCA polarity failures", () => {
    const t = requiredContrastThresholds({ fontSizePx: 12, fontWeight: 500, strictA11y: true });
    // Tailwind slate-400 (#90a1b9) on slate-900 (#0f172b): WCAG 6.8:1, APCA Lc ~51 -> passes strictA11y
    const slate400 = parseCssColor("#90a1b9")!;
    const slate900 = parseCssColor("#0f172b")!;
    expect(wcagContrastRatio(slate400, slate900)).toBeGreaterThanOrEqual(t.minWcag);
    expect(Math.abs(apcaContrast(slate400, slate900))).toBeGreaterThanOrEqual(t.minApcaLc);

    // Emerald-600 (#009966) on white (#ffffff): WCAG 3.69:1 < 4.5 -> fails strictA11y WCAG AA
    expect(wcagContrastRatio(parseCssColor("#009966")!, parseCssColor("#ffffff")!)).toBeLessThan(t.minWcag);

    // Red-500 (#ef4444) on pure black (#000000): WCAG 5.26:1 >= 4.5, APCA Lc ~38 < 45 -> fails strictA11y APCA polarity trap
    expect(Math.abs(apcaContrast(parseCssColor("#ef4444")!, parseCssColor("#000000")!))).toBeLessThan(t.minApcaLc);
  });
});
