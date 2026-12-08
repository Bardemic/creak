import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { analyzeCSS, analyzeJSX, jsxProgram } from "@creak/compiler";
import { defaultCreakTheme } from "@creak/theme";
import * as ui from "@creak/ui";

describe("@creak/ui — invariant-safe primitives & compiler self-check", () => {
  test("exports core layout, navigation, typography, and dialog primitives", () => {
    expect(typeof ui.Row).toBe("function");
    expect(typeof ui.Cluster).toBe("function");
    expect(typeof ui.Icon).toBe("function");
    expect(typeof ui.FieldGrid).toBe("function");
    expect(typeof ui.FieldRow).toBe("function");
    expect(ui.NavLink).toBeTruthy();
    expect(ui.ActionButton).toBeTruthy();
    expect(typeof ui.ScrollTabs).toBe("function");
    expect(typeof ui.Tab).toBe("function");
    expect(typeof ui.Text).toBe("function");
    expect(typeof ui.Dialog).toBe("function");
  });

  test("@creak/ui styles.css and index.tsx pass @creak/compiler with 0 findings", () => {
    const uiDir = path.resolve(import.meta.dir, "../src");
    const cssText = readFileSync(path.join(uiDir, "styles.css"), "utf8");
    const tsxText = readFileSync(path.join(uiDir, "index.tsx"), "utf8");
    const files = [
      { file: "packages/ui/src/styles.css", text: cssText },
      { file: "packages/ui/src/index.tsx", text: tsxText },
    ];
    const css = analyzeCSS(files);
    const program = jsxProgram(files);
    const jsx = analyzeJSX(files[1]!, css.classes, program);

    expect(css.findings).toEqual([]);
    expect(jsx.findings).toEqual([]);
    // Verify ScrollTabs inset focus connects cleanly to @creak/theme's --creak-focus-ring
    expect(cssText).toContain("--creak-focus-ring");
    expect(defaultCreakTheme.cssText).toContain("--creak-focus-ring:");
  });
});
