import { existsSync } from "node:fs";
import path from "node:path";
import type { BendConfig, ViewportSpec } from "./types.ts";

export const DEFAULT_VIEWPORTS: ViewportSpec[] = [
  { name: "desktop", width: 1280, height: 800, mobile: false, hasTouch: false },
  { name: "laptop", width: 1024, height: 800, mobile: false, hasTouch: false },
  { name: "half-screen", width: 768, height: 800, mobile: false, hasTouch: false },
  { name: "mobile", width: 375, height: 812, mobile: true, hasTouch: true },
];

export function defineBendConfig(config: BendConfig): BendConfig {
  return config;
}

const CONFIG_CANDIDATES = [
  "bend.config.ts",
  "bend.config.mts",
  "bend.config.js",
  "bend.config.mjs",
];

export async function loadBendConfig(
  cwd: string = process.cwd(),
  explicitPath?: string,
): Promise<{ config: BendConfig; configPath?: string }> {
  if (explicitPath) {
    const resolved = path.resolve(cwd, explicitPath);
    if (!existsSync(resolved)) {
      throw new Error(`Bend config file not found: ${resolved}`);
    }
    const mod = await import(resolved);
    return { config: (mod.default ?? mod) as BendConfig, configPath: resolved };
  }

  for (const filename of CONFIG_CANDIDATES) {
    const candidate = path.resolve(cwd, filename);
    if (existsSync(candidate)) {
      const mod = await import(candidate);
      return { config: (mod.default ?? mod) as BendConfig, configPath: candidate };
    }
  }

  return { config: {} };
}
