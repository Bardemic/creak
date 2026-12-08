import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export interface RunTelemetry {
  benchId: string;
  provider: "codex" | "claude" | "antigravity" | "unknown";
  model: string;
  logFile: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  totalTokens: number;
  durationSec: number;
  turns: number;
  bendCliCalls: Array<{ cmd: string; durationMs: number }>;
  totalBendCliMs: number;
}

function walkFiles(dir: string, pred: (name: string) => boolean, maxAgeHours = 48): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  const cutoff = Date.now() - maxAgeHours * 3600 * 1000;
  const visit = (d: string, depth: number) => {
    if (depth > 6) return;
    let entries: string[];
    try {
      entries = readdirSync(d);
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(d, e);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        visit(full, depth + 1);
      } else if (pred(e) && st.mtimeMs >= cutoff) {
        out.push(full);
      }
    }
  };
  visit(dir, 0);
  return out;
}

function extractBendCliTimingsFromText(rawText: string): Array<{ cmd: string; durationMs: number }> {
  const results: Array<{ cmd: string; durationMs: number }> = [];
  // Matches `bend check http://... (11234ms)`, `bend check lint (6 files) (28ms)`, and `bend verify ... (920ms)`
  const re = /bend (check|verify)\s+([^\r\n\\"]{2,120}?)\s+\((\d+)ms\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rawText)) !== null) {
    const sub = m[1]!;
    const target = m[2]!.trim();
    const durationMs = Number(m[3]);
    if (durationMs > 0) {
      results.push({ cmd: sub === "verify" ? `verify ${target}` : target, durationMs });
    }
  }
  // Also catch `bend verify` summary lines: `✓ FIXED (7521ms)` or `✗ STILL FAILING (920ms)`
  const verifyRe = /(?:✓ FIXED|✗ STILL FAILING)\s+\((\d+)ms\)/g;
  while ((m = verifyRe.exec(rawText)) !== null) {
    const durationMs = Number(m[1]);
    if (durationMs > 0) {
      results.push({ cmd: "verify", durationMs });
    }
  }
  // Also catch `bend check --json` outputs containing `"durationMs": 5734` alongside `"url": "http://..."`
  if (results.length === 0 && rawText.includes('"durationMs"') && rawText.includes('"findings"')) {
    const jsonRe = /"url"\s*:\s*"([^"]+)"[\s\S]{0,600}?"durationMs"\s*:\s*(\d+)/g;
    while ((m = jsonRe.exec(rawText)) !== null) {
      const url = m[1]!;
      const durationMs = Number(m[2]);
      if (durationMs > 0) {
        results.push({ cmd: `${url} (--json)`, durationMs });
      }
    }
  }
  return results;
}

function parseCodexSession(filePath: string, benchId: string): RunTelemetry {
  const raw = readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  let firstTs = Infinity;
  let lastTs = 0;
  let model = "gpt-6-luna";
  let inputTokens = 0;
  let cachedInputTokens = 0;
  let outputTokens = 0;
  let reasoningTokens = 0;
  let totalTokens = 0;
  let turns = 0;
  const cliCalls: Array<{ cmd: string; durationMs: number }> = [];

  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj.timestamp) {
        const t = Date.parse(obj.timestamp);
        if (!Number.isNaN(t)) {
          if (t < firstTs) firstTs = t;
          if (t > lastTs) lastTs = t;
        }
      }
      if (obj.type === "turn_context" && obj.payload?.model) {
        model = obj.payload.model;
      }
      if (obj.type === "event_msg" && obj.payload?.type === "token_count" && obj.payload?.info?.total_token_usage) {
        const u = obj.payload.info.total_token_usage;
        inputTokens = u.input_tokens ?? inputTokens;
        cachedInputTokens = u.cached_input_tokens ?? cachedInputTokens;
        outputTokens = u.output_tokens ?? outputTokens;
        reasoningTokens = u.reasoning_output_tokens ?? reasoningTokens;
        totalTokens = u.total_tokens ?? inputTokens + outputTokens;
        turns++;
      }
      if (
        obj.type === "response_item" &&
        (obj.payload?.type === "function_call_output" || obj.payload?.type === "custom_tool_call_output")
      ) {
        const rawOut = obj.payload?.output;
        const text =
          typeof rawOut === "string"
            ? rawOut
            : Array.isArray(rawOut)
              ? rawOut.map((part: { text?: string }) => part?.text ?? "").join("")
              : "";
        if (text) cliCalls.push(...extractBendCliTimingsFromText(text));
      }
    } catch {
      // ignore malformed line
    }
  }

  return {
    benchId,
    provider: "codex",
    model,
    logFile: filePath,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningTokens,
    totalTokens: totalTokens || inputTokens + outputTokens,
    durationSec: firstTs < Infinity ? Number(((lastTs - firstTs) / 1000).toFixed(1)) : 0,
    turns,
    bendCliCalls: cliCalls,
    totalBendCliMs: cliCalls.reduce((s, c) => s + c.durationMs, 0),
  };
}

function parseClaudeSession(filePath: string, benchId: string): RunTelemetry {
  const raw = readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  let firstTs = Infinity;
  let lastTs = 0;
  let model = "claude-haiku-5-5";
  // Deduplicate streaming chunks by message.id (keep final usage per assistant message)
  const msgUsage = new Map<
    string,
    { input: number; cacheCreate: number; cacheRead: number; output: number }
  >();
  const cliCalls: Array<{ cmd: string; durationMs: number }> = [];

  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj.timestamp) {
        const t = Date.parse(obj.timestamp);
        if (!Number.isNaN(t)) {
          if (t < firstTs) firstTs = t;
          if (t > lastTs) lastTs = t;
        }
      }
      const msg = obj.message;
      if (msg?.role === "assistant" && msg?.id && msg?.usage) {
        if (msg.model) model = msg.model;
        const u = msg.usage;
        msgUsage.set(msg.id, {
          input: u.input_tokens ?? 0,
          cacheCreate: u.cache_creation_input_tokens ?? 0,
          cacheRead: u.cache_read_input_tokens ?? 0,
          output: u.output_tokens ?? 0,
        });
      }
      if (msg?.role === "user" && Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block?.type === "tool_result") {
            const text =
              typeof block.content === "string"
                ? block.content
                : Array.isArray(block.content)
                  ? block.content.map((c: { text?: string }) => c?.text ?? "").join("\n")
                  : "";
            if (text) cliCalls.push(...extractBendCliTimingsFromText(text));
          }
        }
      }
    } catch {
      // ignore
    }
  }

  let inputTokens = 0;
  let cachedInputTokens = 0;
  let outputTokens = 0;
  for (const u of msgUsage.values()) {
    inputTokens += u.input + u.cacheCreate + u.cacheRead;
    cachedInputTokens += u.cacheRead;
    outputTokens += u.output;
  }

  return {
    benchId,
    provider: "claude",
    model,
    logFile: filePath,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningTokens: 0,
    totalTokens: inputTokens + outputTokens,
    durationSec: firstTs < Infinity ? Number(((lastTs - firstTs) / 1000).toFixed(1)) : 0,
    turns: msgUsage.size,
    bendCliCalls: cliCalls,
    totalBendCliMs: cliCalls.reduce((s, c) => s + c.durationMs, 0),
  };
}

function parseAntigravitySession(filePath: string, benchId: string): RunTelemetry {
  const raw = readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/).filter(Boolean);
  let firstTs = Infinity;
  let lastTs = 0;
  let model = "gemini-4-hydrogen";
  let inputTokens = 0;
  let cachedInputTokens = 0;
  let outputTokens = 0;
  let turns = 0;
  const cliCalls: Array<{ cmd: string; durationMs: number }> = [];

  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj.created_at) {
        const t = Date.parse(obj.created_at);
        if (!Number.isNaN(t)) {
          if (t < firstTs) firstTs = t;
          if (t > lastTs) lastTs = t;
        }
      }
      if (obj.type === "PLANNER_RESPONSE") {
        if (obj.model) model = obj.model;
        // Antigravity logs uncached input_tokens separately from cache_read_tokens
        const uncachedIn = obj.input_tokens ?? 0;
        const cacheRead = obj.cache_read_tokens ?? 0;
        inputTokens += uncachedIn + cacheRead;
        cachedInputTokens += cacheRead;
        outputTokens += obj.output_tokens ?? 0;
        turns++;
      }
      if ((obj.type === "GENERIC" || obj.type === "SYSTEM_MESSAGE") && typeof obj.content === "string") {
        // Ignore echoed command lines; only parse command outputs
        if (obj.content.includes("Command output:") || obj.content.includes("finished with result:")) {
          cliCalls.push(...extractBendCliTimingsFromText(obj.content));
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    benchId,
    provider: "antigravity",
    model,
    logFile: filePath,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningTokens: 0,
    totalTokens: inputTokens + outputTokens,
    durationSec: firstTs < Infinity ? Number(((lastTs - firstTs) / 1000).toFixed(1)) : 0,
    turns,
    bendCliCalls: cliCalls,
    totalBendCliMs: cliCalls.reduce((s, c) => s + c.durationMs, 0),
  };
}

function main() {
  const benchIds = process.argv.slice(2);
  if (benchIds.length === 0) {
    console.error("Usage: bun scripts/collect-bench-telemetry.ts <bench-id-1> [bench-id-2 ...]");
    process.exit(1);
  }

  const home = os.homedir();
  const codexFiles = [
    ...walkFiles(path.join(home, ".codex/sessions"), (n) => n.endsWith(".jsonl"), 24),
    ...walkFiles(path.join(home, ".codex/archived_sessions"), (n) => n.endsWith(".jsonl"), 24),
  ];
  const claudeFiles = walkFiles(
    path.join(home, ".claude/projects/-Users-brandonpieczka-repos-bend"),
    (n) => n.endsWith(".jsonl"),
    24,
  );
  const agyFiles = walkFiles(
    path.join(home, ".t3/userdata/providers/antigravity"),
    (n) => n === "transcript_full.jsonl",
    24,
  );

  // Exclude the parent coordinator transcript (this conversation)
  const parentConvId = "5079ef91-e8dc-43a0-8832-9296ea80cd90";
  const childAgyFiles = agyFiles.filter((f) => !f.includes(parentConvId));

  const results: RunTelemetry[] = [];

  for (const id of benchIds) {
    const marker = `[BENCH-ID: ${id}]`;
    let matched: RunTelemetry | null = null;

    for (const f of codexFiles) {
      if (readFileSync(f, "utf8").includes(marker)) {
        matched = parseCodexSession(f, id);
        break;
      }
    }
    if (!matched) {
      for (const f of claudeFiles) {
        if (readFileSync(f, "utf8").includes(marker)) {
          matched = parseClaudeSession(f, id);
          break;
        }
      }
    }
    if (!matched) {
      for (const f of childAgyFiles) {
        if (readFileSync(f, "utf8").includes(marker)) {
          matched = parseAntigravitySession(f, id);
          break;
        }
      }
    }

    if (matched) {
      results.push(matched);
    } else {
      results.push({
        benchId: id,
        provider: "unknown",
        model: "unknown",
        logFile: "",
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        totalTokens: 0,
        durationSec: 0,
        turns: 0,
        bendCliCalls: [],
        totalBendCliMs: 0,
      });
    }
  }

  console.log(JSON.stringify(results, null, 2));
}

main();
