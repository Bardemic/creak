import type { CheckReport, Finding, VerifyReport } from "./types.ts";

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
};

function c(color: keyof typeof ANSI, text: string, useColor: boolean): string {
  return useColor ? `${ANSI[color]}${text}${ANSI.reset}` : text;
}

export function formatFindingLocation(f: Finding): string {
  if (f.where.source) {
    const loc = `${f.where.source.file}:${f.where.source.line}`;
    return f.where.source.component ? `${loc} (<${f.where.source.component} />)` : loc;
  }
  const textHint = f.where.text ? ` "${f.where.text.slice(0, 32)}"` : "";
  return `${f.where.selector}${textHint}`;
}

export function formatCheckReport(
  report: CheckReport,
  opts: { color?: boolean; showSuppressed?: boolean; auditIgnores?: boolean } = {},
): string {
  const useColor = opts.color ?? process.stdout.isTTY ?? false;
  const lines: string[] = [];

  lines.push(
    `${c("bold", "creak", useColor)} ${c("dim", "check", useColor)} ${c("cyan", report.url, useColor)} ${c("dim", `(${report.durationMs}ms)`, useColor)}`,
  );
  lines.push("");

  if (report.findings.length === 0 && report.unusedExpects.length === 0) {
    lines.push(c("green", "✓ No UI craft violations found.", useColor));
  }

  for (const f of report.findings) {
    const sevBadge =
      f.severity === "error"
        ? c("red", "ERR ", useColor)
        : c("yellow", "WARN", useColor);
    const countSuffix = f.instances > 1 ? c("dim", ` ×${f.instances} instances`, useColor) : "";
    const regBadge = f.isRegression ? ` ${c("red", "[NEW REGRESSION]", useColor)}` : "";
    const loc = formatFindingLocation(f);

    lines.push(
      `${sevBadge} ${c("bold", `[${f.rule}]`, useColor)}${regBadge} ${c("cyan", loc, useColor)}${countSuffix}`,
    );
    lines.push(`     ${c("dim", "ID:", useColor)}       ${f.id}`);
    lines.push(`     ${c("dim", "Trigger:", useColor)}  ${f.trigger}`);
    lines.push(`     ${c("dim", "Symptom:", useColor)}  ${f.symptom}`);
    lines.push(`     ${c("dim", "Cause:", useColor)}    ${f.cause}`);
    if (f.fix) {
      const tag = f.fix.verified
        ? c("green", "(verified live)", useColor)
        : c("dim", "(hint)", useColor);
      lines.push(`     ${c("dim", "Fix:", useColor)}      ${f.fix.hint} ${tag}`);
    }
    if (f.screenshotPath) {
      lines.push(`     ${c("dim", "Shot:", useColor)}     ${f.screenshotPath}`);
    }
    if (f.verifyCommand) {
      lines.push(`     ${c("dim", "Verify:", useColor)}   ${c("magenta", f.verifyCommand, useColor)}`);
    }
    lines.push("");
  }

  if (report.unusedExpects.length > 0) {
    for (const exp of report.unusedExpects) {
      const loc = exp.source
        ? `${exp.source.file}:${exp.source.line}`
        : exp.elementSelector ?? "unknown";
      lines.push(
        `${c("red", "ERR ", useColor)} ${c("bold", "[unused-expect]", useColor)} ${c("cyan", loc, useColor)}`,
      );
      lines.push(
        `     Expected violation "${exp.rule}${exp.condition ? `@${exp.condition}` : ""}" did not occur. Remove the stale @creak-expect directive.`,
      );
      lines.push("");
    }
  }

  if (opts.showSuppressed && report.suppressed.length > 0) {
    lines.push(c("dim", "Suppressed findings:", useColor));
    for (const s of report.suppressed) {
      const loc = formatFindingLocation(s.finding);
      const reason = s.directive.reason ? ` — ${s.directive.reason}` : " (no reason given)";
      lines.push(
        `  ${c("dim", "•", useColor)} [${s.finding.rule}] ${loc} via @creak-${s.directive.kind}${reason}`,
      );
    }
    lines.push("");
  }

  if (opts.auditIgnores && report.unreasonedIgnores.length > 0) {
    lines.push(
      c(
        "yellow",
        `⚠ Ignore audit: ${report.unreasonedIgnores.length} suppression(s) lack a "-- reason" comment:`,
        useColor,
      ),
    );
    for (const u of report.unreasonedIgnores) {
      const loc = u.source ? `${u.source.file}:${u.source.line}` : u.elementSelector ?? "DOM";
      lines.push(`  • ${loc}: @creak-${u.kind} ${u.rule}`);
    }
    lines.push("");
  }

  const parts = [
    c(report.summary.errors > 0 ? "red" : "green", `${report.summary.errors} error(s)`, useColor),
    c(report.summary.warnings > 0 ? "yellow" : "dim", `${report.summary.warnings} warning(s)`, useColor),
    c("dim", `${report.summary.suppressed} suppressed`, useColor),
  ];
  if (report.summary.unusedExpects > 0) {
    parts.push(c("red", `${report.summary.unusedExpects} unused @creak-expect`, useColor));
  }
  lines.push(`${c("bold", "Summary:", useColor)} ${parts.join(" · ")}`);

  if (report.delta) {
    const dParts = [
      c("green", `${report.delta.fixed} fixed`, useColor),
      c(
        report.delta.introduced > 0 ? "red" : "dim",
        `${report.delta.introduced} new`,
        useColor,
      ),
      c("dim", `${report.delta.remaining} remaining`, useColor),
    ];
    lines.push(`${c("bold", "Delta:", useColor)}   ${dParts.join(" · ")}`);
    if (report.delta.introduced > 0) {
      lines.push(
        c(
          "red",
          `⚠ Last edit introduced ${report.delta.introduced} new violation(s) — revert or refine that change before continuing.`,
          useColor,
        ),
      );
    }
  }

  return lines.join("\n");
}

export function formatVerifyReport(report: VerifyReport, opts: { color?: boolean } = {}): string {
  const useColor = opts.color ?? process.stdout.isTTY ?? false;
  const lines: string[] = [];

  if (report.status === "fixed") {
    lines.push(
      `${c("green", "✓ FIXED", useColor)} ${c("bold", report.findingId, useColor)} ${c("dim", `(${report.durationMs}ms)`, useColor)}`,
    );
  } else if (report.status === "still-failing") {
    lines.push(
      `${c("red", "✗ STILL FAILING", useColor)} ${c("bold", report.findingId, useColor)} ${c("dim", `(${report.durationMs}ms)`, useColor)}`,
    );
    if (report.remaining) {
      lines.push(`  Symptom: ${report.remaining.symptom}`);
      lines.push(`  Cause:   ${report.remaining.cause}`);
    }
  } else {
    lines.push(
      `${c("yellow", "⚠ FIXED-BUT-INTRODUCED", useColor)} ${c("bold", report.findingId, useColor)} ${c("dim", `(${report.durationMs}ms)`, useColor)}`,
    );
    for (const intro of report.introduced ?? []) {
      lines.push(`  + [${intro.rule}] ${formatFindingLocation(intro)}: ${intro.symptom}`);
    }
  }

  return lines.join("\n");
}
