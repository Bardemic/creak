import { describe, expect, test } from "bun:test";
import { transformJsxForCreak } from "../src/index.ts";

describe("@creak/vite-plugin JSX transform", () => {
  test("stamps data-creak-src with component name and compiles @creak-ignore / @creak-expect", () => {
    const src = [
      "export function MemberCard() {",
      "  return (",
      "    <div className=\"flex\">",
      "      {/* @creak-ignore state-contrast@hover -- intentional watermark */}",
      "      <button className=\"btn\">Save</button>",
      "      {/* @creak-expect numeric-jitter -- temporary */}",
      "      <span>123</span>",
      "    </div>",
      "  );",
      "}",
    ].join("\n");

    const res = transformJsxForCreak(src, "/repo/src/MemberCard.tsx", "/repo");
    expect(res.changed).toBe(true);
    expect(res.code).toContain('data-creak-src="src/MemberCard.tsx:3:5@MemberCard"');
    expect(res.code).toContain(
      'data-creak-ignore="state-contrast@hover -- intentional watermark"',
    );
    expect(res.code).toContain('data-creak-expect="numeric-jitter -- temporary"');
  });
});
