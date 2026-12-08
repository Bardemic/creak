import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ALL_RULE_IDS,
  applySuppressions,
  DEFAULT_VIEWPORTS,
  isRuleId,
  parseDirectiveBody,
  RULES,
  type CreakConfig,
  type CheckReport,
  type Finding,
  type RuleId,
  type SuppressionDirective,
  type VerifyReport,
} from "@creak/core";
import { annotateFindings } from "./annotate.ts";
import { CdpClient } from "./cdp.ts";
import { acquireBrowser } from "./chrome.ts";
import { runClippingMotionProbe } from "./probes/clipping-motion.ts";
import { runCollisionClipProbe } from "./probes/collision-clip.ts";
import { runContrastProbe, runRestContrastQuickProbe } from "./probes/contrast.ts";
import { runDeadControlProbe } from "./probes/dead-control.ts";
import { runLayoutShiftProbe } from "./probes/layout-shift.ts";
import { runStateCrawlProbe } from "./probes/state-crawl.ts";
import { runTextStressProbe } from "./probes/text-stress.ts";
import { runTypographyWrapProbe } from "./probes/typography-wrap.ts";
import { runViewportTouchProbe } from "./probes/viewport-touch.ts";
import { runVisualRhythmProbe } from "./probes/visual-rhythm.ts";
import {
  injectCreakHelpers,
  normalizeSourceFile,
  resolveFindingSourceMaps,
  sourceOrSelectorKey,
} from "./source-map.ts";

const LAST_RUN_PATH = path.join(os.tmpdir(), "creak-last-run.json");

interface LastRunCache {
  url: string;
  rootDir: string;
  findingIds: string[];
  timestamp: number;
}

export interface RunCheckOptions {
  url: string;
  config?: CreakConfig;
  rootDir?: string;
  onlyRules?: RuleId[];
  ignoreRules?: RuleId[];
  useDaemon?: boolean;
  strictA11y?: boolean;
  /** Optional output directory to automatically capture annotated PNG screenshots for every finding. */
  annotateDir?: string;
  /** Whether to crawl secondary views/tabs and dialogs (default true). */
  crawlStates?: boolean;
}

function resolveEnabledRules(opts: RunCheckOptions): Set<RuleId> {
  const cfgRules = opts.config?.rules ?? {};
  const enabled = new Set<RuleId>();

  const pool: RuleId[] =
    opts.onlyRules && opts.onlyRules.length > 0
      ? opts.onlyRules
      : ALL_RULE_IDS.filter((id) => id !== "unused-expect");

  const ignored = new Set<RuleId>(opts.ignoreRules ?? []);

  for (const id of pool) {
    if (id === "unused-expect" || id === "viewport-100vh") continue;
    if (ignored.has(id)) continue;
    // If explicitly requested via --only, run even if defaultSeverity is "off"
    if (opts.onlyRules && opts.onlyRules.includes(id)) {
      enabled.add(id);
      continue;
    }
    const strictA11y = opts.strictA11y ?? opts.config?.strictA11y ?? false;
    const sev =
      cfgRules[id] ??
      (id === "mobile-input-zoom" && strictA11y ? "warn" : RULES[id].defaultSeverity);
    if (sev !== "off") {
      enabled.add(id);
    }
  }
  return enabled;
}

export async function runCheck(opts: RunCheckOptions): Promise<CheckReport> {
  const startedAt = Date.now();
  const rootDir = opts.rootDir ?? opts.config?.rootDir ?? process.cwd();
  const enabled = resolveEnabledRules(opts);
  const viewports = opts.config?.viewports ?? DEFAULT_VIEWPORTS;
  const colorSchemes = opts.config?.colorSchemes ?? ["light", "dark"];

  const browser = await acquireBrowser({ useDaemon: opts.useDaemon ?? true });
  let client: CdpClient | null = null;

  try {
    client = await CdpClient.connect(browser.wsUrl);
    const page = await client.createPage();

    try {
      const rawFindings: Finding[] = [];
      const pageExpects: SuppressionDirective[] = [];
      const seenExpectKeys = new Set<string>();

      const strictA11y = opts.strictA11y ?? opts.config?.strictA11y ?? false;
      const desktopVp =
        viewports.find((v) => !v.mobile && v.width >= 1200) ??
        viewports.find((v) => !v.mobile && v.width >= 1024) ??
        viewports[0]!;
      const intermediateVps = viewports.filter(
        (v) => !v.mobile && v.name !== desktopVp.name && v.width >= 600 && v.width < desktopVp.width,
      );
      const mobileVp = viewports.find((v) => v.mobile);

      const loadViewportFresh = async (vp: { width: number; height: number; mobile?: boolean; hasTouch?: boolean }) => {
        await page.setColorScheme("light");
        await page.setViewport({
          width: vp.width,
          height: vp.height,
          mobile: Boolean(vp.mobile),
          hasTouch: Boolean(vp.hasTouch ?? vp.mobile),
        });
        await page.navigate(opts.url);
        await page.evaluate(`(async () => {
          for (let i = 0; i < 16; i++) {
            if (document.body && document.body.innerText.trim().length > 0) break;
            await new Promise(r => setTimeout(r, 150));
          }
        })()`);
        await injectCreakHelpers(page);
        await page.waitForStableFrames();
      };

      // ------------------------------------------------------------------
      // Pass 1: Desktop viewport — fresh mount in deterministic light mode
      // ------------------------------------------------------------------
      await loadViewportFresh(desktopVp);

      // Collect page-level [data-creak-expect] markers (even on elements with zero violations)
      const domExpects = await page.evaluate<
        Array<{ raw: string; selector: string; file?: string; line?: number }>
      >(`window.__creak.collectPageExpects()`);

      for (const item of domExpects) {
        const normFile = item.file ? normalizeSourceFile(item.file, rootDir) : undefined;
        const parsed = parseDirectiveBody("expect", item.raw, {
          file: normFile,
          line: item.line,
          elementSelector: item.selector,
        });
        for (const d of parsed) {
          const k = `${d.rule}|${d.condition ?? ""}|${d.elementSelector ?? ""}|${d.source?.file ?? ""}:${d.source?.line ?? ""}`;
          if (!seenExpectKeys.has(k)) {
            seenExpectKeys.add(k);
            pageExpects.push(d);
          }
        }
      }

      // --- Read-only desktop probes FIRST (zero DOM interaction side effects) ---
      if (enabled.has("state-contrast") || enabled.has("missing-focus-indicator")) {
        rawFindings.push(
          ...(await runContrastProbe(page, {
            colorSchemes,
            strictA11y,
            checkContrast: enabled.has("state-contrast"),
            checkFocusIndicator: enabled.has("missing-focus-indicator"),
          })),
        );
      }

      if (
        enabled.has("ugly-text-wrap") ||
        enabled.has("pluralization-bug") ||
        enabled.has("line-height-clip")
      ) {
        rawFindings.push(
          ...(await runTypographyWrapProbe(page, {
            viewportName: desktopVp.name,
            checkUglyTextWrap: enabled.has("ugly-text-wrap"),
            checkPluralization: enabled.has("pluralization-bug"),
            checkLineHeightClip: enabled.has("line-height-clip"),
          })),
        );
      }

      if (enabled.has("clipped-focus") || enabled.has("nested-focus-ring") || enabled.has("missing-focus-indicator") || enabled.has("layout-animation")) {
        rawFindings.push(
          ...(await runClippingMotionProbe(page, {
            viewportName: desktopVp.name,
            checkClippedFocus: enabled.has("clipped-focus"),
            checkNestedFocusRing: enabled.has("nested-focus-ring"),
            checkMissingCompositeFocus: enabled.has("missing-focus-indicator"),
            checkLayoutAnimation: enabled.has("layout-animation"),
          })),
        );
      }

      if (
        enabled.has("row-column-misalignment") ||
        enabled.has("icon-text-misalignment") ||
        enabled.has("control-inset-alignment") ||
        enabled.has("inconsistent-sibling-controls") ||
        enabled.has("ragged-card-heights") ||
        enabled.has("nested-border-radius") ||
        enabled.has("truncated-without-tooltip")
      ) {
        rawFindings.push(
          ...(await runVisualRhythmProbe(page, {
            viewportName: desktopVp.name,
            checkRowColumnAlignment: enabled.has("row-column-misalignment"),
            checkIconTextAlignment: enabled.has("icon-text-misalignment"),
            checkControlInsetAlignment: enabled.has("control-inset-alignment"),
            checkSiblingControls: enabled.has("inconsistent-sibling-controls"),
            checkRaggedCards: enabled.has("ragged-card-heights"),
            checkNestedRadius: enabled.has("nested-border-radius"),
            checkTruncatedTooltip: enabled.has("truncated-without-tooltip"),
          })),
        );
      }

      if (enabled.has("horizontal-overflow") || enabled.has("hit-target") || enabled.has("nested-interactive")) {
        rawFindings.push(
          ...(await runViewportTouchProbe(page, {
            viewportName: desktopVp.name,
            isMobile: Boolean(desktopVp.mobile),
            strictA11y,
            checkHorizontalOverflow: enabled.has("horizontal-overflow"),
            checkMobileInputZoom: false,
            checkHitTarget: enabled.has("hit-target"),
            checkTouchHover: false,
            checkNestedInteractive: enabled.has("nested-interactive"),
          })),
        );
      }

      // --- Mutating / interactive desktop probes AFTER read-only probes ---
      if (
        enabled.has("flex-truncate-min-w") ||
        enabled.has("flex-item-squish") ||
        enabled.has("control-text-wrap")
      ) {
        rawFindings.push(
          ...(await runTextStressProbe(page, {
            viewportName: desktopVp.name,
            checkFlexTruncate: enabled.has("flex-truncate-min-w"),
            checkFlexSquish: enabled.has("flex-item-squish"),
            checkControlWrap: enabled.has("control-text-wrap"),
          })),
        );
      }

      if (
        enabled.has("text-collision") ||
        enabled.has("silent-text-clip") ||
        enabled.has("container-overflow")
      ) {
        rawFindings.push(
          ...(await runCollisionClipProbe(page, {
            viewportName: desktopVp.name,
            checkTextCollision: enabled.has("text-collision"),
            checkSilentTextClip: enabled.has("silent-text-clip"),
            checkContainerOverflow: enabled.has("container-overflow"),
            exploreDisclosures: true,
          })),
        );
      }

      if (
        enabled.has("unsized-media") ||
        enabled.has("numeric-jitter") ||
        enabled.has("interaction-shift") ||
        enabled.has("layout-shift")
      ) {
        rawFindings.push(
          ...(await runLayoutShiftProbe(page, {
            url: opts.url,
            viewportName: desktopVp.name,
            checkUnsizedMedia: enabled.has("unsized-media"),
            checkNumericJitter: enabled.has("numeric-jitter"),
            checkInteractionShift: enabled.has("interaction-shift"),
            checkColdLoadShift: enabled.has("layout-shift"),
          })),
        );
      }

      // Check landing dead controls (advertised shortcuts, broken search triggers, dead Copy/dropdown buttons)
      if (enabled.has("dead-control")) {
        rawFindings.push(
          ...(await runDeadControlProbe(page, {
            viewportName: desktopVp.name,
            checkShortcuts: true,
            checkSearchTriggers: true,
            checkCopyButtons: true,
            checkDropdownButtons: true,
          })),
        );
      }

      // Crawl secondary views/tabs & dialogs at desktop (run AFTER layout-shift so initial view stays clean!)
      if (
        opts.crawlStates !== false &&
        (enabled.has("state-contrast") ||
          enabled.has("missing-focus-indicator") ||
          enabled.has("clipped-focus") ||
          enabled.has("nested-focus-ring") ||
          enabled.has("nested-interactive") ||
          enabled.has("dead-control") ||
          enabled.has("numeric-jitter") ||
          enabled.has("horizontal-overflow") ||
          enabled.has("hit-target") ||
          enabled.has("container-overflow") ||
          enabled.has("silent-text-clip") ||
          enabled.has("text-collision") ||
          enabled.has("control-text-wrap") ||
          enabled.has("flex-item-squish") ||
          enabled.has("ugly-text-wrap") ||
          enabled.has("line-height-clip") ||
          enabled.has("pluralization-bug") ||
          enabled.has("control-inset-alignment") ||
          enabled.has("row-column-misalignment") ||
          enabled.has("inconsistent-sibling-controls") ||
          enabled.has("truncated-without-tooltip"))
      ) {
        rawFindings.push(
          ...(await runStateCrawlProbe(page, {
            viewportName: desktopVp.name,
            isMobile: false,
            strictA11y,
            colorSchemes,
            checkContrast: enabled.has("state-contrast"),
            checkFocusIndicator: enabled.has("missing-focus-indicator"),
            checkClippedFocus: enabled.has("clipped-focus"),
            checkNestedFocusRing: enabled.has("nested-focus-ring"),
            checkNestedInteractive: enabled.has("nested-interactive"),
            checkDeadControl: enabled.has("dead-control"),
            checkNumericJitter: enabled.has("numeric-jitter"),
            checkHorizontalOverflow: enabled.has("horizontal-overflow"),
            checkContainerOverflow: enabled.has("container-overflow"),
            checkSilentTextClip: enabled.has("silent-text-clip"),
            checkTextCollision: enabled.has("text-collision"),
            checkControlWrap: enabled.has("control-text-wrap"),
            checkFlexSquish: enabled.has("flex-item-squish"),
            checkUglyTextWrap: enabled.has("ugly-text-wrap"),
            checkLineHeightClip: enabled.has("line-height-clip"),
            checkPluralization: enabled.has("pluralization-bug"),
            checkMobileInputZoom: false,
            checkHitTarget: enabled.has("hit-target"),
            checkControlInsetAlignment: enabled.has("control-inset-alignment"),
            checkIconTextAlignment: enabled.has("icon-text-misalignment"),
            checkRowColumnAlignment: enabled.has("row-column-misalignment"),
            checkSiblingControls: enabled.has("inconsistent-sibling-controls"),
            checkTruncatedTooltip: enabled.has("truncated-without-tooltip"),
          })),
        );
      }

      // ------------------------------------------------------------------
      // Pass 2: Intermediate desktop/tablet viewports (e.g. laptop 1024x800, half-screen 768x800)
      // Loaded FRESH so matchMedia breakpoints at mount match!
      // ------------------------------------------------------------------
      for (const midVp of intermediateVps) {
        if (
          !(
            enabled.has("horizontal-overflow") ||
            enabled.has("text-collision") ||
            enabled.has("silent-text-clip") ||
            enabled.has("container-overflow") ||
            enabled.has("control-text-wrap") ||
            enabled.has("flex-item-squish") ||
            enabled.has("ugly-text-wrap") ||
            enabled.has("line-height-clip") ||
            enabled.has("row-column-misalignment") ||
            enabled.has("ragged-card-heights") ||
            enabled.has("inconsistent-sibling-controls") ||
            enabled.has("truncated-without-tooltip") ||
            enabled.has("clipped-focus")
          )
        ) {
          continue;
        }
        await loadViewportFresh(midVp);

        if (
          enabled.has("row-column-misalignment") ||
          enabled.has("ragged-card-heights") ||
          enabled.has("inconsistent-sibling-controls") ||
          enabled.has("truncated-without-tooltip")
        ) {
          rawFindings.push(
            ...(await runVisualRhythmProbe(page, {
              viewportName: midVp.name,
              checkRowColumnAlignment: enabled.has("row-column-misalignment"),
              checkIconTextAlignment: false,
              checkSiblingControls: enabled.has("inconsistent-sibling-controls"),
              checkRaggedCards: enabled.has("ragged-card-heights"),
              checkNestedRadius: false,
              checkTruncatedTooltip: enabled.has("truncated-without-tooltip"),
            })),
          );
        }

        if (enabled.has("horizontal-overflow")) {
          rawFindings.push(
            ...(await runViewportTouchProbe(page, {
              viewportName: midVp.name,
              isMobile: false,
              strictA11y,
              checkHorizontalOverflow: true,
              checkMobileInputZoom: false,
              checkHitTarget: false,
              checkTouchHover: false,
            })),
          );
        }

        if (
          enabled.has("text-collision") ||
          enabled.has("silent-text-clip") ||
          enabled.has("container-overflow")
        ) {
          rawFindings.push(
            ...(await runCollisionClipProbe(page, {
              viewportName: midVp.name,
              checkTextCollision: enabled.has("text-collision"),
              checkSilentTextClip: enabled.has("silent-text-clip"),
              checkContainerOverflow: enabled.has("container-overflow"),
            })),
          );
        }

        if (enabled.has("control-text-wrap") || enabled.has("flex-item-squish")) {
          rawFindings.push(
            ...(await runTextStressProbe(page, {
              viewportName: midVp.name,
              checkFlexTruncate: false,
              checkFlexSquish: enabled.has("flex-item-squish"),
              checkControlWrap: enabled.has("control-text-wrap"),
            })),
          );
        }

        if (enabled.has("ugly-text-wrap") || enabled.has("line-height-clip")) {
          rawFindings.push(
            ...(await runTypographyWrapProbe(page, {
              viewportName: midVp.name,
              checkUglyTextWrap: enabled.has("ugly-text-wrap"),
              checkPluralization: false,
              checkLineHeightClip: enabled.has("line-height-clip"),
            })),
          );
        }

        if (enabled.has("clipped-focus")) {
          rawFindings.push(
            ...(await runClippingMotionProbe(page, {
              viewportName: midVp.name,
              checkClippedFocus: true,
              checkNestedFocusRing: false,
              checkMissingCompositeFocus: false,
              checkLayoutAnimation: false,
            })),
          );
        }

        // Crawl secondary views/tabs at intermediate laptop/tablet viewports (catches overflowing secondary-tab tables & clipped focus!)
        if (
          opts.crawlStates !== false &&
          (enabled.has("horizontal-overflow") ||
            enabled.has("container-overflow") ||
            enabled.has("silent-text-clip") ||
            enabled.has("text-collision") ||
            enabled.has("control-text-wrap") ||
            enabled.has("flex-item-squish") ||
            enabled.has("ugly-text-wrap") ||
            enabled.has("line-height-clip") ||
            enabled.has("truncated-without-tooltip") ||
            enabled.has("clipped-focus") ||
            enabled.has("numeric-jitter"))
        ) {
          rawFindings.push(
            ...(await runStateCrawlProbe(page, {
              viewportName: midVp.name,
              isMobile: false,
              strictA11y,
              checkDialogs: false,
              checkHorizontalOverflow: enabled.has("horizontal-overflow"),
              checkContainerOverflow: enabled.has("container-overflow"),
              checkSilentTextClip: enabled.has("silent-text-clip"),
              checkTextCollision: enabled.has("text-collision"),
              checkControlWrap: enabled.has("control-text-wrap"),
              checkFlexSquish: enabled.has("flex-item-squish"),
              checkUglyTextWrap: enabled.has("ugly-text-wrap"),
              checkLineHeightClip: enabled.has("line-height-clip"),
              checkPluralization: false,
              checkMobileInputZoom: false,
              checkTruncatedTooltip: enabled.has("truncated-without-tooltip"),
              checkClippedFocus: enabled.has("clipped-focus"),
              checkNumericJitter: enabled.has("numeric-jitter"),
            })),
          );
        }
      }

      // ------------------------------------------------------------------
      // Pass 3: Mobile viewport (375x812 — loaded FRESH so mobile drawers/sidebars mount cleanly!)
      // ------------------------------------------------------------------
      if (
        mobileVp &&
        (enabled.has("state-contrast") ||
          enabled.has("horizontal-overflow") ||
          enabled.has("mobile-input-zoom") ||
          enabled.has("hit-target") ||
          enabled.has("touch-hover") ||
          enabled.has("text-collision") ||
          enabled.has("silent-text-clip") ||
          enabled.has("container-overflow") ||
          enabled.has("control-text-wrap") ||
          enabled.has("flex-truncate-min-w") ||
          enabled.has("flex-item-squish") ||
          enabled.has("ugly-text-wrap") ||
          enabled.has("line-height-clip") ||
          enabled.has("truncated-without-tooltip"))
      ) {
        await loadViewportFresh(mobileVp);

        if (enabled.has("state-contrast")) {
          const mobileLandingContrast = await runRestContrastQuickProbe(page, {
            colorSchemes,
            strictA11y,
          });
          for (const f of mobileLandingContrast) {
            f.trigger = `${mobileVp.name} · ${f.trigger}`;
            f.conditions.push(mobileVp.name);
            rawFindings.push(f);
          }
        }

        if (enabled.has("truncated-without-tooltip")) {
          rawFindings.push(
            ...(await runVisualRhythmProbe(page, {
              viewportName: mobileVp.name,
              checkRowColumnAlignment: false,
              checkIconTextAlignment: false,
              checkSiblingControls: false,
              checkRaggedCards: false,
              checkNestedRadius: false,
              checkTruncatedTooltip: true,
            })),
          );
        }

        if (
          enabled.has("horizontal-overflow") ||
          enabled.has("mobile-input-zoom") ||
          enabled.has("hit-target") ||
          enabled.has("touch-hover")
        ) {
          rawFindings.push(
            ...(await runViewportTouchProbe(page, {
              viewportName: mobileVp.name,
              isMobile: true,
              strictA11y,
              checkHorizontalOverflow: enabled.has("horizontal-overflow"),
              checkMobileInputZoom: enabled.has("mobile-input-zoom"),
              checkHitTarget: enabled.has("hit-target"),
              checkTouchHover: enabled.has("touch-hover"),
            })),
          );
        }

        if (
          enabled.has("text-collision") ||
          enabled.has("silent-text-clip") ||
          enabled.has("container-overflow")
        ) {
          rawFindings.push(
            ...(await runCollisionClipProbe(page, {
              viewportName: mobileVp.name,
              checkTextCollision: enabled.has("text-collision"),
              checkSilentTextClip: enabled.has("silent-text-clip"),
              checkContainerOverflow: enabled.has("container-overflow"),
              exploreDisclosures: true,
            })),
          );
        }

        if (enabled.has("ugly-text-wrap") || enabled.has("line-height-clip")) {
          rawFindings.push(
            ...(await runTypographyWrapProbe(page, {
              viewportName: mobileVp.name,
              checkUglyTextWrap: enabled.has("ugly-text-wrap"),
              checkPluralization: false,
              checkLineHeightClip: enabled.has("line-height-clip"),
            })),
          );
        }

        if (
          enabled.has("control-text-wrap") ||
          enabled.has("flex-truncate-min-w") ||
          enabled.has("flex-item-squish")
        ) {
          rawFindings.push(
            ...(await runTextStressProbe(page, {
              viewportName: mobileVp.name,
              checkFlexTruncate: enabled.has("flex-truncate-min-w"),
              checkFlexSquish: enabled.has("flex-item-squish"),
              checkControlWrap: enabled.has("control-text-wrap"),
            })),
          );
        }

        // Crawl secondary views/tabs & dialogs at mobile (catches Services overflow, mobile-only dialog contrast & <16px dialog inputs!)
        if (
          opts.crawlStates !== false &&
          (enabled.has("state-contrast") ||
            enabled.has("horizontal-overflow") ||
            enabled.has("container-overflow") ||
            enabled.has("silent-text-clip") ||
            enabled.has("text-collision") ||
            enabled.has("control-text-wrap") ||
            enabled.has("flex-item-squish") ||
            enabled.has("ugly-text-wrap") ||
            enabled.has("line-height-clip") ||
            enabled.has("mobile-input-zoom") ||
            enabled.has("hit-target") ||
            enabled.has("truncated-without-tooltip"))
        ) {
          rawFindings.push(
            ...(await runStateCrawlProbe(page, {
              viewportName: mobileVp.name,
              isMobile: true,
              strictA11y,
              colorSchemes,
              checkContrast: enabled.has("state-contrast") ? "dialogs-only" : false,
              checkHorizontalOverflow: enabled.has("horizontal-overflow"),
              checkContainerOverflow: enabled.has("container-overflow"),
              checkSilentTextClip: enabled.has("silent-text-clip"),
              checkTextCollision: enabled.has("text-collision"),
              checkControlWrap: enabled.has("control-text-wrap"),
              checkFlexSquish: enabled.has("flex-item-squish"),
              checkUglyTextWrap: enabled.has("ugly-text-wrap"),
              checkLineHeightClip: enabled.has("line-height-clip"),
              checkPluralization: false,
              checkMobileInputZoom: enabled.has("mobile-input-zoom"),
              checkHitTarget: enabled.has("hit-target"),
              checkTruncatedTooltip: enabled.has("truncated-without-tooltip"),
            })),
          );
        }
      }

      // Resolve Vite/React 19 compiled `_debugStack` frames back to EXACT original .tsx line:col via source maps!
      await resolveFindingSourceMaps(rawFindings, rootDir);

      // Normalize source paths, deduplicate across viewports when identical source+rule+symptom, and apply config severities
      const cfgRules = opts.config?.rules ?? {};
      const deduped = new Map<string, Finding>();

      for (const f of rawFindings) {
        if (f.where.source?.file) {
          f.where.source.file = normalizeSourceFile(f.where.source.file, rootDir);
        }
        const configuredSev = cfgRules[f.rule];
        if (configuredSev === "off") continue;
        if (configuredSev === "error" || configuredSev === "warn") {
          f.severity = configuredSev;
        }
        f.verifyCommand = `creak verify ${f.id}`;

        const extraKey =
          f.rule === "truncated-without-tooltip" ? `|${String(f.evidence?.textSample ?? "")}` : "";
        const hasRealSource = Boolean(
          f.where.source?.file && f.where.source.file !== "unknown" && (f.where.source.line ?? 0) > 0,
        );
        const locKey = hasRealSource
          ? sourceOrSelectorKey(f.where.source, f.where.selector)
          : f.conditions.includes("sticky")
            ? f.where.selector
            : `${f.where.selector}|${(f.where.text ?? "").replace(/\s+/g, " ").trim().slice(0, 32)}`;
        const dedupeKey = `${f.rule}|${locKey}|${f.conditions.filter((c) => c !== "desktop" && c !== "laptop" && c !== "half-screen" && c !== "mobile" && c !== "dialog" && !c.startsWith("view:")).join(",")}${extraKey}`;
        const existing = deduped.get(dedupeKey);
        if (existing) {
          for (const cond of f.conditions) {
            if (!existing.conditions.includes(cond)) existing.conditions.push(cond);
          }
          existing.instances = Math.max(existing.instances, f.instances);
        } else {
          deduped.set(dedupeKey, f);
        }
      }

      const normalizedFindings = Array.from(deduped.values());

      // Resolve TS-style suppressions (DOM attrs, source comments on disk, creak.config.ts)
      const supResult = applySuppressions(normalizedFindings, {
        config: opts.config,
        rootDir,
        pageExpects,
      });

      // Only count unused @creak-expect for rules that were actually enabled in this run
      const activeUnusedExpects = supResult.unusedExpects.filter(
        (exp) => exp.rule === "*" || enabled.has(exp.rule),
      );

      // Compare against prior run of the same URL (within 30m) to flag newly introduced regressions!
      let delta: CheckReport["delta"];
      if (!opts.onlyRules || opts.onlyRules.length === 0) {
        try {
          if (existsSync(LAST_RUN_PATH)) {
            const prev = JSON.parse(readFileSync(LAST_RUN_PATH, "utf8")) as LastRunCache;
            const isSameTarget = prev.url === opts.url && prev.rootDir === rootDir;
            const isRecent = typeof prev.timestamp === "number" && Date.now() - prev.timestamp < 30 * 60 * 1000;
            if (isSameTarget && isRecent && Array.isArray(prev.findingIds)) {
              const prevSet = new Set(prev.findingIds);
              const curSet = new Set(supResult.active.map((f) => f.id));
              let introduced = 0;
              let remaining = 0;
              for (const f of supResult.active) {
                if (!prevSet.has(f.id)) {
                  f.isRegression = true;
                  introduced++;
                } else {
                  remaining++;
                }
              }
              const fixed = prev.findingIds.filter((id) => !curSet.has(id)).length;
              if (fixed > 0 || introduced > 0) {
                delta = { fixed, introduced, remaining };
              }
            }
          }
        } catch {
          // non-fatal
        }
      }

      // Sort newly introduced regressions first, then errors before warnings
      supResult.active.sort((a, b) => {
        if (Boolean(a.isRegression) !== Boolean(b.isRegression)) return a.isRegression ? -1 : 1;
        if (a.severity !== b.severity) return a.severity === "error" ? -1 : 1;
        return a.rule.localeCompare(b.rule);
      });

      // Automatically capture annotated high-DPI screenshots if `--annotate <dir>` was requested!
      if (opts.annotateDir && supResult.active.length > 0) {
        await annotateFindings(page, supResult.active, opts.annotateDir, viewports, opts.url);
      }

      const errors = supResult.active.filter((f) => f.severity === "error").length;
      const warnings = supResult.active.filter((f) => f.severity === "warn").length;

      const report: CheckReport = {
        url: opts.url,
        durationMs: Date.now() - startedAt,
        findings: supResult.active,
        suppressed: supResult.suppressed,
        unusedExpects: activeUnusedExpects,
        unreasonedIgnores: supResult.unreasonedIgnores,
        ...(delta ? { delta } : {}),
        summary: {
          errors,
          warnings,
          suppressed: supResult.suppressed.length,
          unusedExpects: activeUnusedExpects.length,
          rulesRun: Array.from(enabled),
        },
      };

      // Cache last run for instant `creak verify <id>` without repeating the URL
      if (!opts.onlyRules || opts.onlyRules.length === 0) {
        try {
          mkdirSync(path.dirname(LAST_RUN_PATH), { recursive: true });
          const cache: LastRunCache = {
            url: opts.url,
            rootDir,
            findingIds: report.findings.map((f) => f.id),
            timestamp: Date.now(),
          };
          writeFileSync(LAST_RUN_PATH, JSON.stringify(cache), "utf8");
        } catch {
          // non-fatal
        }
      }

      return report;
    } finally {
      await page.close();
    }
  } finally {
    client?.close();
    await browser.dispose();
  }
}

export interface RunVerifyOptions {
  findingId: string;
  url?: string;
  config?: CreakConfig;
  rootDir?: string;
  useDaemon?: boolean;
}

/**
 * Re-runs just the probe responsible for `findingId` in ~1s and returns:
 *   - `fixed`
 *   - `still-failing`
 *   - `fixed-but-introduced` (if fixing the bug introduced a brand-new violation in that probe!)
 */
export async function runVerify(opts: RunVerifyOptions): Promise<VerifyReport> {
  const startedAt = Date.now();
  let cache: LastRunCache | null = null;
  if (existsSync(LAST_RUN_PATH)) {
    try {
      cache = JSON.parse(readFileSync(LAST_RUN_PATH, "utf8")) as LastRunCache;
    } catch {
      cache = null;
    }
  }

  const url = opts.url ?? cache?.url;
  if (!url) {
    throw new Error(
      "No URL provided and no previous `creak check` run found. Usage: creak verify <finding-id> [url]",
    );
  }

  const rulePrefix = opts.findingId.split(":")[0] ?? "";
  const onlyRules: RuleId[] | undefined = isRuleId(rulePrefix) ? [rulePrefix] : undefined;

  const report = await runCheck({
    url,
    config: opts.config,
    rootDir: opts.rootDir ?? cache?.rootDir ?? process.cwd(),
    onlyRules,
    useDaemon: opts.useDaemon ?? true,
  });

  const remaining = report.findings.find((f) => f.id === opts.findingId);
  if (remaining) {
    return {
      findingId: opts.findingId,
      url,
      status: "still-failing",
      durationMs: Date.now() - startedAt,
      remaining,
    };
  }

  // Check if any NEW finding appeared in the same rule that wasn't in the last run
  const prevIds = new Set(cache?.findingIds ?? []);
  const introduced = cache
    ? report.findings.filter((f) => !prevIds.has(f.id) && f.id !== opts.findingId)
    : [];

  if (introduced.length > 0) {
    return {
      findingId: opts.findingId,
      url,
      status: "fixed-but-introduced",
      durationMs: Date.now() - startedAt,
      introduced,
    };
  }

  return {
    findingId: opts.findingId,
    url,
    status: "fixed",
    durationMs: Date.now() - startedAt,
  };
}
