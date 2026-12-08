import { existsSync } from "node:fs";
import path from "node:path";
import type { CreakConfig, ViewportSpec } from "./types.ts";

export const DEFAULT_VIEWPORTS: ViewportSpec[] = [
  { name: "desktop", width: 1280, height: 800, mobile: false, hasTouch: false },
  { name: "laptop", width: 1024, height: 800, mobile: false, hasTouch: false },
  { name: "half-screen", width: 768, height: 800, mobile: false, hasTouch: false },
  { name: "mobile", width: 375, height: 812, mobile: true, hasTouch: true },
];

export function defineCreakConfig(config: CreakConfig): CreakConfig {
  return config;
}

const CONFIG_CANDIDATES = [
  "creak.config.ts",
  "creak.config.mts",
  "creak.config.js",
  "creak.config.mjs",
];

export async function loadCreakConfig(
  cwd: string = process.cwd(),
  explicitPath?: string,
): Promise<{ config: CreakConfig; configPath?: string }> {
  if (explicitPath) {
    const resolved = path.resolve(cwd, explicitPath);
    if (!existsSync(resolved)) {
      throw new Error(`Creak config file not found: ${resolved}`);
    }
    const mod = await import(resolved);
    return { config: (mod.default ?? mod) as CreakConfig, configPath: resolved };
  }

  for (const filename of CONFIG_CANDIDATES) {
    const candidate = path.resolve(cwd, filename);
    if (existsSync(candidate)) {
      const mod = await import(candidate);
      return { config: (mod.default ?? mod) as CreakConfig, configPath: candidate };
    }
  }

  return { config: {} };
}
