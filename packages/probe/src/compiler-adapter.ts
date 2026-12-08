import type { CdpClient, PageSession } from "./cdp.ts";

export interface CdpPageLike {
  goto(url: string): Promise<{ ok(): boolean } | null>;
  evaluate<R, Arg = unknown>(fn: (arg: Arg) => R, arg: Arg): Promise<R>;
}

export interface CdpBrowserContextLike {
  addInitScript(script: string): Promise<void>;
  newPage(): Promise<CdpPageLike>;
  close(): Promise<void>;
}

export interface CdpBrowserLike {
  newContext(options: { viewport: { width: number; height: number } }): Promise<CdpBrowserContextLike>;
}

/**
 * Bridges Creak's zero-dependency CDP client (`@creak/probe`) to `@creak/compiler`'s
 * structural `BrowserLike` interface (`verifyInBrowser`) without needing Playwright.
 */
export function createCdpBrowserAdapter(client: CdpClient): CdpBrowserLike {
  return {
    async newContext({ viewport }) {
      const initScripts: string[] = [];
      let pageSession: PageSession | null = null;

      return {
        async addInitScript(script: string) {
          initScripts.push(script);
          if (pageSession) {
            await pageSession.send("Page.addScriptToEvaluateOnNewDocument", { source: script });
          }
        },
        async newPage() {
          pageSession = await client.createPage();
          await pageSession.init();
          await pageSession.setViewport({
            width: viewport.width,
            height: viewport.height,
            mobile: viewport.width <= 480,
            hasTouch: viewport.width <= 480,
            deviceScaleFactor: 1,
          });
          for (const script of initScripts) {
            await pageSession.send("Page.addScriptToEvaluateOnNewDocument", { source: script });
          }
          const session = pageSession;
          return {
            async goto(url: string) {
              try {
                await session.navigate(url);
                return { ok: () => true };
              } catch {
                return { ok: () => false };
              }
            },
            async evaluate<R, Arg = unknown>(fn: (arg: Arg) => R, arg: Arg): Promise<R> {
              const serializedArg = arg === undefined ? "undefined" : JSON.stringify(arg);
              const expr = `(${fn.toString()})(${serializedArg})`;
              return session.evaluate<R>(expr);
            },
          };
        },
        async close() {
          if (pageSession) {
            await pageSession.close().catch(() => {});
            pageSession = null;
          }
        },
      };
    },
  };
}
