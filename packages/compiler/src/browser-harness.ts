import { executePlan, type Case, type Fixture } from './router-discovery.ts'
import { measuredTruncation, type Finding } from './project.ts'

export interface PageLike {
  goto(url: string): Promise<{ ok(): boolean } | null>
  evaluate<R, Arg = unknown>(fn: (arg: Arg) => R, arg: Arg): Promise<R>
}

export interface BrowserContextLike {
  addInitScript(script: string): Promise<void>
  newPage(): Promise<PageLike>
  close(): Promise<void>
}

export interface BrowserLike {
  newContext(options: { viewport: { width: number; height: number } }): Promise<BrowserContextLike>
}

export interface BrowserAdapter {
  origin: string
  prepare(context: BrowserContextLike, fixture: Fixture): Promise<void>
  ready(page: PageLike, scenario: Case): Promise<void>
  // Select the row whose unused inline space the designer wants to inspect.
  rowSelector?: string
  stress?: boolean
}

export async function verifyInBrowser(
  browser: BrowserLike,
  cases: readonly Case[],
  fixtures: readonly Fixture[],
  adapter: BrowserAdapter,
) {
  return executePlan(cases, fixtures, async (scenario, fixture) => {
    const context = await browser.newContext({ viewport: { width: scenario.width, height: 900 } })
    return {
      async verify() {
        await adapter.prepare(context, fixture)
        if (adapter.stress) await context.addInitScript('globalThis.__CREAK_STRESS__ = true')
        const page = await context.newPage()
        const response = await page.goto(new URL(scenario.url, adapter.origin).href)
        if (!response?.ok()) throw new Error('Navigation failed for ' + scenario.url)
        await adapter.ready(page, scenario)
        const snapshot = await page.evaluate((rowSelector) => {
          function hidden(el: Element) {
            for (let n: Element | null = el; n; n = n.parentElement) {
              const css = getComputedStyle(n)
              if (
                css.display === 'none' ||
                css.visibility === 'hidden' ||
                css.clipPath === 'inset(50%)' ||
                /^rect\(0px, 0px, 0px, 0px\)$/.test(css.clip) ||
                (css.width === '1px' && css.height === '1px' && css.overflow === 'hidden')
              )
                return true
            }
            return !el.getClientRects().length
          }
          const controls = [
            ...document.querySelectorAll<HTMLElement>('button,a[href],input,[role="button"]'),
          ]
          const rows = [...document.querySelectorAll<HTMLElement>('[data-creak-slot]')]
            .filter((el) => !hidden(el))
            .map((el) => {
              const box = el.getBoundingClientRect(),
                parent = rowSelector && el.closest(rowSelector)
              const clips = ['hidden', 'clip'].includes(getComputedStyle(el).overflowX)
              let freeRowWidth = 0
              // Only use direct children in a left-to-right row. Nested boxes can have other constraints.
              if (
                clips &&
                parent &&
                parent === el.parentElement &&
                getComputedStyle(parent).direction === 'ltr'
              ) {
                let end =
                  parent.getBoundingClientRect().left +
                  parent.clientLeft +
                  parent.clientWidth -
                  parseFloat(getComputedStyle(parent).paddingRight)
                for (const sibling of parent.children) {
                  const r = sibling.getBoundingClientRect()
                  if (sibling !== el && r.top < box.bottom && r.bottom > box.top && r.left >= box.right)
                    end = Math.min(end, r.left)
                }
                freeRowWidth = Math.max(0, Math.floor(end - box.right))
              }
              return {
                source: el.dataset.creakSrc!,
                text: el.textContent,
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
                freeRowWidth,
                teaser: el.dataset.creakSlot === 'prose' && !!el.closest('a[href],button'),
              }
            })
          return {
            width: innerWidth,
            url: location.pathname,
            scrollWidth: document.documentElement.scrollWidth,
            rows,
            hiddenControls: controls.filter(hidden).length,
            smallControls: controls
              .filter((el) => !hidden(el))
              .filter((el) => {
                const b = el.getBoundingClientRect()
                return b.width < 24 || b.height < 24
              })
              .map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim()),
          }
        }, adapter.rowSelector)
        const findings: Finding[] = []
        if (snapshot.scrollWidth > snapshot.width + 1) {
          findings.push({
            code: 'page-overflow',
            file: scenario.url,
            line: 1,
            subject: `${scenario.width}px`,
            symptom: 'The page overflows horizontally at this viewport width.',
            cause: `Document scrollWidth is ${snapshot.scrollWidth}px inside a ${snapshot.width}px viewport (+${snapshot.scrollWidth - snapshot.width}px).`,
            tradeoffs: [
              'Allow wide containers to wrap, shrink (min-width: 0), or scroll locally.',
              'Add a responsive breakpoint before the overflowing width.',
            ],
          })
        }
        for (const row of snapshot.rows) {
          const at = row.source.lastIndexOf(':')
          const finding = measuredTruncation(
            row.source.slice(0, at),
            Number(row.source.slice(at + 1)),
            'text',
            row,
          )
          if (finding) findings.push(finding)
        }
        return { ...snapshot, findings }
      },
      close: () => context.close(),
    }
  })
}
