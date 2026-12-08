import { describe, expect, test } from "bun:test";
import { DEFAULT_VIEWPORTS } from "../src/config.ts";
import { formatCheckReport } from "../src/format.ts";
import type { CheckReport } from "../src/types.ts";

describe("formatCheckReport regression delta & viewport defaults", () => {
  test("DEFAULT_VIEWPORTS includes desktop 1280, laptop 1024, half-screen 768, and mobile 375", () => {
    expect(DEFAULT_VIEWPORTS.map((v) => `${v.name}:${v.width}`)).toEqual([
      "desktop:1280",
      "laptop:1024",
      "half-screen:768",
      "mobile:375",
    ]);
  });

  test("highlights newly introduced regressions and renders Delta summary", () => {
    const report: CheckReport = {
      url: "http://localhost:4512",
      durationMs: 4200,
      findings: [
        {
          id: "ugly-text-wrap:p@crushed+laptop:abcd1234",
          rule: "ugly-text-wrap",
          severity: "error",
          confidence: "measured",
          conditions: ["crushed-column", "laptop"],
          trigger: "laptop (1024x800)",
          where: { selector: "p", tag: "p", source: { file: "src/App.tsx", line: 38 } },
          instances: 1,
          symptom: "<p> crushed to 59px wide (5 stacked lines).",
          cause: "Wide sibling controls crush this heading.",
          evidence: { widthPx: 59 },
          isRegression: true,
        },
      ],
      suppressed: [],
      unusedExpects: [],
      unreasonedIgnores: [],
      delta: { fixed: 2, introduced: 1, remaining: 0 },
      summary: {
        errors: 1,
        warnings: 0,
        suppressed: 0,
        unusedExpects: 0,
        rulesRun: ["ugly-text-wrap"],
      },
    };

    const text = formatCheckReport(report, { color: false });
    expect(text).toContain("[ugly-text-wrap] [NEW REGRESSION]");
    expect(text).toContain("Delta:   2 fixed · 1 new · 0 remaining");
    expect(text).toContain("Last edit introduced 1 new violation(s)");
  });
});
