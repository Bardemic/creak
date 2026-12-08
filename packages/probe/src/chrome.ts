import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const DAEMON_STATE_PATH = path.join(os.tmpdir(), "creak-cdp-daemon.json");

export interface DaemonState {
  pid: number;
  port: number;
  wsUrl: string;
  chromePath: string;
  startedAt: number;
}

/**
 * Discovers a local Chromium / Google Chrome executable without requiring a separate download.
 */
export function findChromeExecutable(): string {
  if (process.env.CREAK_CHROME_PATH && existsSync(process.env.CREAK_CHROME_PATH)) {
    return process.env.CREAK_CHROME_PATH;
  }

  // 1. Check Playwright's cached Chromium binaries (fast, headless-friendly)
  const home = os.homedir();
  const pwDirs = [
    path.join(home, "Library", "Caches", "ms-playwright"),
    path.join(home, ".cache", "ms-playwright"),
  ];

  for (const pwDir of pwDirs) {
    if (!existsSync(pwDir)) continue;
    try {
      const entries = readdirSync(pwDir)
        .filter((e) => e.startsWith("chromium-") || e.startsWith("chromium_headless_shell-"))
        .sort()
        .reverse();

      // Prefer full chromium over headless_shell so CDP screenshots & CSSOM behave identically to Chrome
      const sorted = [
        ...entries.filter((e) => e.startsWith("chromium-")),
        ...entries.filter((e) => e.startsWith("chromium_headless_shell-")),
      ];

      for (const dir of sorted) {
        const base = path.join(pwDir, dir);
        const candidates = [
          path.join(base, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
          path.join(base, "chrome-mac-arm64", "Chromium.app", "Contents", "MacOS", "Chromium"),
          path.join(base, "chrome-mac", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
          path.join(base, "chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"),
          path.join(base, "chrome-mac", "headless_shell"),
          path.join(base, "chrome-mac-arm64", "headless_shell"),
          path.join(base, "chrome-linux", "chrome"),
          path.join(base, "chrome-linux", "headless_shell"),
        ];
        for (const c of candidates) {
          if (existsSync(c)) return c;
        }
      }
    } catch {
      // ignore read errors
    }
  }

  // 2. Standard macOS / Linux browser paths
  const systemCandidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];

  for (const c of systemCandidates) {
    if (existsSync(c)) return c;
  }

  throw new Error(
    "Could not find a local Chrome or Chromium binary. Install Google Chrome or set CREAK_CHROME_PATH.",
  );
}

async function probeWsEndpoint(port: number): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 350);
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { webSocketDebuggerUrl?: string };
    return data.webSocketDebuggerUrl ?? null;
  } catch {
    return null;
  }
}

export async function getRunningDaemon(): Promise<DaemonState | null> {
  if (!existsSync(DAEMON_STATE_PATH)) return null;
  try {
    const raw = JSON.parse(readFileSync(DAEMON_STATE_PATH, "utf8")) as DaemonState;
    const wsUrl = await probeWsEndpoint(raw.port);
    if (wsUrl) {
      return { ...raw, wsUrl };
    }
  } catch {
    // stale state
  }
  return null;
}

export async function stopDaemon(): Promise<boolean> {
  if (!existsSync(DAEMON_STATE_PATH)) return false;
  try {
    const raw = JSON.parse(readFileSync(DAEMON_STATE_PATH, "utf8")) as DaemonState;
    try {
      process.kill(raw.pid, "SIGTERM");
    } catch {
      // already exited
    }
    rmSync(DAEMON_STATE_PATH, { force: true });
    return true;
  } catch {
    rmSync(DAEMON_STATE_PATH, { force: true });
    return false;
  }
}

export interface BrowserHandle {
  wsUrl: string;
  reusedDaemon: boolean;
  dispose: () => Promise<void>;
}

/**
 * Connects to the warm local headless Chromium daemon, or spawns one if needed.
 * Pass `useDaemon: false` to launch an ephemeral browser that exits when disposed.
 */
export async function acquireBrowser(opts: { useDaemon?: boolean } = {}): Promise<BrowserHandle> {
  const useDaemon = opts.useDaemon ?? true;

  if (useDaemon) {
    const existing = await getRunningDaemon();
    if (existing) {
      return {
        wsUrl: existing.wsUrl,
        reusedDaemon: true,
        dispose: async () => {
          // Keep warm daemon alive for fast subsequent `creak verify` / `creak check` runs.
        },
      };
    }
  }

  const chromePath = findChromeExecutable();
  const userDataDir = path.join(
    os.tmpdir(),
    `creak-chrome-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  );
  mkdirSync(userDataDir, { recursive: true });
  const stderrLogPath = path.join(userDataDir, "chrome-stderr.log");
  writeFileSync(stderrLogPath, "", "utf8");

  const args = [
    "--headless=new",
    "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1",
    "--use-mock-keychain",
    "--password-store=basic",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-background-timer-throttling",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--disable-default-apps",
    "--disable-extensions",
    "--disable-sync",
    "--metrics-recording-only",
    "--mute-audio",
    "--hide-scrollbars",
    "--force-color-profile=srgb",
    `--user-data-dir=${userDataDir}`,
    "about:blank",
  ];

  // For detached daemons, redirect stderr to a file instead of a pipe so Chromium
  // never dies from SIGPIPE when the spawning CLI process exits and closes the pipe.
  const proc = Bun.spawn([chromePath, ...args], {
    stdin: "ignore",
    stdout: "ignore",
    stderr: useDaemon ? Bun.file(stderrLogPath) : "pipe",
    detached: useDaemon,
  });

  if (useDaemon) {
    proc.unref();
  }

  let disposed = false;
  const cleanupEphemeral = () => {
    if (disposed || useDaemon) return;
    disposed = true;
    try {
      proc.kill("SIGTERM");
    } catch {
      // ignore
    }
    setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {
        // already exited
      }
    }, 500).unref?.();
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  if (!useDaemon) {
    process.once("exit", cleanupEphemeral);
  }

  let wsUrl: string;
  try {
    wsUrl = useDaemon
      ? await waitForDevToolsWsUrlFromFiles(userDataDir, stderrLogPath, 10_000)
      : await waitForDevToolsWsUrl(proc.stderr as ReadableStream<Uint8Array>, 10_000);
  } catch (err) {
    cleanupEphemeral();
    throw err;
  }
  const portMatch = wsUrl.match(/127\.0\.0\.1:(\d+)/);
  const port = portMatch ? Number(portMatch[1]) : 0;

  if (useDaemon && port > 0) {
    const state: DaemonState = {
      pid: proc.pid,
      port,
      wsUrl,
      chromePath,
      startedAt: Date.now(),
    };
    writeFileSync(DAEMON_STATE_PATH, JSON.stringify(state, null, 2), "utf8");
  }

  return {
    wsUrl,
    reusedDaemon: false,
    dispose: async () => {
      if (!useDaemon) {
        process.off("exit", cleanupEphemeral);
        cleanupEphemeral();
      }
    },
  };
}

async function waitForDevToolsWsUrl(
  stderr: ReadableStream<Uint8Array>,
  timeoutMs: number,
): Promise<string> {
  const reader = stderr.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const deadline = Date.now() + timeoutMs;

  try {
    while (Date.now() < deadline) {
      const remaining = Math.max(50, deadline - Date.now());
      const readPromise = reader.read();
      const timeoutPromise = new Promise<{ done: true; value: undefined }>((resolve) =>
        setTimeout(() => resolve({ done: true, value: undefined }), remaining),
      );
      const { done, value } = await Promise.race([readPromise, timeoutPromise]);
      if (value) {
        buffer += decoder.decode(value, { stream: true });
        const match = buffer.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match && match[1]) {
          // Cancel reader so detached daemon doesn't keep parent's event loop pinned
          void reader.cancel();
          return match[1];
        }
      }
      if (done) break;
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // ignore
    }
  }

  throw new Error(`Timed out waiting for Chromium CDP endpoint. Output:\n${buffer.slice(0, 600)}`);
}

async function waitForDevToolsWsUrlFromFiles(
  userDataDir: string,
  stderrLogPath: string,
  timeoutMs: number,
): Promise<string> {
  const activePortPath = path.join(userDataDir, "DevToolsActivePort");
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (existsSync(activePortPath)) {
      try {
        const lines = readFileSync(activePortPath, "utf8")
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length >= 2 && /^\d+$/.test(lines[0]!) && lines[1]!.startsWith("/")) {
          return `ws://127.0.0.1:${lines[0]}${lines[1]}`;
        }
      } catch {
        // retry while Chromium finishes flushing
      }
    }
    if (existsSync(stderrLogPath)) {
      try {
        const log = readFileSync(stderrLogPath, "utf8");
        const match = log.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match && match[1]) {
          return match[1];
        }
      } catch {
        // retry
      }
    }
    await new Promise((r) => setTimeout(r, 40));
  }

  let output = "";
  try {
    output = readFileSync(stderrLogPath, "utf8").slice(0, 600);
  } catch {
    // ignore
  }
  throw new Error(`Timed out waiting for Chromium CDP endpoint. Output:\n${output}`);
}
