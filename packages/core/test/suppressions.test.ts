import { describe, expect, test } from "bun:test";
import { applySuppressions, parseSourceDirectives } from "../src/suppressions.ts";
import type { Finding } from "../src/types.ts";

function makeFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: "state-contrast:btn@hover+light",
    rule: "state-contrast",
    severity: "error",
    confidence: "measured",
    conditions: ["hover", "light"],
    trigger: "hover + light @ 1280x800",
    where: {
      selector: "button.save",
      tag: "button",
      text: "Save",
      source: { file: "src/App.tsx", line: 10, component: "SaveButton" },
    },
    instances: 1,
    symptom: "Text unreadable on hover",
    cause: "hover background turns light while text stays white",
    evidence: { lc: 4.1, wcag: 1.1 },
    ...overrides,
  };
}

describe("TS-style suppressions", () => {
  test("parses JSX @creak-ignore, @creak-expect, and @creak-ignore-file", () => {
    const code = [
      "/* @creak-ignore-file touch-hover -- desktop-only app */",
      "export function Demo() {",
      "  return (",
      "    <div>",
      "      {/* @creak-ignore state-contrast@hover -- intentional ghost fade */}",
      "      <button>Ghost</button>",
      "      {/* @creak-expect numeric-jitter -- migrating to tabular-nums */}",
      "      <span>123</span>",
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const parsed = parseSourceDirectives(code, "src/Demo.tsx");
    expect(parsed.fileIgnores).toHaveLength(1);
    expect(parsed.fileIgnores[0]?.rule).toBe("touch-hover");
    expect(parsed.fileIgnores[0]?.reason).toBe("desktop-only app");

    const line6 = parsed.lineDirectives.get(6);
    expect(line6).toHaveLength(1);
    expect(line6?.[0]?.rule).toBe("state-contrast");
    expect(line6?.[0]?.condition).toBe("hover");
    expect(line6?.[0]?.reason).toBe("intentional ghost fade");

    expect(parsed.allExpects).toHaveLength(1);
    expect(parsed.allExpects[0]?.rule).toBe("numeric-jitter");
  });

  test("condition-scoped @creak-ignore only suppresses matching condition", () => {
    const virtualFiles = {
      "src/App.tsx": [
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "      {/* @creak-ignore state-contrast@disabled -- muted by design */}",
        "      <button>Save</button>",
      ].join("\n"),
    };

    const hoverFinding = makeFinding({ conditions: ["hover", "light"] });
    const disabledFinding = makeFinding({
      id: "state-contrast:btn@disabled+light",
      conditions: ["disabled", "light"],
    });

    const result = applySuppressions([hoverFinding, disabledFinding], { virtualFiles });
    expect(result.active).toHaveLength(1);
    expect(result.active[0]?.id).toBe(hoverFinding.id);
    expect(result.suppressed).toHaveLength(1);
    expect(result.suppressed[0]?.finding.id).toBe(disabledFinding.id);
  });

  test("flags unused @creak-expect like @ts-expect-error", () => {
    const virtualFiles = {
      "src/App.tsx": [
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "      {/* @creak-expect state-contrast -- waiting on design */}",
        "      <button>Fixed Button</button>",
      ].join("\n"),
    };

    // Element now only has a different finding (not state-contrast), so @creak-expect is stale!
    const otherFinding = makeFinding({
      id: "control-text-wrap:btn@mobile",
      rule: "control-text-wrap",
      conditions: ["mobile"],
    });

    const result = applySuppressions([otherFinding], { virtualFiles });
    expect(result.active).toHaveLength(1);
    expect(result.unusedExpects).toHaveLength(1);
    expect(result.unusedExpects[0]?.rule).toBe("state-contrast");
  });

  test("tracks unreasoned ignores for --audit-ignores", () => {
    const finding = makeFinding({
      where: {
        selector: "button.save",
        tag: "button",
        domIgnores: ["state-contrast"],
      },
    });
    const result = applySuppressions([finding]);
    expect(result.active).toHaveLength(0);
    expect(result.suppressed).toHaveLength(1);
    expect(result.unreasonedIgnores).toHaveLength(1);
  });
});
