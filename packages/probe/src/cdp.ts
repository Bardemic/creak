import { PNG } from "pngjs";

interface PendingCall {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
}

type EventListener = (params: any) => void;

/**
 * Lightweight, zero-dependency CDP client running directly over Bun's native WebSocket.
 */
export class CdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();
  private listeners = new Map<string, Set<EventListener>>();
  private closed = false;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(typeof ev.data === "string" ? ev.data : String(ev.data)) as {
          id?: number;
          result?: any;
          error?: { code: number; message: string };
          method?: string;
          params?: any;
          sessionId?: string;
        };

        if (typeof msg.id === "number") {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.error) {
              entry.reject(new Error(`CDP error ${msg.error.code}: ${msg.error.message}`));
            } else {
              entry.resolve(msg.result);
            }
          }
          return;
        }

        if (msg.method) {
          const scopedKey = msg.sessionId ? `${msg.sessionId}:${msg.method}` : msg.method;
          for (const key of [scopedKey, msg.method]) {
            const set = this.listeners.get(key);
            if (set) {
              for (const fn of set) {
                fn(msg.params);
              }
            }
          }
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      this.closed = true;
      for (const [, p] of this.pending) {
        p.reject(new Error("CDP WebSocket closed"));
      }
      this.pending.clear();
    };
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`Timed out connecting to CDP at ${wsUrl}`));
      }, 5000);
      ws.onopen = () => {
        clearTimeout(timer);
        resolve(new CdpClient(ws));
      };
      ws.onerror = (err) => {
        clearTimeout(timer);
        reject(new Error(`Failed to connect to CDP at ${wsUrl}: ${String(err)}`));
      };
    });
  }

  send<T = any>(
    method: string,
    params: Record<string, any> = {},
    sessionId?: string,
    timeoutMs = 20_000,
  ): Promise<T> {
    if (this.closed) {
      return Promise.reject(new Error(`CDP connection closed before sending ${method}`));
    }
    const id = this.nextId++;
    const payload: Record<string, any> = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error(`CDP call ${method} timed out after ${timeoutMs}ms`));
        }
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.ws.send(JSON.stringify(payload));
    });
  }

  on(eventKey: string, handler: EventListener): () => void {
    let set = this.listeners.get(eventKey);
    if (!set) {
      set = new Set();
      this.listeners.set(eventKey, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  }

  async createPage(): Promise<PageSession> {
    let browserContextId: string | undefined;
    try {
      const ctx = await this.send<{ browserContextId: string }>("Target.createBrowserContext", {
        disposeOnDetach: true,
      });
      browserContextId = ctx.browserContextId;
    } catch {
      // Fallback to default context if unsupported
    }
    const { targetId } = await this.send<{ targetId: string }>("Target.createTarget", {
      url: "about:blank",
      ...(browserContextId ? { browserContextId } : {}),
    });
    const { sessionId } = await this.send<{ sessionId: string }>("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const page = new PageSession(this, targetId, sessionId, browserContextId);
    await page.init();
    return page;
  }

  close(): void {
    if (!this.closed) {
      this.closed = true;
      this.ws.close();
    }
  }
}

export interface ClipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class PageSession {
  private mediaFeatures = new Map<string, string>([
    ["prefers-color-scheme", "light"],
    ["hover", "hover"],
    ["pointer", "fine"],
  ]);
  private viewportSize = { width: 1280, height: 800 };

  constructor(
    public readonly client: CdpClient,
    public readonly targetId: string,
    public readonly sessionId: string,
    public readonly browserContextId?: string,
  ) {}

  private async syncEmulatedMedia(): Promise<void> {
    const features = Array.from(this.mediaFeatures.entries()).map(([name, value]) => ({
      name,
      value,
    }));
    await this.send("Emulation.setEmulatedMedia", { features });
  }

  async init(): Promise<void> {
    // Auto-dismiss native alert()/confirm()/prompt() dialogs so crawling buttons can never deadlock CDP
    this.on("Page.javascriptDialogOpening", () => {
      void this.send("Page.handleJavaScriptDialog", { accept: false }).catch(() => {});
    });
    await Promise.all([
      this.send("Page.enable"),
      this.send("DOM.enable"),
      this.send("CSS.enable"),
      this.send("Runtime.enable"),
      this.send("Network.enable"),
    ]);
    // Sandbox clipboard APIs before any page script executes so even early-bound references
    // never clobber the developer's OS clipboard or trigger browser clipboard permission prompts.
    await this.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `(() => {
        if (window.__creakClipboardPreloaded) return;
        window.__creakClipboardPreloaded = true;
        window.__creakClipboardCount = 0;
        const sandboxWriteText = async () => {
          window.__creakClipboardCount = (window.__creakClipboardCount || 0) + 1;
        };
        const sandboxWrite = async () => {
          window.__creakClipboardCount = (window.__creakClipboardCount || 0) + 1;
        };
        window.__creakSandboxWriteText = sandboxWriteText;
        window.__creakSandboxWrite = sandboxWrite;
        try {
          if (typeof Clipboard !== "undefined" && Clipboard.prototype) {
            try { Object.defineProperty(Clipboard.prototype, "writeText", { configurable: true, writable: true, value: sandboxWriteText }); } catch {}
            try { Object.defineProperty(Clipboard.prototype, "write", { configurable: true, writable: true, value: sandboxWrite }); } catch {}
          }
          if (navigator.clipboard) {
            try { navigator.clipboard.writeText = sandboxWriteText; } catch {
              Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, writable: true, value: sandboxWriteText });
            }
            try { navigator.clipboard.write = sandboxWrite; } catch {
              Object.defineProperty(navigator.clipboard, "write", { configurable: true, writable: true, value: sandboxWrite });
            }
          } else {
            Object.defineProperty(navigator, "clipboard", {
              configurable: true,
              value: { writeText: sandboxWriteText, write: sandboxWrite },
            });
          }
        } catch {}
        try {
          const origExec = Document.prototype.execCommand;
          const sandboxExec = function(cmd, ...rest) {
            if (String(cmd).toLowerCase() === "copy") {
              window.__creakClipboardCount = (window.__creakClipboardCount || 0) + 1;
              return true;
            }
            return origExec.call(this, cmd, ...rest);
          };
          window.__creakSandboxExec = sandboxExec;
          Document.prototype.execCommand = sandboxExec;
        } catch {}
      })();`,
    }).catch(() => {});
  }

  send<T = any>(method: string, params: Record<string, any> = {}): Promise<T> {
    return this.client.send<T>(method, params, this.sessionId);
  }

  on(method: string, handler: EventListener): () => void {
    return this.client.on(`${this.sessionId}:${method}`, handler);
  }

  async setViewport(opts: {
    width: number;
    height: number;
    mobile?: boolean;
    hasTouch?: boolean;
    deviceScaleFactor?: number;
  }): Promise<void> {
    this.viewportSize = { width: opts.width, height: opts.height };
    await this.send("Emulation.setDeviceMetricsOverride", {
      width: opts.width,
      height: opts.height,
      deviceScaleFactor: opts.deviceScaleFactor ?? 1,
      // Keep mobile: false so Chromium locks the CSS layout viewport strictly to opts.width
      // instead of shrink-to-fit zooming out when content overflows horizontally.
      mobile: false,
    });
    const touchEnabled = Boolean(opts.hasTouch ?? opts.mobile ?? false);
    await this.send("Emulation.setTouchEmulationEnabled", {
      enabled: touchEnabled,
      ...(touchEnabled ? { maxTouchPoints: 5 } : {}),
    });
    this.mediaFeatures.set("hover", opts.mobile ? "none" : "hover");
    this.mediaFeatures.set("pointer", opts.mobile ? "coarse" : "fine");
    await this.syncEmulatedMedia();
  }

  async setColorScheme(scheme: "light" | "dark"): Promise<void> {
    this.mediaFeatures.set("prefers-color-scheme", scheme);
    await this.syncEmulatedMedia();
  }

  async navigate(url: string, opts: { timeoutMs?: number } = {}): Promise<void> {
    const timeoutMs = opts.timeoutMs ?? 15_000;
    let unsubLoad: (() => void) | null = null;
    const loaded = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        unsubLoad?.();
        reject(new Error(`Navigation to ${url} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      unsubLoad = this.on("Page.loadEventFired", () => {
        clearTimeout(timer);
        unsubLoad?.();
        resolve();
      });
    });

    const navRes = await this.send<{ frameId?: string; errorText?: string }>("Page.navigate", { url });
    if (navRes?.errorText) {
      const cleanup = unsubLoad as (() => void) | null;
      cleanup?.();
      throw new Error(`Failed to navigate to ${url}: ${navRes.errorText}`);
    }
    await loaded;
    const finalHref = await this.evaluate<string>(`window.location.href`).catch(() => "");
    if (finalHref.startsWith("chrome-error://")) {
      throw new Error(`Navigation to ${url} failed (Chrome error page: ${finalHref})`);
    }
    await this.waitForStableFrames();
  }

  async waitFrames(count = 1): Promise<void> {
    const fallbackMs = Math.max(80, count * 80);
    await this.evaluate(`new Promise(resolve => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      setTimeout(finish, ${fallbackMs});
      const raf = window.__creakOrigRAF || requestAnimationFrame;
      let rem = ${Math.max(1, count)};
      const step = () => {
        if (--rem <= 0) finish();
        else raf(step);
      };
      raf(step);
    })`);
  }

  async waitForStableFrames(): Promise<void> {
    await this.evaluate(`(async () => {
      if (document.fonts && document.fonts.ready) {
        await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1500))]);
      }
      await new Promise(resolve => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        setTimeout(finish, 180);
        const raf = window.__creakOrigRAF || requestAnimationFrame;
        raf(() => raf(finish));
      });
    })()`);
  }

  async evaluate<T = any>(expression: string): Promise<T> {
    const res = await this.send<{
      result: { value?: T; type?: string; description?: string };
      exceptionDetails?: { text?: string; exception?: { description?: string } };
    }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });

    if (res.exceptionDetails) {
      const detail =
        res.exceptionDetails.exception?.description ??
        res.exceptionDetails.text ??
        "Unknown evaluation error";
      throw new Error(`Page evaluation failed: ${detail}`);
    }
    return res.result.value as T;
  }

  /**
   * Resolves a DOM element by CSS selector to a CDP nodeId.
   */
  async queryNodeId(selector: string): Promise<number | null> {
    const { root } = await this.send<{ root: { nodeId: number } }>("DOM.getDocument", {
      depth: 1,
    });
    try {
      const { nodeId } = await this.send<{ nodeId: number }>("DOM.querySelector", {
        nodeId: root.nodeId,
        selector,
      });
      return nodeId && nodeId > 0 ? nodeId : null;
    } catch {
      return null;
    }
  }

  async forcePseudoState(nodeId: number, states: string[]): Promise<void> {
    await this.send("CSS.forcePseudoState", {
      nodeId,
      forcedPseudoClasses: states,
    });
  }

  async dispatchMouseMove(x: number, y: number): Promise<void> {
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x,
      y,
      button: "none",
    });
  }

  async dispatchMouseClick(x: number, y: number): Promise<void> {
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x,
      y,
      button: "none",
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x,
      y,
      button: "left",
      clickCount: 1,
    });
    await this.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x,
      y,
      button: "left",
      clickCount: 1,
    });
  }

  /**
   * Captures a small PNG clip in document/page CSS pixels (at DPR=1) and decodes it to raw RGBA pixels.
   */
  async captureClipPng(clip: ClipRect): Promise<PNG> {
    const safeClip = {
      x: Math.max(0, Math.floor(clip.x)),
      y: Math.max(0, Math.floor(clip.y)),
      width: Math.max(1, Math.ceil(clip.width)),
      height: Math.max(1, Math.ceil(clip.height)),
      scale: 1,
    };
    const withinViewport =
      safeClip.x + safeClip.width <= this.viewportSize.width &&
      safeClip.y + safeClip.height <= this.viewportSize.height;
    const { data } = await this.send<{ data: string }>("Page.captureScreenshot", {
      format: "png",
      clip: safeClip,
      fromSurface: true,
      captureBeyondViewport: !withinViewport,
    });
    const buf = Buffer.from(data, "base64");
    return PNG.sync.read(buf);
  }

  async close(): Promise<void> {
    try {
      await this.client.send("Target.closeTarget", { targetId: this.targetId });
    } catch {
      // already closed
    }
    if (this.browserContextId) {
      try {
        await this.client.send("Target.disposeBrowserContext", {
          browserContextId: this.browserContextId,
        });
      } catch {
        // already disposed
      }
    }
  }
}
