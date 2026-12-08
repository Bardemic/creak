import { describe, expect, test } from "bun:test";
import { writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { analyzeReactComponents } from "../src/prop-analyzer.ts";
import { generateFuzzMatrix, shrinkFailingString } from "../src/matrix.ts";

describe("@creak/fuzz TS prop analyzer & matrix generator", () => {
  test("extracts union variants, booleans, and semantic string props from a TSX component", () => {
    const tmpFile = path.join(os.tmpdir(), `creak-fuzz-test-${Date.now()}.tsx`);
    writeFileSync(
      tmpFile,
      `
      export interface ActionCardProps {
        title: string;
        email: string;
        variant?: "primary" | "ghost" | "destructive";
        disabled?: boolean;
        count: number;
        onClick?: () => void;
      }
      export function ActionCard(props: ActionCardProps) {
        return <button>{props.title}</button>;
      }
      `,
      "utf8",
    );

    try {
      const comps = analyzeReactComponents(tmpFile);
      expect(comps).toHaveLength(1);
      expect(comps[0]?.name).toBe("ActionCard");
      const matrix = generateFuzzMatrix(comps[0]!);
      expect(matrix.some((c) => c.label === "baseline")).toBe(true);
      expect(matrix.some((c) => c.label === "variant=ghost")).toBe(true);
      expect(matrix.some((c) => c.label === "disabled=true")).toBe(true);
      const longCase = matrix.find((c) => c.label === "worst-case-long");
      expect(longCase?.props.email).toContain("@enterprise-subdomain");
    } finally {
      rmSync(tmpFile, { force: true });
    }
  });

  test("shrinkFailingString reduces failing string to minimal length", async () => {
    const shrunk = await shrinkFailingString("abcdefghijklmnopqrstuvwxyz", async (s) => s.length >= 9);
    expect(shrunk.length).toBe(9);
  });
});
