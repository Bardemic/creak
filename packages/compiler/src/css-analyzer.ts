import postcss, { type Rule, type Declaration } from 'postcss'
import colors from 'color-string'
import { APCAcontrast, sRGBtoY } from 'apca-w3'
import type { Source, Finding } from './project.ts'
import type { ElementFact } from './ast-jsx.ts'

export interface ClassFact {
  file: string
  name: string
  hidden: boolean
  truncated: boolean
}
export interface IdentifierSite {
  file: string
  line: number
  expression: string
  ancestry: { tag: string; classKeys: string[] }[]
}
interface WrapRule {
  file: string
  line: number
  selectors: string[]
  property: string
  value: string
}

export function bindingWrapFindings(rules: WrapRule[], sites: IdentifierSite[]): Finding[] {
  const findings: Finding[] = []
  for (const rule of rules) {
    const site = sites.find((site) =>
      rule.selectors.some((selector) => {
        const parts = selector.trim().split(/\s+/)
        if (!parts.every((p) => /^(?:[a-z][\w-]*)?(?:\.[\w-]+)*$/i.test(p))) return false
        let start = 0
        return parts.every((part) => {
          const tag = part.match(/^[\w-]+/)?.[0]
          const classes = [...part.matchAll(/\.([\w-]+)/g)].map((m) =>
            rule.file.endsWith('.module.css') ? rule.file + '|' + (m[1] ?? '') : (m[1] ?? ''),
          )
          const index = site.ancestry.findIndex(
            (el, i) =>
              i >= start && (!tag || el.tag === tag) && classes.every((c) => el.classKeys.includes(c)),
          )
          start = index + 1
          return index >= 0
        })
      }),
    )
    if (site)
      findings.push({
        code: 'identifier-wrap',
        file: rule.file,
        line: rule.line,
        subject: rule.selectors.join(', '),
        symptom: 'An identifier can split inside a word.',
        cause: `${rule.property}: ${rule.value} reaches ${site.expression} at ${site.file}:${site.line}.`,
        tradeoffs: [
          'Reserve space for the identifier.',
          'Keep the column narrow and expose the full value on activation.',
        ],
      })
  }
  return findings
}

interface SizedClass {
  file: string
  line: number
  selector: string
  classKey: string
  prop: string
  value: string
}
export function controlSizeFindings(
  rules: SizedClass[],
  controls: {
    tag?: string
    classKeys: string[]
    clickable: boolean
    hidden: boolean
    ancestry?: { tag: string }[]
  }[],
): Finding[] {
  return rules
    .filter((r) =>
      controls.some(
        (c) =>
          c.clickable &&
          !c.hidden &&
          c.classKeys.includes(r.classKey) &&
          !(c.tag === 'input' && c.ancestry?.slice(0, -1).some((a) => a.tag === 'label')),
      ),
    )
    .map((r) => ({
      code: 'small-target',
      file: r.file,
      line: r.line,
      subject: r.selector,
      symptom: 'A control can have a small pointer target.',
      cause: `A visible JSX control uses this class. The rule sets ${r.prop} to ${r.value}.`,
      tradeoffs: ['Increase the hit area.', 'Check spacing and the computed target size in the browser.'],
    }))
}

interface Entry {
  file: string
  rule: Rule
  props: Map<string, string>
  scope: string[]
}

function theme(selector: string) {
  return selector
    .match(/\[data-theme\s*=\s*['"]?(dark|light)['"]?\]|\.(dark|light)(?:-mode)?\b/i)
    ?.slice(1)
    .find(Boolean)
    ?.toLowerCase()
}

function cssTheme(e: Entry) {
  return (
    theme(e.rule.selector) ??
    e.scope.join(' ').match(/prefers-color-scheme:\s*(dark|light)/i)?.[1]?.toLowerCase()
  )
}

function stripThemePrefix(selector: string): { themeName?: string; base: string } {
  const s = selector.trim()
  // e.g. `.dark .nav-item.active`, `:root[data-theme='dark'] .btn`, `html.dark .card`, `.app.dark .btn`
  const prefixRe =
    /^(?:(?::root|html|body|\.[\w-]+)?(?:\.(dark|light)(?:-mode)?|\[data-theme\s*=\s*['"]?(dark|light)['"]?\])\s+)(.+)$/i
  const m = prefixRe.exec(s)
  if (m && m[3]) {
    return { themeName: (m[1] ?? m[2])?.toLowerCase(), base: m[3].trim() }
  }
  return { base: s }
}

function verticalSpace(p: Map<string, string>) {
  const pad = (p.get('padding') ?? '').split(/\s+/)
  const block = (p.get('padding-block') ?? '').split(/\s+/)
  const top = p.get('padding-block-start') ?? p.get('padding-top') ?? (block[0] || pad[0])
  const bottom =
    p.get('padding-block-end') ??
    p.get('padding-bottom') ??
    (block[0] ? (block[1] ?? block[0]) : (pad[2] ?? pad[0]))
  return [top, bottom].every((v) => v !== undefined && Number.parseFloat(v) > 0)
}

export function hiddenBox(p: Map<string, string>) {
  const clipped =
    /rect\(0|inset\(50%/i.test(p.get('clip') ?? p.get('clip-path') ?? '') ||
    (p.get('overflow') === 'hidden' && parseFloat(p.get('width') ?? '') <= 1 && parseFloat(p.get('height') ?? '') <= 1)
  const invisibleInput =
    parseFloat(p.get('width') ?? '') <= 1 &&
    parseFloat(p.get('height') ?? '') <= 1 &&
    (parseFloat(p.get('opacity') ?? '1') === 0 || p.get('pointer-events') === 'none')
  return p.get('display') === 'none' || p.get('visibility') === 'hidden' || clipped || invisibleInput
}

function resolveColor(value: string, tokens: Map<string, string>, seen = new Set<string>()): number[] | null {
  const rgba = resolveColorRgba(value, tokens, seen)
  if (rgba && rgba[3] === 1) return rgba.slice(0, 3)
  return null
}

function resolveColorRgba(value: string, tokens: Map<string, string>, seen = new Set<string>()): [number, number, number, number] | null {
  const v = value.trim()
  if (/^(?:transparent|inherit|initial|unset|currentcolor|none)$/i.test(v)) return null
  if (/gradient\(|url\(/i.test(v)) return null
  const match = /^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/.exec(v)
  if (match) {
    const tokenName = match[1]!
    if (seen.has(tokenName)) return null
    const next = tokens.get(tokenName) ?? match[2]
    return next ? resolveColorRgba(next, tokens, new Set(seen).add(tokenName)) : null
  }
  const parsed = colors.get.rgb(v)
  if (parsed && parsed[3] !== undefined && parsed[3] > 0) {
    return [parsed[0]!, parsed[1]!, parsed[2]!, parsed[3]]
  }
  return null
}

function compositeOver(fg: [number, number, number, number], bg: number[]): number[] {
  const a = fg[3]
  if (a >= 1) return fg.slice(0, 3)
  return [
    Math.round(fg[0] * a + bg[0]! * (1 - a)),
    Math.round(fg[1] * a + bg[1]! * (1 - a)),
    Math.round(fg[2] * a + bg[2]! * (1 - a)),
  ]
}

function resolveNestedSelectors(rule: Rule): string[] {
  const chain: string[][] = [rule.selectors]
  for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) {
    if (p.type === 'rule') chain.unshift((p as Rule).selectors)
  }
  if (chain.length === 1) return rule.selectors
  let acc = chain[0]!
  for (let i = 1; i < chain.length; i++) {
    const next: string[] = []
    for (const parentSel of acc) {
      for (const childSel of chain[i]!) {
        const trimmed = childSel.trim()
        next.push(trimmed.includes('&') ? trimmed.replace(/&/g, parentSel.trim()) : `${parentSel.trim()} ${trimmed}`)
      }
    }
    acc = next
  }
  return acc
}

function isUnresolvableBgValue(value: string): boolean {
  const v = value.trim()
  if (/^(?:transparent|none|initial|inherit|unset)$/i.test(v)) return false
  if (/gradient\(|url\(/i.test(v)) return true
  const parsed = colors.get.rgb(v)
  if (parsed && parsed[3] !== undefined && parsed[3] < 1) return true
  return false
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function extractSimpleClasses(selector: string): string[] {
  // Strip pseudo-classes/elements when reading class names
  const cleaned = selector.replace(/::?[\w-]+(?:\([^)]*\))?/g, '')
  return [...cleaned.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!).filter(Boolean)
}

function selectorMatchesAncestry(
  selector: string,
  file: string,
  ancestry: { tag: string; classKeys: string[] }[],
): boolean {
  const stripped = selector
    .trim()
    .replace(/:(?:hover|focus|focus-visible|focus-within|active|visited|not\([^)]*\)|first-child|last-child|nth-child\([^)]*\))/g, '')
    .trim()
  if (!stripped || /::|\[|\+|~/.test(stripped)) return false
  // Support descendant (` `) and direct child (`>`) combinators
  const tokens = stripped
    .replace(/\s*>\s*/g, ' > ')
    .split(/\s+/)
    .filter(Boolean)

  const matchPart = (part: string, frame: { tag: string; classKeys: string[] }): boolean => {
    if (!/^(?:[a-z][\w-]*)?(?:\.[\w-]+)*$/i.test(part)) return false
    const tag = part.match(/^[a-z][\w-]*/i)?.[0]
    const classes = [...part.matchAll(/\.([\w-]+)/g)].map((m) =>
      file.endsWith('.module.css') ? file + '|' + (m[1] ?? '') : (m[1] ?? ''),
    )
    if (!tag && classes.length === 0) return false
    return (!tag || frame.tag === tag) && classes.every((c) => frame.classKeys.includes(c))
  }

  // Match right-to-left starting from the element itself (`ancestry[ancestry.length - 1]`)
  let partIdx = tokens.length - 1
  let frameIdx = ancestry.length - 1
  if (partIdx < 0 || frameIdx < 0) return false
  if (!matchPart(tokens[partIdx]!, ancestry[frameIdx]!)) return false
  partIdx--
  frameIdx--

  while (partIdx >= 0) {
    let direct = false
    if (tokens[partIdx] === '>') {
      direct = true
      partIdx--
    }
    if (partIdx < 0 || frameIdx < 0) return false
    const part = tokens[partIdx]!
    if (direct) {
      if (!matchPart(part, ancestry[frameIdx]!)) return false
      frameIdx--
    } else {
      let found = -1
      for (let i = frameIdx; i >= 0; i--) {
        if (matchPart(part, ancestry[i]!)) {
          found = i
          break
        }
      }
      if (found < 0) return false
      frameIdx = found - 1
    }
    partIdx--
  }
  return true
}

function buildIconOnlyClassifier(entries: Entry[], elements?: ElementFact[]) {
  const iconClassCount = new Map<string, number>()
  const textClassCount = new Map<string, number>()
  const iconPrefixes = new Set<string>()
  const textPrefixes = new Set<string>()

  if (elements && elements.length > 0) {
    for (const el of elements) {
      const targetMap = el.iconOnly ? iconClassCount : textClassCount
      for (const ck of el.classKeys) {
        targetMap.set(ck, (targetMap.get(ck) ?? 0) + 1)
      }
      for (const pref of el.dynamicClassPrefixes) {
        if (el.iconOnly) iconPrefixes.add(pref)
        else textPrefixes.add(pref)
      }
    }
  }

  // Also detect CSS co-occurrence: e.g. `.metric-icon.green` where `metric-icon` is strictly icon-only.
  const iconOnlyBaseClasses = new Set<string>()
  for (const [ck] of iconClassCount) {
    if (!textClassCount.has(ck)) iconOnlyBaseClasses.add(ck)
  }

  // Track compound selectors that explicitly declare both color + background (so e.g. `.activity-avatar.green`
  // overrides bare `.green`, leaving bare `.green` effective only on icon-only `.metric-icon.green`).
  const compoundPaintRules: { file: string; classes: string[] }[] = []
  for (const e of entries) {
    if (!(e.props.has('color') && (e.props.has('background') || e.props.has('background-color')))) continue
    for (const sel of e.rule.selectors) {
      const cleaned = stripThemePrefix(sel).base
      const last = cleaned.split(/[\s>+~]+/).pop() ?? cleaned
      const cls = extractSimpleClasses(last).map((c) =>
        e.file.endsWith('.module.css') ? e.file + '|' + c : c,
      )
      if (cls.length >= 2) compoundPaintRules.push({ file: e.file, classes: cls })
    }
  }

  const coOccurringIconClasses = new Set<string>()
  if (iconOnlyBaseClasses.size > 0) {
    for (const e of entries) {
      for (const sel of e.rule.selectors) {
        const cleaned = stripThemePrefix(sel).base
        for (const part of cleaned.split(/[\s>+~]+/)) {
          const classes = extractSimpleClasses(part).map((c) =>
            e.file.endsWith('.module.css') ? e.file + '|' + c : c,
          )
          if (classes.length >= 2 && classes.some((c) => iconOnlyBaseClasses.has(c))) {
            for (const c of classes) coOccurringIconClasses.add(c)
          }
        }
      }
    }
  }

  return function isIconOnlySelector(file: string, selectors: string[]): boolean {
    if (selectors.every((s) => /(?:\s|>|^)svg\b/i.test(s))) return true
    if (!elements || elements.length === 0) return false
    return selectors.every((sel) => {
      const cleaned = stripThemePrefix(sel).base
      const lastPart = cleaned.split(/[\s>+~]+/).pop() ?? cleaned
      const classes = extractSimpleClasses(lastPart)
      if (classes.length === 0) return false
      const keys = classes.map((c) => (file.endsWith('.module.css') ? file + '|' + c : c))
      // Set intersection: if ANY class in `.A.B` is strictly icon-only (A ⊆ IconOnly), then A ∩ B ⊆ IconOnly!
      if (keys.some((k) => iconOnlyBaseClasses.has(k))) return true
      // Prefix match (e.g. `glyph-1` from `glyph-${i}` on an icon-only span)
      if (
        classes.some((c) =>
          [...iconPrefixes].some((pref) => c.startsWith(pref) && !textPrefixes.has(pref)),
        )
      ) {
        return !keys.some((k) => textClassCount.has(k))
      }
      // Single modifier class (e.g. `.green` in luna-flags) co-occurring with an icon-only base class:
      // verify every non-overridden JSX element matching this selector is icon-only.
      if (keys.length === 1 && coOccurringIconClasses.has(keys[0]!)) {
        const target = keys[0]!
        const matching = elements.filter((el) => el.classKeys.includes(target))
        if (matching.length === 0) return true
        const effective = matching.filter(
          (el) =>
            !compoundPaintRules.some(
              (r) =>
                r.file === file &&
                r.classes.includes(target) &&
                r.classes.every((c) => el.classKeys.includes(c)),
            ),
        )
        return effective.length === 0 || effective.every((el) => el.iconOnly)
      }
      return false
    })
  }
}

export function analyzeCSS(
  files: Source[],
  options: { rootFontSize?: number; elements?: ElementFact[] } = {},
) {
  const rootFontSize = options.rootFontSize ?? 16
  const elements = options.elements
  const entries: Entry[] = []
  const classes: ClassFact[] = []
  const wrapRules: WrapRule[] = []
  const sizedClasses: SizedClass[] = []
  const tokenDefinitions: {
    name: string
    value: string
    references: string[]
    theme: string
    file: string
    line: number
  }[] = []
  const frequencies = new Map<number, number>()
  const viewports = new Set<number>([320, 1280])

  const addBoundary = (raw: string, unit: string, inclusiveMax: boolean) => {
    const px = parseFloat(raw) * (unit === 'px' ? 1 : rootFontSize)
    if (!Number.isFinite(px) || px < 240 || px > 2400) return
    const width = Math.round(px)
    frequencies.set(width, (frequencies.get(width) ?? 0) + 1)
    for (const candidate of [width - 1, width, width + 1]) {
      if (candidate >= 240 && candidate <= 2400) viewports.add(candidate)
    }
    if (inclusiveMax && width + 1 <= 2400) viewports.add(width + 1)
  }

  for (const { file, text } of files) {
    if (!file.endsWith('.css')) continue
    let sheet
    try {
      sheet = postcss.parse(text, { from: file })
    } catch {
      continue
    }
    sheet.walkAtRules(/^media$/i, (at) => {
      for (const m of at.params.matchAll(/\(\s*(min|max)-width\s*:\s*([\d.]+)(px|em|rem)\s*\)/gi)) {
        if (m[1] && m[2] && m[3]) addBoundary(m[2], m[3], m[1].toLowerCase() === 'max')
      }
      for (const m of at.params.matchAll(/\bwidth\s*(<=|>=|<|>|=)\s*([\d.]+)(px|em|rem)\b/gi)) {
        if (m[1] && m[2] && m[3]) addBoundary(m[2], m[3], ['<=', '>', '='].includes(m[1]))
      }
      for (const m of at.params.matchAll(/([\d.]+)(px|em|rem)\s*(<=|>=|<|>|=)\s*width\b/gi)) {
        if (m[1] && m[2] && m[3]) addBoundary(m[2], m[3], ['>=', '<', '='].includes(m[1]))
      }
    })
    sheet.walkRules((rule) => {
      const props = new Map<string, string>()
      const scope: string[] = []
      for (let parent = rule.parent; parent; parent = parent.type === 'root' ? undefined : parent.parent) {
        if (parent.type === 'atrule') scope.unshift(parent.name + ' ' + parent.params)
      }
      for (const d of rule.nodes) if (d.type === 'decl') props.set(d.prop, d.value)
      const resolvedSelectors = resolveNestedSelectors(rule)
      if (resolvedSelectors !== rule.selectors) {
        rule.selectors = resolvedSelectors
      }
      entries.push({ file, rule, props, scope })
      for (const selector of rule.selectors) {
        const name = /^\.([\w-]+)$/.exec(selector)?.[1]
        if (name)
          classes.push({
            file,
            name,
            hidden: scope.length === 0 && hiddenBox(props),
            truncated:
              props.get('text-overflow') === 'ellipsis' ||
              props.has('-webkit-line-clamp') ||
              props.has('line-clamp'),
          })
      }
    })
  }

  const findings: Finding[] = []
  const themeTokens = new Map<string, Map<string, string>>([['base', new Map()]])

  // Collect base & themed CSS custom properties (including .app / .app.dark / body.dark theme wrappers!)
  for (const e of entries) {
    if (e.scope.some((s) => s.startsWith('media ') && !s.includes('prefers-color-scheme'))) continue
    const customDecls = e.rule.nodes.filter(
      (n): n is Declaration => n.type === 'decl' && n.prop.startsWith('--'),
    )
    if (customDecls.length === 0) continue

    const explicitTheme = cssTheme(e)
    const isRootOrShell =
      e.rule.selectors.some((s) =>
        /^(?:(?::root|html|body|\.[\w-]+)?(?:\.(?:dark|light)(?:-mode)?|\[data-theme=['"]?(?:dark|light)['"]?\])|:root|html|body)$/i.test(
          s.trim(),
        ),
      ) ||
      (!explicitTheme && customDecls.length >= 3 && e.rule.selectors.every((s) => !/\s/.test(s.trim())))

    if (!isRootOrShell && !explicitTheme) continue
    // Only collect themed tokens from wrapper-level rules (not deeply nested `.dark .card { --x: ... }`)
    if (explicitTheme && e.rule.selectors.every((s) => /\s/.test(s.trim()))) continue

    const name = explicitTheme ?? 'base'
    if (!themeTokens.has(name)) themeTokens.set(name, new Map())
    for (const d of customDecls) {
      themeTokens.get(name)!.set(d.prop, d.value)
      tokenDefinitions.push({
        name: d.prop,
        value: d.value,
        references: [...d.value.matchAll(/var\(\s*(--[\w-]+)/g)]
          .map((m) => m[1])
          .filter((v): v is string => typeof v === 'string'),
        theme: name,
        file: e.file,
        line: d.source!.start!.line,
      })
    }
  }

  // Build map of theme-scoped selector overrides (e.g. `.dark .nav-item.active` -> override for `.nav-item.active` in `dark`)
  const themeOverrides = new Map<
    string,
    { color?: string; bg?: string; props: Map<string, string>; entry: Entry }
  >()
  for (const e of entries) {
    if (e.scope.some((s) => s.startsWith('media ') && !s.includes('prefers-color-scheme'))) continue
    const mediaTheme = e.scope
      .join(' ')
      .match(/prefers-color-scheme:\s*(dark|light)/i)?.[1]
      ?.toLowerCase()
    for (const sel of e.rule.selectors) {
      const stripped = stripThemePrefix(sel)
      const tName = stripped.themeName ?? mediaTheme
      if (!tName) continue
      const color = e.props.get('color')
      const bg = e.props.get('background-color') ?? e.props.get('background')
      if (!color && !bg) continue
      const key = `${tName}|${e.file}|${stripped.base}`
      const prev = themeOverrides.get(key)
      themeOverrides.set(key, {
        color: color ?? prev?.color,
        bg: bg ?? prev?.bg,
        props: new Map([...(prev?.props ?? []), ...e.props]),
        entry: e,
      })
    }
  }

  const isIconOnlySelector = buildIconOnlyClassifier(entries, elements)

  // Check if any stylesheet in the project has a global `:focus-visible` indicator
  const filesWithGlobalFocusVisible = new Set<string>()
  for (const e of entries) {
    if (
      e.rule.selectors.some((s) => /^(\*:focus-visible|:focus-visible)$/.test(s.trim())) &&
      ((e.props.has('outline') && !/^(?:none|0)$/i.test(e.props.get('outline')!.trim())) ||
        e.props.has('box-shadow'))
    ) {
      filesWithGlobalFocusVisible.add(e.file)
    }
  }
  const projectHasGlobalFocusVisible = filesWithGlobalFocusVisible.size > 0

  // Collect `:focus-within` container selectors per file (composite inputs like `.search-field:focus-within`)
  const focusWithinContainers = new Map<string, Set<string>>()
  for (const e of entries) {
    const hasVisual =
      (e.props.has('outline') && !/^(?:none|0)$/i.test(e.props.get('outline')!.trim())) ||
      e.props.has('box-shadow') ||
      e.props.has('border-color') ||
      e.props.has('border')
    if (!hasVisual) continue
    for (const sel of e.rule.selectors) {
      const m = /^(.+?):focus-within\b/.exec(sel.trim())
      if (m && m[1]) {
        if (!focusWithinContainers.has(e.file)) focusWithinContainers.set(e.file, new Set())
        focusWithinContainers.get(e.file)!.add(m[1].trim())
      }
    }
  }

  // Collect inset focus rules per file for descendant-aware scroll-focus-clip
  const insetFocusEntries = entries.filter(
    (r) =>
      r.rule.selectors.some((s) => /:focus(?:-visible)?\b/.test(s)) &&
      (parseFloat(r.props.get('outline-offset') ?? '') < 0 ||
        /\binset\b/.test(r.props.get('box-shadow') ?? '')),
  )

  const contrast: {
    file: string
    line: number
    selector: string
    theme: string
    foreground: string
    background: string
    ratio: number
    lc: number
    aaMinimum: number
  }[] = []
  const seenPairs = new Set<string>()
  const handledOverrideEntries = new Set<string>()
  const bySelector = new Map<string, Entry[]>()
  for (const e of entries)
    for (const selector of e.rule.selectors) {
      const key = e.file + '|' + selector
      if (!bySelector.has(key)) bySelector.set(key, [])
      bySelector.get(key)!.push(e)
    }

  for (const e of entries) {
    const { file, rule, props: p } = e
    const report = (code: string, prop: string, symptom: string, cause: string, tradeoffs: string[]) => {
      const d = [...rule.nodes].reverse().find((n) => n.type === 'decl' && n.prop === prop) as
        | Declaration
        | undefined
      findings.push({
        file,
        line: (d ?? rule).source!.start!.line,
        subject: rule.selector,
        code,
        symptom,
        cause,
        tradeoffs,
      })
    }

    // 1. Horizontal scroll focus-clip (descendant-aware when JSX elements are available)
    if (/^(auto|scroll)$/.test(p.get('overflow-x') ?? '')) {
      const protectedFocus = rule.selectors.every((selector) => {
        const related = bySelector.get(file + '|' + selector)!
        const effective = new Map(
          related
            .filter(
              (r) =>
                r === e || (!r.scope.length && r.rule.source!.start!.offset < rule.source!.start!.offset),
            )
            .flatMap((r) => [...r.props]),
        )
        if (verticalSpace(effective)) return true
        // Direct descendant CSS rule `.scroller ... :focus-visible`
        const hasDirectInset = insetFocusEntries.some(
          (r) =>
            r.file === file &&
            (!r.scope.length || r.scope.join() === e.scope.join()) &&
            r.rule.selectors.some((s) => s.startsWith(selector + ' ') && /:focus(?:-visible)?\b/.test(s)),
        )
        if (hasDirectInset) return true

        // JSX-aware descendant check (e.g. `.table-wrap` wraps `.table`, and `.table tbody tr:focus-visible` uses inset)
        if (elements && elements.length > 0) {
          const matchingScrollers = elements.filter((el) =>
            selectorMatchesAncestry(selector, file, el.ancestry),
          )
          if (matchingScrollers.length > 0) {
            if (matchingScrollers.every((el) => !el.hasInteractiveDescendant)) return true
            const coveredByDescendantInset = matchingScrollers.every((scroller) => {
              return insetFocusEntries.some((r) => {
                if (r.file !== file) return false
                if (r.scope.length && r.scope.join() !== e.scope.join()) return false
                return r.rule.selectors.some((fs) => {
                  const baseFocusSel = fs.replace(/:focus(?:-visible)?\b/g, '').trim()
                  const focusClasses = extractSimpleClasses(baseFocusSel).map((c) =>
                    file.endsWith('.module.css') ? file + '|' + c : c,
                  )
                  const focusTags = baseFocusSel
                    .split(/[\s>+~]+/)
                    .map((t) => /^[a-z][\w-]*/i.exec(t)?.[0])
                    .filter((t): t is string => !!t)
                  const classMatch =
                    focusClasses.length > 0 &&
                    focusClasses.every((c) => scroller.descendantClasses.includes(c))
                  const tagMatch =
                    focusTags.length > 0 && focusTags.every((t) => scroller.descendantTags.includes(t))
                  return (focusClasses.length > 0 ? classMatch : true) && (focusTags.length > 0 ? tagMatch : classMatch)
                })
              })
            })
            if (coveredByDescendantInset) return true
          }
        }
        return false
      })
      if (!protectedFocus)
        report(
          'scroll-focus-clip',
          'overflow-x',
          'A focus ring can be clipped at the scroll edge.',
          'The horizontal scroll rule has no detected vertical padding or inset focus treatment.',
          [
            'Allow space above and below controls.',
            'An inset focus indicator preserves the current spacing.',
          ],
        )
    }

    // 2. Identifier splitting (`overflow-wrap: anywhere` / `word-break: break-all`)
    const wrap =
      p.get('overflow-wrap') === 'anywhere'
        ? 'overflow-wrap'
        : p.get('word-break') === 'break-all'
          ? 'word-break'
          : undefined
    if (
      wrap &&
      rule.selectors.some((s) =>
        /(?:^|[.\s_-])(?:id|code|identifier|sku|name|email|slug|token)(?:$|[\s.:_>-])/i.test(s),
      )
    ) {
      report(
        'identifier-wrap',
        wrap,
        'A short identifier can split inside a word.',
        `${wrap}: ${p.get(wrap)} applies to an identifier selector.`,
        [
          'Reserve more column width.',
          'Allow horizontal scrolling if the full identifier must stay on one line.',
        ],
      )
    } else if (wrap) {
      const decl = rule.nodes.find((n) => n.type === 'decl' && n.prop === wrap)!
      wrapRules.push({
        file,
        line: decl.source!.start!.line,
        selectors: rule.selectors,
        property: wrap,
        value: p.get(wrap)!,
      })
    }

    // 3. Viewport height & layout transitions
    for (const [prop, value] of p) {
      if (/\b100vh\b/.test(value) && !/\b100dvh\b/.test(value)) {
        report(
          'viewport-height',
          prop,
          'Mobile browser controls can cover content.',
          'The rule sizes content with 100vh.',
          [
            'Use a dynamic viewport height for a moving edge.',
            'Use a small viewport height for a stable edge.',
          ],
        )
      }
      if (
        /^transition(?:-property)?$/.test(prop) &&
        /(?:^|,\s*)(all|width|height|top|left|right|bottom|margin[\w-]*|padding[\w-]*|grid-template[\w-]*|max-height|gap)\b/.test(
          value,
        )
      ) {
        report(
          'layout-transition',
          prop,
          'Motion can trigger layout on each frame.',
          `The rule declares ${prop}: ${value}.`,
          [
            'Limit the properties that change.',
            'Keep layout motion where adjacent content must move with the control.',
          ],
        )
      }
    }

    // 4. CSS missing-focus-indicator (`outline: none` / `outline: 0` on `:focus-visible` or `:focus` without replacement)
    const outlineVal = p.get('outline')?.trim()
    if (outlineVal && /^(?:none|0)(?:\s*!important)?$/i.test(outlineVal)) {
      const isFocusRule = rule.selectors.some((s) => /:focus(?:-visible)?\b/.test(s))
      const hasReplacementInRule =
        p.has('box-shadow') ||
        p.has('border-color') ||
        p.has('border') ||
        p.has('background') ||
        p.has('background-color')
      if (isFocusRule && !hasReplacementInRule) {
        const isFocusVisible = rule.selectors.some((s) => /:focus-visible\b/.test(s))
        const withinSet = focusWithinContainers.get(file)
        const isInteractiveTarget = rule.selectors.some((s) => {
          const base = s.replace(/:focus(?:-visible)?\b.*$/g, '').trim()
          const last = base.split(/[\s>+~]+/).pop() ?? base
          if (/^(?:main|section|article|aside|header|footer|div|nav)$/i.test(last)) return false
          if (/^(?:button|a|input|select|textarea)(?:$|[.:[])/i.test(last)) return true
          if (elements && elements.length > 0) {
            const matched = elements.filter((el) => selectorMatchesAncestry(base, file, el.ancestry))
            if (matched.length > 0) return matched.some((el) => el.clickable)
          }
          return true
        })
        const coveredByPseudoOrChild = rule.selectors.every((s) => {
          const trimmed = s.trim()
          return entries.some(
            (other) =>
              other.file === file &&
              other.rule.selectors.some(
                (os) => os.trim().startsWith(trimmed + '::') || os.trim().startsWith(trimmed + ' '),
              ),
          )
        })
        const coveredByFocusWithin =
          !!withinSet &&
          rule.selectors.every((s) => {
            const base = s.replace(/:focus(?:-visible)?\b.*$/g, '').trim()
            return [...withinSet].some((parent) => base.startsWith(parent + ' ') || base.startsWith(parent + '>'))
          })
        const coveredByFocusVisible =
          !isFocusVisible &&
          (projectHasGlobalFocusVisible ||
            rule.selectors.every((s) => {
              const base = s.replace(/:focus\b/g, '').trim()
              return entries.some(
                (other) =>
                  other.file === file &&
                  other.rule.selectors.some((os) => os.trim().startsWith(base + ':focus-visible')) &&
                  ((other.props.has('outline') && !/^(?:none|0)$/i.test(other.props.get('outline')!.trim())) ||
                    other.props.has('box-shadow') ||
                    other.props.has('border-color') ||
                    other.rule.selectors.some((os) => os.includes('::'))),
              )
            }))
        if (isInteractiveTarget && !coveredByPseudoOrChild && !coveredByFocusWithin && !coveredByFocusVisible) {
          report(
            'missing-focus-indicator',
            'outline',
            'Keyboard focus is invisible on this control.',
            `The rule removes the focus outline (outline: ${outlineVal}) without a replacement ring, shadow, or border.`,
            [
              'Use :focus-visible with a visible outline or box-shadow ring.',
              'Avoid stripping outline on :focus-visible.',
            ],
          )
        }
      }
    }

    // 5. Small pointer target (skip pseudo-elements like `::before` / `::after`!)
    const small = ['width', 'height', 'inline-size', 'block-size'].find(
      (k) => /^(?:\d*\.)?\d+px$/.test(p.get(k) ?? '') && parseFloat(p.get(k)!) < 24,
    )
    const nonPseudoSelectors = rule.selectors.filter((s) => !/::(?:before|after|marker|backdrop|placeholder)\b/i.test(s))
    if (
      small &&
      !hiddenBox(p) &&
      nonPseudoSelectors.length > 0 &&
      nonPseudoSelectors.some(
        (s) =>
          /(?:^|[\s>.+_-])(?:button|btn|input|a|link|switch)(?:$|[:.[])/i.test(s) && !/[\s>]svg\b/.test(s),
      )
    ) {
      // Exempt checkbox/radio inputs whose clickable target is an enclosing `<label>` in JSX
      const allWrappedInLabel =
        !!elements &&
        elements.length > 0 &&
        nonPseudoSelectors.every((s) => /\binput\b/i.test(s)) &&
        (() => {
          const matchedInputs = elements.filter(
            (el) =>
              el.tag === 'input' &&
              nonPseudoSelectors.some((s) =>
                selectorMatchesAncestry(s.replace(/\[[^\]]*\]/g, ''), file, el.ancestry),
              ),
          )
          return (
            matchedInputs.length > 0 &&
            matchedInputs.every((el) => el.ancestry.slice(0, -1).some((anc) => anc.tag === 'label'))
          )
        })()
      if (!allWrappedInLabel) {
        report(
          'small-target',
          small,
          'A control can have a small pointer target.',
          `The rule sets ${small} to ${p.get(small)}.`,
          ['Increase the hit area.', 'Check spacing and the computed target size in the browser.'],
        )
      }
    } else if (small && !hiddenBox(p)) {
      for (const selector of nonPseudoSelectors) {
        const name = /^\.([\w-]+)$/.exec(selector)?.[1]
        if (name)
          sizedClasses.push({
            file,
            line: rule.source!.start!.line,
            selector,
            prop: small,
            value: p.get(small)!,
            classKey: file.endsWith('.module.css') ? file + '|' + name : name,
          })
      }
    }

    // 6. Same-rule token contrast (with theme-scoped override merging & icon-only 3:1 floor!)
    const fg = p.get('color'),
      bg = p.get('background-color') ?? p.get('background')
    if (!fg || !bg) continue
    if (
      rule.selectors.every((s) =>
        /:disabled\b|\[aria-disabled\s*=\s*['"]?true['"]?\]|::selection\b/i.test(s),
      )
    ) {
      continue
    }
    const explicit = cssTheme(e)
    const iconOnly = isIconOnlySelector(file, rule.selectors)

    for (const name of explicit ? [explicit] : themeTokens.keys()) {
      // Check if a theme-scoped override modifies color or background for this base selector
      let effectiveFg = fg
      let effectiveBg = bg
      let effectiveProps = p
      let reportRule = e

      if (!explicit && name !== 'base') {
        const overrides = rule.selectors
          .map((sel) => themeOverrides.get(`${name}|${file}|${sel.trim()}`))
          .filter((o): o is NonNullable<typeof o> => !!o)
        if (overrides.length > 0) {
          const ov = overrides[0]!
          effectiveFg = ov.color ?? fg
          effectiveBg = ov.bg ?? bg
          effectiveProps = new Map([...p, ...ov.props])
          reportRule = ov.entry
          for (const sel of rule.selectors) {
            if (themeOverrides.has(`${name}|${file}|${sel.trim()}`)) {
              handledOverrideEntries.add(`${name}|${file}|${sel.trim()}`)
            }
          }
        }
      }

      const tokens = new Map([
        ...themeTokens.get('base')!,
        ...(themeTokens.get(name) ?? []),
        ...[...effectiveProps].filter(([k]) => k.startsWith('--')),
      ])
      const b = resolveColor(effectiveBg, tokens)
      const aRgba = resolveColorRgba(effectiveFg, tokens)
      if (!aRgba || !b) continue
      const a = compositeOver(aRgba, b)
      const size = /^(\d+(?:\.\d+)?)px$/.exec(effectiveProps.get('font-size') ?? '')
      const bold = /^(bold|[7-9]00)$/.test(effectiveProps.get('font-weight') ?? '')
      const aaMinimum = iconOnly ? 3 : size && size[1] && +size[1] >= (bold ? 56 / 3 : 24) ? 3 : 4.5
      const key = JSON.stringify([effectiveFg, effectiveBg, a, b, aaMinimum])
      if (seenPairs.has(key)) continue
      seenPairs.add(key)
      const y = [luminance(a), luminance(b)].sort((x, y) => x - y)
      const ratio = (y[1]! + 0.05) / (y[0]! + 0.05)
      const lc = APCAcontrast(sRGBtoY(a as [number, number, number]), sRGBtoY(b as [number, number, number]))
      contrast.push({
        file,
        line: reportRule.rule.source!.start!.line,
        selector: reportRule.rule.selector,
        theme: name,
        foreground: effectiveFg,
        background: effectiveBg,
        ratio,
        lc,
        aaMinimum,
      })
      const fails = iconOnly ? ratio < 3 : ratio < aaMinimum || Math.abs(lc) < 40
      if (fails) {
        const d = [...reportRule.rule.nodes]
          .reverse()
          .find((n) => n.type === 'decl' && (n.prop === 'color' || n.prop === 'background' || n.prop === 'background-color')) as
          | Declaration
          | undefined
        findings.push({
          file,
          line: (d ?? reportRule.rule).source!.start!.line,
          subject: rule.selector,
          code: 'token-contrast',
          symptom: iconOnly ? 'An icon can be difficult to distinguish.' : 'Text can be difficult to read.',
          cause: `${name}: ${effectiveFg} on ${effectiveBg} gives ${ratio.toFixed(2)}:1 (AA threshold ${aaMinimum}) and APCA Lc ${lc.toFixed(1)}.`,
          tradeoffs: a.every((c) => c === 255)
            ? [
                'Darken the background to keep white text.',
                'A darker text color permits a lighter surface.',
              ]
            : [
                'Increase the difference between text and surface luminance.',
                'Review font size and weight for the intended use.',
              ],
        })
      }
    }
  }

  // 7. JSX-Ancestry Inherited-Background CSS Contrast (for rules setting `color` without `background`)
  if (elements && elements.length > 0) {
    // Resolve stylesheet canvas background per theme (body / :root / .app)
    const canvasBgByTheme = new Map<string, { rgb: number[]; raw: string }>()
    for (const tName of themeTokens.keys()) {
      const tokens = new Map([...themeTokens.get('base')!, ...(themeTokens.get(tName) ?? [])])
      for (const e of entries) {
        if (e.scope.length > 0) continue
        const et = cssTheme(e)
        if (et && et !== tName) continue
        if (!e.rule.selectors.some((s) => /^(?:body|:root|html|\.app|\.app\.dark|\.dark)$/i.test(s.trim()))) continue
        const bgRaw = e.props.get('background-color') ?? e.props.get('background')
        if (!bgRaw) continue
        const rgb = resolveColor(bgRaw, tokens)
        if (rgb) canvasBgByTheme.set(tName, { rgb, raw: bgRaw })
      }
      if (!canvasBgByTheme.has(tName)) {
        for (const fallbackVar of ['--bg', '--background', '--background-color', '--surface']) {
          const val = tokens.get(fallbackVar)
          if (val) {
            const rgb = resolveColor(val, tokens)
            if (rgb) {
              canvasBgByTheme.set(tName, { rgb, raw: `var(${fallbackVar})` })
              break
            }
          }
        }
      }
    }

    // Collect CSS rules that set an explicit background (for ancestor lookup)
    const bgRules = entries.filter(
      (e) =>
        e.scope.length === 0 &&
        (e.props.has('background-color') || e.props.has('background')) &&
        !e.rule.selectors.every((s) => /:hover|:active|:focus|::/i.test(s)),
    )

    const selectorSpecificityScore = (sel: string): number => {
      const clean = sel.trim()
      const ids = (clean.match(/#[A-Za-z0-9_-]+/g) ?? []).length
      const classes = (clean.match(/\.[A-Za-z0-9_-]+|\[[^\]]+\]/g) ?? []).length
      const tags = (clean.match(/(?:^|[\s>+~])([a-zA-Z][a-zA-Z0-9-]*)/g) ?? []).length
      return ids * 10000 + classes * 100 + tags
    }

    // Collect all static `color` rules so we don't attribute a lower-specificity rule's color
    // to an element whose color is overridden by a more specific descendant rule (e.g. `.snippet .muted`).
    const colorRules: {
      order: number
      file: string
      theme: string | undefined
      baseSel: string
      specificity: number
    }[] = []
    entries.forEach((entry, order) => {
      if (entry.scope.some((s) => s.startsWith('media ') && !s.includes('prefers-color-scheme'))) return
      if (!entry.props.has('color')) return
      const et = cssTheme(entry)
      for (const s of entry.rule.selectors) {
        const base = et ? stripThemePrefix(s).base : s.trim()
        if (/:(?:disabled|hover|active|focus)|::/.test(base)) continue
        colorRules.push({
          order,
          file: entry.file,
          theme: et,
          baseSel: base,
          specificity: selectorSpecificityScore(base),
        })
      }
    })

    const isColorOverriddenOnElement = (
      el: ElementFact,
      tName: string,
      currentOrder: number,
      currentTheme: string | undefined,
      currentSpec: number,
    ): boolean => {
      for (const cr of colorRules) {
        if (cr.order === currentOrder) continue
        if (cr.theme && cr.theme !== tName) continue
        const winsCascade =
          (cr.theme === tName && !currentTheme) ||
          cr.specificity > currentSpec ||
          (cr.specificity === currentSpec && cr.order > currentOrder)
        if (!winsCascade) continue
        if (selectorMatchesAncestry(cr.baseSel, cr.file, el.ancestry)) return true
      }
      return false
    }

    const resolveElementBg = (
      el: ElementFact,
      tName: string,
      tokens: Map<string, string>,
    ): { rgb: number[]; raw: string; fromCanvas: boolean } | 'unresolvable' | null => {
      // Walk from self up through JSX ancestors
      for (let i = el.ancestry.length - 1; i >= 0; i--) {
        const frame = el.ancestry[i]!
        if (frame.hasUnresolvableBg) return 'unresolvable'
        const slice = el.ancestry.slice(0, i + 1)
        let matchedBg: { rgb: number[]; raw: string } | 'unresolvable' | null = null
        // Check base bg rules, then theme-scoped overrides
        for (const br of bgRules) {
          const bt = cssTheme(br)
          if (bt && bt !== tName) continue
          const matched = br.rule.selectors.some((sel) => {
            const baseSel = bt ? stripThemePrefix(sel).base : sel
            if (/:(?:hover|active|focus|disabled)|::/.test(baseSel)) return false
            return selectorMatchesAncestry(baseSel, br.file, slice)
          })
          if (!matched) continue
          const raw = br.props.get('background-color') ?? br.props.get('background')
          if (!raw) continue
          if (isUnresolvableBgValue(raw)) {
            matchedBg = 'unresolvable'
            continue
          }
          const rgb = resolveColor(raw, tokens)
          if (rgb) matchedBg = { rgb, raw }
        }
        if (matchedBg === 'unresolvable') return 'unresolvable'
        if (matchedBg) return { ...matchedBg, fromCanvas: false }
      }
      const canvas = canvasBgByTheme.get(tName)
      return canvas ? { ...canvas, fromCanvas: true } : null
    }

    const seenInherited = new Set<string>()
    for (let entryOrder = 0; entryOrder < entries.length; entryOrder++) {
      const e = entries[entryOrder]!
      if (e.scope.some((s) => s.startsWith('media ') && !s.includes('prefers-color-scheme'))) continue
      const fg = e.props.get('color')
      const bg = e.props.get('background-color') ?? e.props.get('background')
      if (!fg || bg) continue
      if (
        e.rule.selectors.every((s) =>
          /:disabled\b|\[aria-disabled\s*=\s*['"]?true['"]?\]|::selection\b|::placeholder\b|:hover\b|:active\b/i.test(
            s,
          ),
        )
      ) {
        continue
      }
      const explicit = cssTheme(e)
      const iconOnly = isIconOnlySelector(e.file, e.rule.selectors)

      for (const sel of e.rule.selectors) {
        const stripped = explicit ? stripThemePrefix(sel) : { base: sel.trim() }
        const baseSel = stripped.base
        if (/:(?:disabled|hover|active|focus)|::/.test(baseSel)) continue
        // Skip overly generic root/body selectors
        if (/^(?:html|body|:root|\*|\.app|\.dark)$/i.test(baseSel)) continue
        // Skip if already handled via merged theme override in Step 6
        if (explicit && handledOverrideEntries.has(`${explicit}|${e.file}|${baseSel}`)) continue

        const matchedEls = elements.filter(
          (el) =>
            !el.hidden &&
            (el.hasOwnText || el.iconOnly || ['input', 'select', 'textarea', 'button', 'a'].includes(el.tag)) &&
            selectorMatchesAncestry(baseSel, e.file, el.ancestry),
        )
        if (matchedEls.length === 0) continue

        const themesToCheck = explicit ? [explicit] : [...themeTokens.keys()]
        for (const tName of themesToCheck) {
          // If base rule has a theme-scoped override for `color`, use the overridden color!
          let effectiveFg = fg
          let effectiveProps = e.props
          if (!explicit && tName !== 'base') {
            const ov = themeOverrides.get(`${tName}|${e.file}|${baseSel}`)
            if (ov?.color) {
              effectiveFg = ov.color
              effectiveProps = new Map([...e.props, ...ov.props])
            }
          }
          const tokens = new Map([
            ...themeTokens.get('base')!,
            ...(themeTokens.get(tName) ?? []),
            ...[...effectiveProps].filter(([k]) => k.startsWith('--')),
          ])
          const fgRgb = resolveColor(effectiveFg, tokens)
          if (!fgRgb) continue

          // Evaluate against matched elements where this rule actually wins the CSS `color` cascade
          const currentSpec = selectorSpecificityScore(baseSel)
          let chosenBg: { rgb: number[]; raw: string; fromCanvas: boolean } | null = null
          let hadUnresolvable = false
          for (const el of matchedEls) {
            if (isColorOverriddenOnElement(el, tName, entryOrder, explicit, currentSpec)) continue
            const bgRes = resolveElementBg(el, tName, tokens)
            if (bgRes === 'unresolvable') {
              hadUnresolvable = true
              break
            }
            if (bgRes && !chosenBg) chosenBg = bgRes
          }
          if (hadUnresolvable || !chosenBg) continue

          const size = /^(\d+(?:\.\d+)?)px$/.exec(effectiveProps.get('font-size') ?? '')
          const bold = /^(bold|[7-9]00)$/.test(effectiveProps.get('font-weight') ?? '')
          const aaMinimum = iconOnly ? 3 : size && size[1] && +size[1] >= (bold ? 56 / 3 : 24) ? 3 : 4.5
          // Dedupe identical (fg, bg) token/color pairs so a single broken design token isn't spammed across 60 selectors
          const dedupeKey = JSON.stringify([effectiveFg, chosenBg.raw, fgRgb, chosenBg.rgb, aaMinimum])
          if (seenInherited.has(dedupeKey) || seenPairs.has(dedupeKey)) continue
          seenInherited.add(dedupeKey)

          const y = [luminance(fgRgb), luminance(chosenBg.rgb)].sort((x, y) => x - y)
          const ratio = (y[1]! + 0.05) / (y[0]! + 0.05)
          // Avoid cross-component canvas-fallback false positives (e.g. a white-text child component
          // rendered inside a colored banner in a parent file -> #fff on #f5f5f5 = 1.07:1)
          if (chosenBg.fromCanvas && ratio < 1.3) continue
          const lc = APCAcontrast(
            sRGBtoY(fgRgb as [number, number, number]),
            sRGBtoY(chosenBg.rgb as [number, number, number]),
          )
          // Be strict & high-precision on inherited backgrounds: require clear WCAG + APCA failure so minor borderline hues don't spam
          const fails = iconOnly ? ratio < 3.0 : ratio < aaMinimum && Math.abs(lc) < 60
          if (fails) {
            const d = [...e.rule.nodes].reverse().find((n) => n.type === 'decl' && n.prop === 'color') as
              | Declaration
              | undefined
            findings.push({
              file: e.file,
              line: (d ?? e.rule).source!.start!.line,
              subject: sel,
              code: 'token-contrast',
              symptom: iconOnly ? 'An icon can be difficult to distinguish.' : 'Text can be difficult to read.',
              cause: `${tName} (inherited bg): ${effectiveFg} on ${chosenBg.raw} gives ${ratio.toFixed(2)}:1 (AA threshold ${aaMinimum}) and APCA Lc ${lc.toFixed(1)}.`,
              tradeoffs: [
                'Increase the luminance gap between the foreground text color and its container surface.',
              ],
            })
          }
        }
      }
    }
  }

  return {
    wrapRules,
    sizedClasses,
    breakpoints: [...frequencies]
      .map(([width, frequency]) => ({ width, frequency }))
      .sort((a, b) => b.frequency - a.frequency || a.width - b.width),
    viewports: [...viewports].sort((a, b) => a - b),
    classes,
    tokenDefinitions,
    contrast,
    findings,
  }
}
