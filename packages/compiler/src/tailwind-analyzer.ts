import ts from 'typescript'
import colors from 'color-string'
import { APCAcontrast, sRGBtoY } from 'apca-w3'
import { line, type Finding, type Source } from './project.ts'

type RGB = [number, number, number]
interface RGBA {
  r: number
  g: number
  b: number
  a: number
}

const TW_PALETTE: Record<string, string> = {
  white: '#ffffff',
  black: '#000000',
  // Neutrals
  'slate-50': '#f8fafc', 'slate-100': '#f1f5f9', 'slate-200': '#e2e8f0', 'slate-300': '#cbd5e1', 'slate-400': '#94a3b8', 'slate-500': '#64748b', 'slate-600': '#475569', 'slate-700': '#334155', 'slate-800': '#1e293b', 'slate-900': '#0f172a', 'slate-950': '#020617',
  'gray-50': '#f9fafb', 'gray-100': '#f3f4f6', 'gray-200': '#e5e7eb', 'gray-300': '#d1d5db', 'gray-400': '#9ca3af', 'gray-500': '#6b7280', 'gray-600': '#4b5563', 'gray-700': '#374151', 'gray-800': '#1f2937', 'gray-900': '#111827', 'gray-950': '#030712',
  'zinc-50': '#fafafa', 'zinc-100': '#f4f4f5', 'zinc-200': '#e4e4e7', 'zinc-300': '#d4d4d8', 'zinc-400': '#a1a1aa', 'zinc-500': '#71717a', 'zinc-600': '#52525b', 'zinc-700': '#3f3f46', 'zinc-800': '#27272a', 'zinc-900': '#18181b', 'zinc-950': '#09090b',
  'neutral-50': '#fafafa', 'neutral-100': '#f5f5f5', 'neutral-200': '#e5e5e5', 'neutral-300': '#d4d4d4', 'neutral-400': '#a3a3a3', 'neutral-500': '#737373', 'neutral-600': '#525252', 'neutral-700': '#404040', 'neutral-800': '#262626', 'neutral-900': '#171717', 'neutral-950': '#0a0a0a',
  'stone-50': '#fafaf9', 'stone-100': '#f5f5f4', 'stone-200': '#e7e5e4', 'stone-300': '#d6d3d1', 'stone-400': '#a8a29e', 'stone-500': '#78716c', 'stone-600': '#57534e', 'stone-700': '#44403c', 'stone-800': '#292524', 'stone-900': '#1c1917', 'stone-950': '#0c0a09',
  // Accents
  'red-50': '#fef2f2', 'red-100': '#fee2e2', 'red-200': '#fecaca', 'red-300': '#fca5a5', 'red-400': '#f87171', 'red-500': '#ef4444', 'red-600': '#dc2626', 'red-700': '#b91c1c', 'red-800': '#991b1b', 'red-900': '#7f1d1d', 'red-950': '#450a0a',
  'orange-50': '#fff7ed', 'orange-100': '#ffedd5', 'orange-200': '#fed7aa', 'orange-300': '#fdba74', 'orange-400': '#fb923c', 'orange-500': '#f97316', 'orange-600': '#ea580c', 'orange-700': '#c2410c', 'orange-800': '#9a3412', 'orange-900': '#7c2d12', 'orange-950': '#431407',
  'amber-50': '#fffbeb', 'amber-100': '#fef3c7', 'amber-200': '#fde68a', 'amber-300': '#fcd34d', 'amber-400': '#fbbf24', 'amber-500': '#f59e0b', 'amber-600': '#d97706', 'amber-700': '#b45309', 'amber-800': '#92400e', 'amber-900': '#78350f', 'amber-950': '#451a03',
  'yellow-50': '#fefce8', 'yellow-100': '#fef9c3', 'yellow-200': '#fef08a', 'yellow-300': '#fde047', 'yellow-400': '#facc15', 'yellow-500': '#eab308', 'yellow-600': '#ca8a04', 'yellow-700': '#a16207', 'yellow-800': '#854d0e', 'yellow-900': '#713f12', 'yellow-950': '#422006',
  'lime-50': '#f7fee7', 'lime-100': '#ecfccb', 'lime-200': '#d9f99d', 'lime-300': '#bef264', 'lime-400': '#a3e635', 'lime-500': '#84cc16', 'lime-600': '#65a30d', 'lime-700': '#4d7c0f', 'lime-800': '#3f6212', 'lime-900': '#365314', 'lime-950': '#1a2e05',
  'green-50': '#f0fdf4', 'green-100': '#dcfce7', 'green-200': '#bbf7d0', 'green-300': '#86efac', 'green-400': '#4ade80', 'green-500': '#22c55e', 'green-600': '#16a34a', 'green-700': '#15803d', 'green-800': '#166534', 'green-900': '#14532d', 'green-950': '#052e16',
  'emerald-50': '#ecfdf5', 'emerald-100': '#d1fae5', 'emerald-200': '#a7f3d0', 'emerald-300': '#6ee7b7', 'emerald-400': '#34d399', 'emerald-500': '#10b981', 'emerald-600': '#059669', 'emerald-700': '#047857', 'emerald-800': '#065f46', 'emerald-900': '#064e3b', 'emerald-950': '#022c22',
  'teal-50': '#f0fdfa', 'teal-100': '#ccfbf1', 'teal-200': '#99f6e4', 'teal-300': '#5eead4', 'teal-400': '#2dd4bf', 'teal-500': '#14b8a6', 'teal-600': '#0d9488', 'teal-700': '#0f766e', 'teal-800': '#115e59', 'teal-900': '#134e4a', 'teal-950': '#042f2e',
  'cyan-50': '#ecfeff', 'cyan-100': '#cffafe', 'cyan-200': '#a5f3fc', 'cyan-300': '#67e8f9', 'cyan-400': '#22d3ee', 'cyan-500': '#06b6d4', 'cyan-600': '#0891b2', 'cyan-700': '#0e7490', 'cyan-800': '#155e75', 'cyan-900': '#164e63', 'cyan-950': '#083344',
  'sky-50': '#f0f9ff', 'sky-100': '#e0f2fe', 'sky-200': '#bae6fd', 'sky-300': '#7dd3fc', 'sky-400': '#38bdf8', 'sky-500': '#0ea5e9', 'sky-600': '#0284c7', 'sky-700': '#0369a1', 'sky-800': '#075985', 'sky-900': '#0c4a6e', 'sky-950': '#082f49',
  'blue-50': '#eff6ff', 'blue-100': '#dbeafe', 'blue-200': '#bfdbfe', 'blue-300': '#93c5fd', 'blue-400': '#60a5fa', 'blue-500': '#3b82f6', 'blue-600': '#2563eb', 'blue-700': '#1d4ed8', 'blue-800': '#1e40af', 'blue-900': '#1e3a8a', 'blue-950': '#172554',
  'indigo-50': '#eef2ff', 'indigo-100': '#e0e7ff', 'indigo-200': '#c7d2fe', 'indigo-300': '#a5b4fc', 'indigo-400': '#818cf8', 'indigo-500': '#6366f1', 'indigo-600': '#4f46e5', 'indigo-700': '#4338ca', 'indigo-800': '#3730a3', 'indigo-900': '#312e81', 'indigo-950': '#1e1b4b',
  'violet-50': '#f5f3ff', 'violet-100': '#ede9fe', 'violet-200': '#ddd6fe', 'violet-300': '#c4b5fd', 'violet-400': '#a78bfa', 'violet-500': '#8b5cf6', 'violet-600': '#7c3aed', 'violet-700': '#6d28d9', 'violet-800': '#5b21b6', 'violet-900': '#4c1d95', 'violet-950': '#2e1065',
  'purple-50': '#faf5ff', 'purple-100': '#f3e8ff', 'purple-200': '#e9d5ff', 'purple-300': '#d8b4fe', 'purple-400': '#c084fc', 'purple-500': '#a855f7', 'purple-600': '#9333ea', 'purple-700': '#7e22ce', 'purple-800': '#6b21a8', 'purple-900': '#581c87', 'purple-950': '#3b0764',
  'fuchsia-50': '#fdf4ff', 'fuchsia-100': '#fae8ff', 'fuchsia-200': '#f5d0fe', 'fuchsia-300': '#f0abfc', 'fuchsia-400': '#e879f9', 'fuchsia-500': '#d946ef', 'fuchsia-600': '#c026d3', 'fuchsia-700': '#a21caf', 'fuchsia-800': '#86198f', 'fuchsia-900': '#701a75', 'fuchsia-950': '#4a044e',
  'pink-50': '#fdf2f8', 'pink-100': '#fce7f3', 'pink-200': '#fbcfe8', 'pink-300': '#f9a8d4', 'pink-400': '#f472b6', 'pink-500': '#ec4899', 'pink-600': '#db2777', 'pink-700': '#be185d', 'pink-800': '#9d174d', 'pink-900': '#831843', 'pink-950': '#500724',
  'rose-50': '#fff1f2', 'rose-100': '#ffe4e6', 'rose-200': '#fecdd3', 'rose-300': '#fda4af', 'rose-400': '#fb7185', 'rose-500': '#f43f5e', 'rose-600': '#e11d48', 'rose-700': '#be123c', 'rose-800': '#9f1239', 'rose-900': '#881337', 'rose-950': '#4c0519',
}

const TW_BREAKPOINTS: Record<string, number> = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  '2xl': 1536,
}

const TW_SIZE_PX: Record<string, number> = {
  '0': 0,
  px: 1,
  '0.5': 2,
  '1': 4,
  '1.5': 6,
  '2': 8,
  '2.5': 10,
  '3': 12,
  '3.5': 14,
  '4': 16,
  '4.5': 18,
  '5': 20,
  '5.5': 22,
  '6': 24,
  '7': 28,
  '8': 32,
  '9': 36,
  '10': 40,
  '11': 44,
  '12': 48,
}

function parseTwColor(token: string): RGBA | null {
  const [colorPart, alphaPart] = token.split('/')
  if (!colorPart) return null
  let raw: string | undefined
  if (colorPart.startsWith('[') && colorPart.endsWith(']')) {
    raw = colorPart.slice(1, -1)
  } else {
    raw = TW_PALETTE[colorPart]
  }
  if (!raw) return null
  const parsed = colors.get.rgb(raw)
  if (!parsed) return null
  let a = parsed[3] ?? 1
  if (alphaPart !== undefined) {
    const pct = Number(alphaPart)
    if (!Number.isNaN(pct)) a = Math.max(0, Math.min(1, pct / 100))
  }
  return { r: parsed[0]!, g: parsed[1]!, b: parsed[2]!, a }
}

function composite(fg: RGBA, bg: RGB): RGB {
  const a = fg.a
  return [
    Math.round(fg.r * a + bg[0] * (1 - a)),
    Math.round(fg.g * a + bg[1] * (1 - a)),
    Math.round(fg.b * a + bg[2] * (1 - a)),
  ]
}

function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function wcagRatio(a: RGB, b: RGB): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

function toHex(rgb: RGB): string {
  return (
    '#' +
    rgb
      .map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0'))
      .join('')
  )
}

function isTextColorToken(tok: string): boolean {
  return !/^(xs|sm|base|lg|xl|\dxl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|\[\d+(?:px|rem|em)\])$/.test(
    tok,
  )
}

function extractClassBranches(attrs: ts.JsxAttributes): string[][] {
  const expand = (expr: ts.Expression): string[][] => {
    if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr)) return expand(expr.expression)
    if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
      return [expr.text.split(/\s+/).filter(Boolean)]
    }
    if (ts.isTemplateExpression(expr)) {
      let branches: string[][] = [expr.head.text.split(/\s+/).filter(Boolean)]
      for (const span of expr.templateSpans) {
        const sub = expand(span.expression)
        const tail = span.literal.text.split(/\s+/).filter(Boolean)
        const next: string[][] = []
        for (const b of branches) {
          for (const s of sub) {
            next.push([...b, ...s, ...tail])
            if (next.length >= 8) break
          }
          if (next.length >= 8) break
        }
        branches = next
      }
      return branches
    }
    if (ts.isConditionalExpression(expr)) {
      return [...expand(expr.whenTrue), ...expand(expr.whenFalse)].slice(0, 8)
    }
    if (ts.isBinaryExpression(expr) && expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      return [[], ...expand(expr.right)].slice(0, 8)
    }
    if (ts.isCallExpression(expr)) {
      let branches: string[][] = [[]]
      for (const arg of expr.arguments) {
        if (!ts.isExpression(arg)) continue
        const sub = expand(arg)
        const next: string[][] = []
        for (const b of branches) {
          for (const s of sub) {
            next.push([...b, ...s])
            if (next.length >= 8) break
          }
          if (next.length >= 8) break
        }
        branches = next
      }
      return branches
    }
    return [[]]
  }

  for (const prop of attrs.properties) {
    if (!ts.isJsxAttribute(prop) || !ts.isIdentifier(prop.name)) continue
    if (prop.name.text !== 'className' && prop.name.text !== 'class') continue
    if (!prop.initializer) continue
    if (ts.isStringLiteral(prop.initializer)) {
      return [prop.initializer.text.split(/\s+/).filter(Boolean)]
    }
    if (ts.isJsxExpression(prop.initializer) && prop.initializer.expression) {
      return expand(prop.initializer.expression)
    }
  }
  return [[]]
}

function getStringAttr(attrs: ts.JsxAttributes, name: string): string | undefined {
  for (const prop of attrs.properties) {
    if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name) && prop.name.text === name) {
      if (prop.initializer && ts.isStringLiteral(prop.initializer)) return prop.initializer.text
    }
  }
  return undefined
}

function hasAttr(attrs: ts.JsxAttributes, name: string): boolean {
  return attrs.properties.some(
    (p) => ts.isJsxAttribute(p) && ts.isIdentifier(p.name) && p.name.text === name,
  )
}

function parseTwLengthPx(val: string): number | undefined {
  if (val in TW_SIZE_PX) return TW_SIZE_PX[val]
  const arb = /^\[(\d+(?:\.\d+)?)px\]$/.exec(val)
  if (arb && arb[1]) return parseFloat(arb[1])
  return undefined
}

function hasTwVerticalPadding(classes: string[]): boolean {
  let hasTop = false
  let hasBottom = false
  for (const c of classes) {
    const bare = c.includes(':') ? c.split(':').pop()! : c
    if (/^p-(?!0$)(?:\d|px|\[)/.test(bare) || /^py-(?!0$)(?:\d|px|\[)/.test(bare)) return true
    if (/^pt-(?!0$)(?:\d|px|\[)/.test(bare)) hasTop = true
    if (/^pb-(?!0$)(?:\d|px|\[)/.test(bare)) hasBottom = true
  }
  return hasTop && hasBottom
}

function hasDirectTextContent(node: ts.JsxElement | ts.JsxSelfClosingElement): boolean {
  if (ts.isJsxSelfClosingElement(node)) return false
  for (const ch of node.children) {
    if (ts.isJsxText(ch)) {
      const t = ch.text.trim()
      if (t.length > 0 && /[a-zA-Z0-9]/.test(t)) return true
    } else if (ts.isJsxExpression(ch) && ch.expression) {
      const raw = ch.expression.getText().trim()
      if (!/^(?:props\.)?(?:icon|glyph)$/i.test(raw) && !/^['"`][^a-zA-Z0-9]{1,2}['"`]$/.test(raw)) {
        // Ignore pure JSX element expressions like `{cond && <Icon />}`
        if (
          ts.isBinaryExpression(ch.expression) &&
          ch.expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
          (ts.isJsxElement(ch.expression.right) || ts.isJsxSelfClosingElement(ch.expression.right))
        ) {
          continue
        }
        if (ts.isJsxElement(ch.expression) || ts.isJsxSelfClosingElement(ch.expression)) continue
        return true
      }
    }
  }
  return false
}

function isPureDecorativeSeparator(node: ts.JsxElement | ts.JsxSelfClosingElement): boolean {
  if (ts.isJsxSelfClosingElement(node)) return false
  const nonEmpty = node.children.filter((ch) => !(ts.isJsxText(ch) && !ch.text.trim()))
  if (nonEmpty.length !== 1) return false
  const only = nonEmpty[0]!
  if (ts.isJsxText(only)) {
    const t = only.text.trim()
    return t.length <= 2 && !/[a-zA-Z0-9]/.test(t)
  }
  if (ts.isJsxExpression(only) && only.expression && ts.isStringLiteralLike(only.expression)) {
    const t = only.expression.text.trim()
    return t.length <= 2 && !/[a-zA-Z0-9]/.test(t)
  }
  return false
}

function isIconOnlyJsx(node: ts.JsxElement | ts.JsxSelfClosingElement): boolean {
  if (ts.isJsxSelfClosingElement(node)) {
    const tag = node.tagName.getText()
    return tag === 'svg' || /^[A-Z]/.test(tag)
  }
  let sawGraphic = false
  let sawText = false
  for (const ch of node.children) {
    if (ts.isJsxText(ch)) {
      const t = ch.text.trim()
      if (!t) continue
      if (t.length <= 2 && !/[a-zA-Z0-9]/.test(t)) sawGraphic = true
      else sawText = true
    } else if (ts.isJsxSelfClosingElement(ch)) {
      const t = ch.tagName.getText()
      if (t === 'svg' || t === 'i' || /^[A-Z]/.test(t)) sawGraphic = true
      else sawText = true
    } else if (ts.isJsxElement(ch)) {
      const t = ch.openingElement.tagName.getText()
      if (t === 'svg') sawGraphic = true
      else if (isIconOnlyJsx(ch)) sawGraphic = true
      else sawText = true
    } else if (ts.isJsxExpression(ch) && ch.expression) {
      const txt = ch.expression.getText().trim()
      if (/^(?:props\.)?(?:icon|glyph)$/i.test(txt)) sawGraphic = true
      else sawText = true
    }
  }
  return sawGraphic && !sawText
}

function subtreeHasInteractiveAndInsetFocus(node: ts.JsxElement): {
  hasInteractive: boolean
  hasInsetFocus: boolean
} {
  let hasInteractive = false
  let hasInsetFocus = false
  const visit = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const t = n.tagName.getText()
      if (
        t === 'button' ||
        t === 'a' ||
        t === 'input' ||
        t === 'select' ||
        t === 'textarea' ||
        hasAttr(n.attributes, 'tabIndex') ||
        hasAttr(n.attributes, 'onClick')
      ) {
        hasInteractive = true
      }
      const cls = extractClassBranches(n.attributes).flat()
      if (
        cls.some(
          (c) =>
            c.includes('ring-inset') ||
            c.includes('-outline-offset-') ||
            c.includes('outline-offset-[-'),
        )
      ) {
        hasInsetFocus = true
      }
    }
    ts.forEachChild(n, visit)
  }
  for (const ch of node.children) visit(ch)
  return { hasInteractive, hasInsetFocus }
}

interface AncestorFrame {
  tag: string
  classes: string[]
  line: number
  hasFocusWithin: boolean
  lightBg: RGB | null
  darkBg: RGB | null
  unresolvableBg: boolean
}

export interface TailwindAnalysisResult {
  breakpoints: { width: number; frequency: number }[]
  viewports: number[]
  findings: Finding[]
}

export function analyzeTailwind(files: Source[]): TailwindAnalysisResult {
  const findings: Finding[] = []
  const frequencies = new Map<number, number>()
  const viewports = new Set<number>()

  const recordBreakpoint = (width: number) => {
    if (!Number.isFinite(width) || width < 240 || width > 2400) return
    const rounded = Math.round(width)
    frequencies.set(rounded, (frequencies.get(rounded) ?? 0) + 1)
    for (const candidate of [rounded - 1, rounded, rounded + 1]) {
      if (candidate >= 240 && candidate <= 2400) viewports.add(candidate)
    }
  }

  for (const source of files) {
    if (!/\.[jt]sx$/.test(source.file)) continue
    const sf = ts.createSourceFile(source.file, source.text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const stack: AncestorFrame[] = []

    const inspect = (
      jsxNode: ts.JsxElement | ts.JsxSelfClosingElement,
      opening: ts.JsxOpeningElement | ts.JsxSelfClosingElement,
    ): AncestorFrame | null => {
      if (!ts.isIdentifier(opening.tagName)) return null
      const tag = opening.tagName.text
      const attrs = opening.attributes
      const loc = line(opening)
      const branches = extractClassBranches(attrs)
      const allClasses = [...new Set(branches.flat())]

      // 1. Extract Tailwind responsive breakpoints from all class tokens
      for (const cls of allClasses) {
        const parts = cls.split(':')
        if (parts.length < 2) continue
        for (const variant of parts.slice(0, -1)) {
          if (variant in TW_BREAKPOINTS) {
            recordBreakpoint(TW_BREAKPOINTS[variant]!)
          } else if (variant.startsWith('max-') && variant.slice(4) in TW_BREAKPOINTS) {
            recordBreakpoint(TW_BREAKPOINTS[variant.slice(4)]!)
          } else {
            const arb = /^(?:min|max)-\[(\d+(?:\.\d+)?)px\]$/.exec(variant)
            if (arb && arb[1]) recordBreakpoint(parseFloat(arb[1]))
          }
        }
      }

      // Compute effective inherited backgrounds for child frames
      const parentFrame = stack[stack.length - 1]
      let frameLightBg: RGB | null = parentFrame?.lightBg ?? null
      let frameDarkBg: RGB | null = parentFrame?.darkBg ?? null
      let frameUnresolvableBg = parentFrame?.unresolvableBg ?? false
      if (
        allClasses.some((c) => /^(?:bg-gradient-|bg-linear-|bg-radial-|bg-conic-|bg-\[url|bg-\[var)/.test(c)) ||
        (branches.length > 1 && allClasses.some((c) => c.startsWith('bg-') || c.startsWith('dark:bg-')))
      ) {
        frameUnresolvableBg = true
      } else if (branches.length === 1) {
        for (const c of allClasses) {
          if (c.startsWith('bg-')) {
            const parsed = parseTwColor(c.slice(3))
            if (parsed) {
              frameLightBg = parsed.a >= 0.99 ? [parsed.r, parsed.g, parsed.b] : composite(parsed, frameLightBg ?? [255, 255, 255])
            }
          } else if (c.startsWith('dark:bg-')) {
            const parsed = parseTwColor(c.slice(8))
            if (parsed) {
              frameDarkBg = parsed.a >= 0.99 ? [parsed.r, parsed.g, parsed.b] : composite(parsed, frameDarkBg ?? [15, 23, 42])
            }
          }
        }
      }

      const hasFocusWithin =
        (parentFrame?.hasFocusWithin ?? false) ||
        allClasses.some((c) => /^focus-within:(?:ring|outline|border|shadow)/.test(c))

      const isDisabled =
        hasAttr(attrs, 'disabled') ||
        getStringAttr(attrs, 'aria-disabled') === 'true' ||
        allClasses.includes('sr-only')

      // 2. Branch-isolated Tailwind contrast checks (rest, inherited ancestor bg, hover, focus, dark leaks, placeholder)
      const inputTypeForContrast = tag === 'input' ? getStringAttr(attrs, 'type') : undefined
      const isNonTextInput =
        tag === 'input' &&
        !!inputTypeForContrast &&
        ['checkbox', 'radio', 'range', 'hidden', 'color', 'file'].includes(inputTypeForContrast)

      if (!isDisabled && !isNonTextInput && allClasses.length >= 1) {
        const iconOnly = isIconOnlyJsx(jsxNode)
        const hasText = hasDirectTextContent(jsxNode)
        const isDecorativeSep = isPureDecorativeSeparator(jsxNode)
        const isInteractiveEl = tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select' || tag === 'textarea'
        // Only check inherited-bg rest contrast on elements that actually paint text (or standalone interactive icon buttons)
        const checkInheritedRest = !isDecorativeSep && (hasText || (iconOnly && isInteractiveEl) || tag === 'input' || tag === 'select' || tag === 'textarea')
        let emittedRest = false
        let emittedDarkRest = false
        let emittedHover = false
        let emittedFocus = false
        let emittedDarkFocus = false
        let emittedDarkHover = false
        let emittedPlaceholder = false

        for (const branch of branches) {
          let restBgTok: string | null = null
          let restTextTok: string | null = null
          let hoverBgTok: string | null = null
          let hoverTextTok: string | null = null
          let focusBgTok: string | null = null
          let focusTextTok: string | null = null
          let darkBgTok: string | null = null
          let darkTextTok: string | null = null
          let darkHoverBgTok: string | null = null
          let darkHoverTextTok: string | null = null
          let darkFocusBgTok: string | null = null
          let darkFocusTextTok: string | null = null
          let phTextTok: string | null = null
          let darkPhTextTok: string | null = null

          for (const cls of branch) {
            if (cls.startsWith('bg-')) restBgTok = cls.slice(3)
            else if (cls.startsWith('text-') && isTextColorToken(cls.slice(5))) restTextTok = cls.slice(5)
            else if (cls.startsWith('hover:bg-')) hoverBgTok = cls.slice(9)
            else if (cls.startsWith('hover:text-') && isTextColorToken(cls.slice(11))) hoverTextTok = cls.slice(11)
            else if (cls.startsWith('focus:bg-')) focusBgTok = cls.slice(9)
            else if (cls.startsWith('focus:text-') && isTextColorToken(cls.slice(11))) focusTextTok = cls.slice(11)
            else if (cls.startsWith('dark:bg-')) darkBgTok = cls.slice(8)
            else if (cls.startsWith('dark:text-') && isTextColorToken(cls.slice(10))) darkTextTok = cls.slice(10)
            else if (cls.startsWith('dark:hover:bg-')) darkHoverBgTok = cls.slice(14)
            else if (cls.startsWith('dark:hover:text-') && isTextColorToken(cls.slice(16)))
              darkHoverTextTok = cls.slice(16)
            else if (cls.startsWith('dark:focus:bg-')) darkFocusBgTok = cls.slice(14)
            else if (cls.startsWith('dark:focus:text-') && isTextColorToken(cls.slice(16)))
              darkFocusTextTok = cls.slice(16)
            else if (cls.startsWith('placeholder:text-') && isTextColorToken(cls.slice(17)))
              phTextTok = cls.slice(17)
            else if (cls.startsWith('dark:placeholder:text-') && isTextColorToken(cls.slice(22)))
              darkPhTextTok = cls.slice(22)
          }

          const restBg = restBgTok ? parseTwColor(restBgTok) : null
          const restText = restTextTok ? parseTwColor(restTextTok) : null
          const hoverBg = hoverBgTok ? parseTwColor(hoverBgTok) : null
          const hoverText = hoverTextTok ? parseTwColor(hoverTextTok) : restText
          const focusBg = focusBgTok ? parseTwColor(focusBgTok) : null
          const focusText = focusTextTok ? parseTwColor(focusTextTok) : restText

          const darkBg = darkBgTok ? parseTwColor(darkBgTok) : null
          const darkText = darkTextTok ? parseTwColor(darkTextTok) : null
          const effDarkHoverBgTok = darkHoverBgTok ?? hoverBgTok
          const effDarkHoverBg = effDarkHoverBgTok ? parseTwColor(effDarkHoverBgTok) : null
          const effDarkHoverText = darkHoverTextTok
            ? parseTwColor(darkHoverTextTok)
            : hoverTextTok
              ? parseTwColor(hoverTextTok)
              : darkText
          const effDarkFocusBgTok = darkFocusBgTok ?? focusBgTok
          const effDarkFocusBg = effDarkFocusBgTok ? parseTwColor(effDarkFocusBgTok) : null
          const effDarkFocusText = darkFocusTextTok
            ? parseTwColor(darkFocusTextTok)
            : focusTextTok
              ? parseTwColor(focusTextTok)
              : darkText

          const isLarge =
            branch.some((c) => /^text-(?:2xl|3xl|4xl|5xl)$/.test(c)) ||
            (branch.includes('text-lg') && branch.some((c) => c === 'font-bold' || c === 'font-semibold'))
          const minWcag = iconOnly || isLarge ? 3.0 : 4.5
          const minApca = iconOnly ? 30 : 45
          const fails = (fg: RGBA, bg: RGBA, surface: RGB): { ratio: number; lc: number } | null => {
            if (fg.a < 0.35 || bg.a < 0.85) return null
            const bgRgb = composite(bg, surface)
            const fgRgb = composite(fg, bgRgb)
            const ratio = wcagRatio(fgRgb, bgRgb)
            const lc = APCAcontrast(sRGBtoY(fgRgb), sRGBtoY(bgRgb))
            const bad = iconOnly ? ratio < 3.0 : ratio < 3.0 || (Math.abs(lc) < minApca && ratio < minWcag)
            return bad ? { ratio, lc } : null
          }

          const lightSurface: RGB = parentFrame?.lightBg ?? [255, 255, 255]
          const darkSurface: RGB = parentFrame?.darkBg ?? [15, 23, 42]
          const selfHasOwnComplexBg =
            branch.some((c) => /^(?:bg-gradient-|bg-linear-|bg-radial-|bg-conic-|bg-\[url|bg-\[var)/.test(c)) ||
            hasAttr(attrs, 'style')
          const hasExplicitAncestorLight =
            !selfHasOwnComplexBg && !!parentFrame && !parentFrame.unresolvableBg && parentFrame.lightBg !== null
          const hasExplicitAncestorDark =
            !selfHasOwnComplexBg && !!parentFrame && !parentFrame.unresolvableBg && parentFrame.darkBg !== null

          // Explicit same-element rest contrast (light)
          if (!emittedRest && restBg && restText) {
            const res = fails(restText, restBg, lightSurface)
            if (res) {
              emittedRest = true
              findings.push({
                code: 'token-contrast',
                file: source.file,
                line: loc,
                subject: `<${tag}> bg-${restBgTok} text-${restTextTok}`,
                symptom: 'Text can be difficult to read.',
                cause: `light rest: text-${restTextTok} on bg-${restBgTok} gives ${res.ratio.toFixed(2)}:1 (threshold ${minWcag}) and APCA Lc ${res.lc.toFixed(1)}.`,
                tradeoffs: [
                  'Increase the luminance gap between the foreground and background tokens.',
                  'Darken the surface token if keeping white text.',
                ],
              })
            }
          } else if (!emittedRest && !restBg && restText && hasExplicitAncestorLight && checkInheritedRest) {
            // Inherited ancestor light bg contrast (only when an explicit ancestor set bg-*, zero guesswork!)
            const ancBg: RGBA = { r: parentFrame!.lightBg![0], g: parentFrame!.lightBg![1], b: parentFrame!.lightBg![2], a: 1 }
            const res = fails(restText, ancBg, lightSurface)
            if (res && (iconOnly ? res.ratio < 3.0 : res.ratio < 3.0 || (res.ratio < minWcag && Math.abs(res.lc) < 40))) {
              emittedRest = true
              findings.push({
                code: 'token-contrast',
                file: source.file,
                line: loc,
                subject: `<${tag}> text-${restTextTok}`,
                symptom: iconOnly ? 'An icon can be difficult to distinguish.' : 'Text can be difficult to read.',
                cause: `light rest (inherited bg): text-${restTextTok} on ${toHex(parentFrame!.lightBg!)} gives ${res.ratio.toFixed(2)}:1 (threshold ${minWcag}) and APCA Lc ${res.lc.toFixed(1)}.`,
                tradeoffs: [
                  'Use a higher-contrast text-* token against the enclosing background.',
                ],
              })
            }
          }

          // Explicit or inherited dark rest contrast
          const effDarkRestBg: RGBA | null =
            darkBg ??
            (hasExplicitAncestorDark && checkInheritedRest
              ? { r: parentFrame!.darkBg![0], g: parentFrame!.darkBg![1], b: parentFrame!.darkBg![2], a: 1 }
              : null)
          const effDarkRestText = darkText ?? (effDarkRestBg && !darkBg ? restText : null)
          const effDarkRestTextTok = darkTextTok ? `dark:text-${darkTextTok}` : `text-${restTextTok}`
          if (!emittedDarkRest && effDarkRestBg && effDarkRestText && (darkBg || checkInheritedRest)) {
            const res = fails(effDarkRestText, effDarkRestBg, darkSurface)
            // Require clear dark contrast failure (ratio < 3.0 or APCA |Lc| < 40)
            if (res && (iconOnly ? res.ratio < 3.0 : res.ratio < 3.0 || (res.ratio < minWcag && Math.abs(res.lc) < 40))) {
              emittedDarkRest = true
              findings.push({
                code: 'token-contrast',
                file: source.file,
                line: loc,
                subject: `<${tag}> ${darkBgTok ? `dark:bg-${darkBgTok} ` : ''}${effDarkRestTextTok}`,
                symptom: iconOnly ? 'An icon can be difficult to distinguish.' : 'Text can be difficult to read in dark mode.',
                cause: `dark rest${darkBg ? '' : ' (inherited bg)'}: ${effDarkRestTextTok} on ${darkBgTok ? `dark:bg-${darkBgTok}` : toHex([effDarkRestBg.r, effDarkRestBg.g, effDarkRestBg.b])} gives ${res.ratio.toFixed(2)}:1 (threshold ${minWcag}) and APCA Lc ${res.lc.toFixed(1)}.`,
                tradeoffs: [
                  'Increase dark-mode text/surface contrast (e.g. dark:text-slate-300 on dark:bg-slate-900).',
                ],
              })
            }
          }

          if (!emittedHover && hoverBg && hoverText) {
            const res = fails(hoverText, hoverBg, lightSurface)
            if (res) {
              emittedHover = true
              findings.push({
                code: 'token-contrast',
                file: source.file,
                line: loc,
                subject: `<${tag}> hover:bg-${hoverBgTok}`,
                symptom: 'Hovered control text becomes low contrast.',
                cause: `light hover: ${hoverTextTok ? `hover:text-${hoverTextTok}` : `text-${restTextTok}`} on hover:bg-${hoverBgTok} gives ${res.ratio.toFixed(2)}:1 (threshold ${minWcag}) and APCA Lc ${res.lc.toFixed(1)}.`,
                tradeoffs: [
                  'Use a darker hover surface (e.g. hover:bg-sky-700) to keep white text readable.',
                  'Or pair the lighter hover background with a dark hover:text-* token.',
                ],
              })
            }
          }

          if (!emittedFocus && focusBg && focusText) {
            const res = fails(focusText, focusBg, lightSurface)
            if (res) {
              emittedFocus = true
              findings.push({
                code: 'token-contrast',
                file: source.file,
                line: loc,
                subject: `<${tag}> focus:bg-${focusBgTok}`,
                symptom: 'Focused control text becomes low contrast.',
                cause: `light focus: ${focusTextTok ? `focus:text-${focusTextTok}` : `text-${restTextTok}`} on focus:bg-${focusBgTok} gives ${res.ratio.toFixed(2)}:1 (threshold ${minWcag}) and APCA Lc ${res.lc.toFixed(1)}.`,
                tradeoffs: [
                  'Pair focus:bg-* with a contrasting focus:text-* token.',
                  'Keep the rest background and indicate focus with a ring or border.',
                ],
              })
            }
          }

          if (!emittedDarkFocus && (darkBgTok || darkTextTok) && effDarkFocusBg && effDarkFocusText) {
            const res = fails(effDarkFocusText, effDarkFocusBg, darkSurface)
            if (res) {
              emittedDarkFocus = true
              findings.push({
                code: 'token-contrast',
                file: source.file,
                line: loc,
                subject: `<${tag}> ${darkFocusBgTok ? `dark:focus:bg-${darkFocusBgTok}` : `focus:bg-${focusBgTok}`}`,
                symptom: 'Dark-mode focus background makes text unreadable.',
                cause: `dark focus: ${darkFocusTextTok ? `dark:focus:text-${darkFocusTextTok}` : `dark:text-${darkTextTok}`} on ${darkFocusBgTok ? `dark:focus:bg-${darkFocusBgTok}` : `inherited focus:bg-${focusBgTok}`} gives ${res.ratio.toFixed(2)}:1 and APCA Lc ${res.lc.toFixed(1)}.`,
                tradeoffs: [
                  'Add a dark:focus:bg-* override (e.g. dark:focus:bg-slate-900) so light focus:bg-* does not leak into dark mode.',
                ],
              })
            }
          }

          if (!emittedDarkHover && (darkBgTok || darkTextTok) && effDarkHoverBg && effDarkHoverText) {
            const res = fails(effDarkHoverText, effDarkHoverBg, darkSurface)
            if (res) {
              emittedDarkHover = true
              findings.push({
                code: 'token-contrast',
                file: source.file,
                line: loc,
                subject: `<${tag}> ${darkHoverBgTok ? `dark:hover:bg-${darkHoverBgTok}` : `hover:bg-${hoverBgTok}`}`,
                symptom: 'Dark-mode hover background makes text low contrast.',
                cause: `dark hover: ${darkHoverTextTok ? `dark:hover:text-${darkHoverTextTok}` : `dark:text-${darkTextTok}`} on ${darkHoverBgTok ? `dark:hover:bg-${darkHoverBgTok}` : `inherited hover:bg-${hoverBgTok}`} gives ${res.ratio.toFixed(2)}:1 and APCA Lc ${res.lc.toFixed(1)}.`,
                tradeoffs: [
                  'Add a contrasting dark:hover:bg-* or dark:hover:text-* token.',
                ],
              })
            }
          }

          // Placeholder contrast (light & dark, rest & focus)
          if (!emittedPlaceholder) {
            const phChecks: { scheme: 'light' | 'dark'; tok: string; fg: RGBA | null; bg: RGBA | null; surface: RGB }[] =
              []
            if (phTextTok) {
              const fg = parseTwColor(phTextTok)
              if (restBg) phChecks.push({ scheme: 'light', tok: phTextTok, fg, bg: restBg, surface: lightSurface })
              if (focusBg) phChecks.push({ scheme: 'light', tok: phTextTok, fg, bg: focusBg, surface: lightSurface })
            }
            const effDarkPhTok = darkPhTextTok ?? phTextTok
            if (effDarkPhTok && (darkBgTok || darkFocusBgTok || darkPhTextTok)) {
              const fg = parseTwColor(effDarkPhTok)
              if (darkBg) phChecks.push({ scheme: 'dark', tok: effDarkPhTok, fg, bg: darkBg, surface: darkSurface })
              if (effDarkFocusBg)
                phChecks.push({ scheme: 'dark', tok: effDarkPhTok, fg, bg: effDarkFocusBg, surface: darkSurface })
            }
            for (const p of phChecks) {
              if (!p.fg || !p.bg || p.fg.a < 0.85 || p.bg.a < 0.85) continue
              const fgRgb = composite(p.fg, p.surface)
              const bgRgb = composite(p.bg, p.surface)
              const ratio = wcagRatio(fgRgb, bgRgb)
              const lc = APCAcontrast(sRGBtoY(fgRgb), sRGBtoY(bgRgb))
              if (ratio < 3.0 || (Math.abs(lc) < 35 && ratio < 4.5)) {
                emittedPlaceholder = true
                findings.push({
                  code: 'token-contrast',
                  file: source.file,
                  line: loc,
                  subject: `<${tag}> ${p.scheme === 'dark' && darkPhTextTok ? 'dark:' : ''}placeholder:text-${p.tok}`,
                  symptom: 'Input placeholder text is too faint to read clearly.',
                  cause: `${p.scheme} placeholder: ${toHex(fgRgb)} on ${toHex(bgRgb)} gives ${ratio.toFixed(2)}:1 and APCA Lc ${lc.toFixed(1)}.`,
                  tradeoffs: [
                    `Darken or brighten the placeholder token (e.g. ${p.scheme === 'dark' ? 'dark:placeholder:text-slate-400' : 'placeholder:text-slate-600'}).`,
                  ],
                })
                break
              }
            }
          }
        }
      }

      // 3. Tailwind missing-focus-indicator (outline-none without ring/outline/border replacement)
      if (
        !isDisabled &&
        (tag === 'button' || tag === 'a' || tag === 'input' || tag === 'select' || tag === 'textarea')
      ) {
        const stripsOutline = allClasses.some(
          (c) => c === 'outline-none' || c === 'focus:outline-none' || c === 'focus-visible:outline-none',
        )
        const hasReplacement =
          hasFocusWithin ||
          allClasses.some((c) =>
            tag === 'button' || tag === 'a'
              ? /^(?:focus|focus-visible):(?:ring|outline(?!-none)(?:$|-)|border-|bg-|shadow-)/.test(c)
              : /^(?:focus|focus-visible):(?:ring|outline(?!-none)(?:$|-)|border-|shadow-)/.test(c),
          )
        if (stripsOutline && !hasReplacement) {
          findings.push({
            code: 'missing-focus-indicator',
            file: source.file,
            line: loc,
            subject: `<${tag}> outline-none`,
            symptom: 'Keyboard focus is invisible on this interactive control.',
            cause: `<${tag}> removes the browser outline without a focus-visible ring, outline, or border replacement.`,
            tradeoffs: [
              'Add focus-visible:ring-2 or focus-visible:outline-2 focus-visible:outline-offset-2.',
              'Or move focus indication to a composite focus-within wrapper.',
            ],
          })
        }
      }

      // 4. Tailwind viewport-height (h-screen / min-h-screen without dvh/svh)
      const badVh = allClasses.find(
        (c) => c === 'h-screen' || c === 'min-h-screen' || c === 'max-h-screen' || c === 'h-[100vh]' || c === 'min-h-[100vh]',
      )
      if (badVh && !allClasses.some((c) => /dvh|svh/.test(c))) {
        findings.push({
          code: 'viewport-height',
          file: source.file,
          line: loc,
          subject: `<${tag}> ${badVh}`,
          symptom: 'Mobile browser controls can cover content.',
          cause: `The element uses ${badVh} (100vh) without a dvh/svh viewport height.`,
          tradeoffs: [
            `Use ${badVh.startsWith('min-') ? 'min-h-dvh' : 'h-dvh'} for a moving viewport edge.`,
            'Use svh for a stable viewport height.',
          ],
        })
      }

      // 5. Tailwind layout-transition (transition-all on non-progressbar elements)
      if (allClasses.includes('transition-all')) {
        const role = getStringAttr(attrs, 'role')
        const hasStyle = hasAttr(attrs, 'style')
        const isThinBar =
          role === 'progressbar' ||
          (hasStyle && allClasses.some((c) => /^h-(?:1|1\.5|2|2\.5|3|full)$/.test(c)))
        if (!isThinBar) {
          findings.push({
            code: 'layout-transition',
            file: source.file,
            line: loc,
            subject: `<${tag}> transition-all`,
            symptom: 'Motion can trigger layout on each frame.',
            cause: `<${tag}> declares transition-all instead of scoping to paint/compositor properties.`,
            tradeoffs: [
              'Replace transition-all with transition-colors, transition-opacity, or transition-transform.',
            ],
          })
        }
      }

      // 6. Tailwind identifier-wrap (break-all / [overflow-wrap:anywhere])
      const badWrap = allClasses.find((c) => c === 'break-all' || c === '[overflow-wrap:anywhere]')
      if (badWrap && ['h1', 'h2', 'h3', 'h4', 'p', 'a', 'button', 'span', 'code', 'strong', 'td'].includes(tag)) {
        findings.push({
          code: 'identifier-wrap',
          file: source.file,
          line: loc,
          subject: `<${tag}> ${badWrap}`,
          symptom: 'Words or identifiers can split mid-character.',
          cause: `<${tag}> uses ${badWrap}, breaking tokens indiscriminately across lines.`,
          tradeoffs: [
            'Use break-words (overflow-wrap: break-word) to wrap only when a token exceeds its line.',
            'Or reserve horizontal space / allow scrolling for unbroken identifiers.',
          ],
        })
      }

      // 7. Tailwind flex-truncate-min-w (Flexbox §4.5 spec-correct)
      if (
        allClasses.includes('truncate') ||
        (allClasses.includes('overflow-hidden') && allClasses.includes('text-ellipsis'))
      ) {
        if (stack.length >= 2) {
          const isFlexRow = (arr: string[]) =>
            (arr.includes('flex') || arr.includes('inline-flex')) &&
            !arr.includes('flex-col') &&
            !arr.includes('flex-wrap')
          const isScrollContainer = (arr: string[]) =>
            arr.some((c) =>
              ['overflow-hidden', 'overflow-x-hidden', 'overflow-clip', 'overflow-auto', 'overflow-x-auto', 'truncate'].includes(c),
            )
          const parent = stack[stack.length - 1]!
          const grandparent = stack[stack.length - 2]!
          if (
            isFlexRow(grandparent.classes) &&
            !parent.classes.includes('min-w-0') &&
            !isScrollContainer(parent.classes)
          ) {
            findings.push({
              code: 'flex-truncate-min-w',
              file: source.file,
              line: parent.line,
              subject: `<${parent.tag}>`,
              symptom: 'Truncated text inside a flex row can refuse to shrink and overflow.',
              cause: `Flex item <${parent.tag}> wraps truncated <${tag}> (line ${loc}) without min-w-0.`,
              tradeoffs: [
                `Add min-w-0 to <${parent.tag}> so Flexbox §4.5 permits shrinking below min-content width.`,
              ],
            })
          }
        }
      }

      // 8. Tailwind scroll-focus-clip (overflow-x-auto/scroll with interactive descendants and no py-*)
      if (
        ts.isJsxElement(jsxNode) &&
        allClasses.some((c) => c === 'overflow-x-auto' || c === 'overflow-x-scroll') &&
        !hasTwVerticalPadding(allClasses)
      ) {
        const sub = subtreeHasInteractiveAndInsetFocus(jsxNode)
        if (sub.hasInteractive && !sub.hasInsetFocus) {
          findings.push({
            code: 'scroll-focus-clip',
            file: source.file,
            line: loc,
            subject: `<${tag}> overflow-x-auto`,
            symptom: 'A focus ring can be clipped at the scroll edge.',
            cause: 'The horizontal scroll container has interactive children without vertical padding (py-*) or inset focus rings.',
            tradeoffs: [
              'Add vertical padding (e.g. py-1) around the scroll container.',
              'Or use focus-visible:ring-inset / negative outline-offset on focusable controls inside it.',
            ],
          })
        }
      }

      // 9. Tailwind small-target (explicit < 24px width/height on visible interactive controls without padding)
      if (!isDisabled && (tag === 'button' || tag === 'a' || tag === 'input')) {
        const inputType = getStringAttr(attrs, 'type')
        // Hidden inputs are invisible; range inputs use `h-2` to style the visual slider track, not the thumb hit area
        const isExemptInput = inputType === 'hidden' || inputType === 'range'
        const insideLabel =
          tag === 'input' &&
          (inputType === 'checkbox' || inputType === 'radio') &&
          stack.some((anc) => anc.tag === 'label')
        if (!isExemptInput && !insideLabel && !allClasses.includes('opacity-0')) {
          let wPx: number | undefined
          let hPx: number | undefined
          let hasPadX = false
          let hasPadY = false
          for (const c of allClasses) {
            if (c.includes(':')) continue
            if (c.startsWith('size-')) {
              const px = parseTwLengthPx(c.slice(5))
              if (px !== undefined) {
                wPx = px
                hPx = px
              }
            } else if (c.startsWith('w-')) {
              const px = parseTwLengthPx(c.slice(2))
              if (px !== undefined) wPx = px
            } else if (c.startsWith('h-')) {
              const px = parseTwLengthPx(c.slice(2))
              if (px !== undefined) hPx = px
            } else if (/^p-(?!0$)|^px-(?!0$)|^pl-(?!0$)|^pr-(?!0$)/.test(c)) {
              hasPadX = true
            } else if (/^p-(?!0$)|^py-(?!0$)|^pt-(?!0$)|^pb-(?!0$)/.test(c)) {
              hasPadY = true
            }
          }
          const smallW = wPx !== undefined && wPx > 0 && wPx < 24 && !hasPadX
          const smallH = hPx !== undefined && hPx > 0 && hPx < 24 && !hasPadY
          if (smallW || smallH) {
            const dim = smallH ? `height ${hPx}px` : `width ${wPx}px`
            findings.push({
              code: 'small-target',
              file: source.file,
              line: loc,
              subject: `<${tag}>`,
              symptom: 'A control can have a small pointer target.',
              cause: `Visible <${tag}> sets explicit ${dim} (< 24px) without compensating padding.`,
              tradeoffs: [
                'Increase the hit area to at least 24×24px (e.g. min-h-6 min-w-6 or p-1.5).',
              ],
            })
          }
        }
      }

      // 10. Positioned icon sibling overlapping <select>/<input> without pointer-events-none
      if (ts.isJsxElement(jsxNode)) {
        const directChildren = jsxNode.children.filter(
          (ch): ch is ts.JsxElement | ts.JsxSelfClosingElement =>
            ts.isJsxElement(ch) || ts.isJsxSelfClosingElement(ch),
        )
        const hasSelectOrInput = directChildren.some((ch) => {
          const ct = (ts.isJsxElement(ch) ? ch.openingElement : ch).tagName.getText()
          return ct === 'select' || ct === 'input'
        })
        if (hasSelectOrInput) {
          for (const ch of directChildren) {
            const op = ts.isJsxElement(ch) ? ch.openingElement : ch
            const ct = op.tagName.getText()
            if (ct === 'select' || ct === 'input' || ct === 'button' || ct === 'a' || hasAttr(op.attributes, 'onClick')) {
              continue
            }
            if (!isIconOnlyJsx(ch)) continue
            const chClasses = extractClassBranches(op.attributes).flat()
            if (chClasses.includes('absolute') && !chClasses.includes('pointer-events-none')) {
              findings.push({
                code: 'overlay-blocks-input',
                file: source.file,
                line: line(op),
                subject: `<${ct}>`,
                symptom: 'A decorative icon overlay can intercept clicks on the control beneath it.',
                cause: `Positioned <${ct}> sits over a sibling input/select without pointer-events-none.`,
                tradeoffs: ['Add pointer-events-none to decorative overlays inside form controls.'],
              })
            }
          }
        }
      }

      return {
        tag,
        classes: allClasses,
        line: loc,
        hasFocusWithin,
        lightBg: frameLightBg,
        darkBg: frameDarkBg,
        unresolvableBg: frameUnresolvableBg,
      }
    }

    const visit = (node: ts.Node) => {
      if (ts.isJsxElement(node)) {
        const frame = inspect(node, node.openingElement)
        if (frame) stack.push(frame)
        for (const ch of node.children) visit(ch)
        if (frame) stack.pop()
      } else if (ts.isJsxSelfClosingElement(node)) {
        inspect(node, node)
      } else {
        ts.forEachChild(node, visit)
      }
    }

    visit(sf)
  }

  return {
    breakpoints: [...frequencies]
      .map(([width, frequency]) => ({ width, frequency }))
      .sort((a, b) => b.frequency - a.frequency || a.width - b.width),
    viewports: [...viewports].sort((a, b) => a - b),
    findings,
  }
}
