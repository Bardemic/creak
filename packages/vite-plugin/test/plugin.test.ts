import { describe, expect, test } from "bun:test";
import { transformJsxForBend } from "../src/index.ts";

describe("@bend/vite-plugin JSX transform", () => {
  test("stamps data-bend-src with component name and compiles @bend-ignore / @bend-expect", () => {
    const src = [
      "export function MemberCard() {",
      "  return (",
      "    <div className=\"flex\">",
      "      {/* @bend-ignore state-contrast@hover -- intentional watermark */}",
      "      <button className=\"btn\">Save</button>",
      "      {/* @bend-expect numeric-jitter -- temporary */}",
      "      <span>123</span>",
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const res = transformJsxForBend(src, "/repo/src/MemberCard.tsx", "/repo");
    expect(res.changed).toBe(true);
    expect(res.code).toContain('data-bend-src="src/MemberCard.tsx:3:5@MemberCard"');
    expect(res.code).toContain(
      'data-bend-ignore="state-contrast@hover -- intentional watermark"',
    );
    expect(res.code).toContain('data-bend-expect="numeric-jitter -- temporary"');
  });
});
