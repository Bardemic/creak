import ts from 'typescript'
import MagicString from 'magic-string'
import { dirname, join, relative, resolve } from 'node:path'
import { analyzeCSS, hiddenBox, type ClassFact, type IdentifierSite } from './css-analyzer.ts'
import { line, sources, walk, type Finding, type Source } from './project.ts'

export interface CreakVitePlugin {
  name: string
  enforce?: 'pre' | 'post'
  configResolved?: (config: { root: string; mode: string; command: string; isProduction: boolean }) => void
  buildStart?: () => void
  resolveId?: (id: string) => string | undefined
  load?: (id: string) => string | undefined
  handleHotUpdate?: (ctx: {
    file: string
    server: {
      moduleGraph: { invalidateAll: () => void }
      ws: { send: (payload: { type: string }) => void }
    }
  }) => unknown[] | undefined
  transform?: (code: string, id: string) => { code: string; map: unknown } | null | undefined
}

export type Kind = 'static' | 'identifier' | 'prose' | 'numeric' | 'count'
export interface Slot {
  file: string
  line: number
  tag: string
  expression: string
  kind: Kind
  hidden: boolean
  interactive: boolean
  truncated: boolean
  teaser: boolean
  stress: boolean
}

export interface AncestryFrame {
  tag: string
  classKeys: string[]
  hasUnresolvableBg: boolean
}

export interface ElementFact {
  file: string
  tag: string
  line: number
  hidden: boolean
  clickable: boolean
  iconOnly: boolean
  classKeys: string[]
  dynamicClassPrefixes: string[]
  ancestry: AncestryFrame[]
  descendantClasses: string[]
  descendantTags: string[]
  hasInteractiveDescendant: boolean
  hasOwnText: boolean
}

type Opening = ts.JsxOpeningElement | ts.JsxSelfClosingElement

function attr(node: Opening, key: string) {
  return node.attributes.properties.find(
    (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === key,
  )
}
function attrText(node: Opening, key: string) {
  const value = attr(node, key)?.initializer
  if (value && ts.isStringLiteral(value)) return value.text
  if (value && ts.isJsxExpression(value) && value.expression) {
    if (ts.isStringLiteralLike(value.expression)) return value.expression.text
    return value.expression.getText()
  }
}
function interactive(node: Opening) {
  const tag = node.tagName.getText()
  return tag === 'button' || (tag === 'a' && !!attr(node, 'href')) || (tag === 'Link' && !!attr(node, 'to'))
}
function expressionKind(expr: ts.Expression): Kind {
  const text = expr
    .getText()
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase()
  const words = text.split(/[^a-z]+/)
  if (words.some((w) => ['count', 'length', 'total', 'jobs'].includes(w))) return 'count'
  if (
    words.some((w) =>
      ['price', 'amount', 'percent', 'rate', 'score', 'size', 'page', 'number'].includes(w),
    ) ||
    ts.isBinaryExpression(expr) ||
    ts.isNumericLiteral(expr)
  )
    return 'numeric'
  if (
    words.some((w) =>
      ['description', 'summary', 'message', 'bio', 'body', 'paragraph', 'notes', 'prose'].includes(w),
    )
  )
    return 'prose'
  return 'identifier'
}

// Bind project-local imports without executing the application or loading installed packages.
export function jsxProgram(sources: Source[]) {
  const inputs = new Map(
    sources.filter((s) => /\.[jt]sx?$/.test(s.file)).map((s) => [resolve(s.file), s.text]),
  )
  const options: ts.CompilerOptions = { noLib: true, types: [], allowJs: true, jsx: ts.JsxEmit.Preserve }
  const host = ts.createCompilerHost(options)
  host.fileExists = (name) => inputs.has(resolve(name))
  host.readFile = (name) => inputs.get(resolve(name))
  host.getSourceFile = (name) => {
    const text = inputs.get(resolve(name))
    if (text !== undefined) return ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true)
  }
  host.resolveModuleNames = (names, containingFile) =>
    names.map((name) => {
      if (!name.startsWith('.')) return
      const base = resolve(dirname(containingFile), name)
      const file = [
        base,
        ...['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'].map((ext) => base + ext),
      ].find((f) => inputs.has(f))
      if (file) return { resolvedFileName: file }
    })
  return ts.createProgram([...inputs.keys()], options, host)
}

function staticMapValue(e: ts.Expression, checker: ts.TypeChecker) {
  const item = ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e) ? e.expression : e
  if (!ts.isIdentifier(item)) return false
  let declaration = checker.getSymbolAtLocation(item)?.valueDeclaration
  while (declaration && ts.isBindingElement(declaration)) declaration = declaration.parent.parent
  if (!declaration || !ts.isParameter(declaration)) return false
  const callback = declaration.parent
  if (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) return false
  const call = callback.parent
  if (
    !ts.isCallExpression(call) ||
    !ts.isPropertyAccessExpression(call.expression) ||
    call.expression.name.text !== 'map'
  )
    return false
  function literalData(n: ts.Expression, seen = new Set<ts.Node>()): boolean {
    if (seen.has(n)) return false
    if (
      ts.isStringLiteralLike(n) ||
      ts.isNumericLiteral(n) ||
      [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(n.kind)
    )
      return true
    if (ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isParenthesizedExpression(n))
      return literalData(n.expression, seen)
    if (ts.isArrayLiteralExpression(n)) return n.elements.every((v) => literalData(v, seen))
    if (ts.isObjectLiteralExpression(n))
      return n.properties.every((p) => ts.isPropertyAssignment(p) && literalData(p.initializer, seen))
    if (!ts.isIdentifier(n)) return false
    let symbol = checker.getSymbolAtLocation(n)
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
    const v = symbol?.valueDeclaration
    return (
      !!v &&
      ts.isVariableDeclaration(v) &&
      !!(v.parent.flags & ts.NodeFlags.Const) &&
      !!v.initializer &&
      literalData(v.initializer, new Set(seen).add(n))
    )
  }
  return literalData(call.expression.expression)
}

function isPureSymbolString(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 2) return false
  return !/[a-zA-Z0-9]/.test(trimmed)
}

function isPureSymbolExpression(expr: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr)) return isPureSymbolExpression(expr.expression)
  if (ts.isStringLiteralLike(expr)) return isPureSymbolString(expr.text)
  if (ts.isElementAccessExpression(expr) && ts.isArrayLiteralExpression(expr.expression)) {
    return (
      expr.expression.elements.length > 0 &&
      expr.expression.elements.every((el) => ts.isStringLiteralLike(el) && isPureSymbolString(el.text))
    )
  }
  if (ts.isConditionalExpression(expr)) {
    return isPureSymbolExpression(expr.whenTrue) && isPureSymbolExpression(expr.whenFalse)
  }
  return false
}

function isIconComponentTag(tag: string, node: Opening): boolean {
  if (tag === 'svg' || tag === 'path' || tag === 'circle' || tag === 'rect' || tag === 'line') return true
  if (!/^[A-Z]/.test(tag)) return false
  if (/(?:Icon|Glyph|Logo|Mark|Spinner|Arrow|Chevron|Check|Close|Plus|Minus|Search)$/.test(tag)) return true
  // Lucide / Heroicons / Tabler convention: self-closing uppercase tag with size/strokeWidth/aria-hidden props
  return !!(attr(node, 'size') || attr(node, 'strokeWidth') || attrText(node, 'aria-hidden') === 'true')
}

function analyzeChildrenIconOnly(node: ts.JsxElement): { iconOnly: boolean; hasOwnText: boolean } {
  let sawGraphic = false
  let sawTextOrData = false
  let sawFormControlOnly = false

  for (const ch of node.children) {
    if (ts.isJsxText(ch)) {
      const t = ch.text.trim()
      if (!t) continue
      if (isPureSymbolString(t)) sawGraphic = true
      else sawTextOrData = true
    } else if (ts.isJsxSelfClosingElement(ch)) {
      const cTag = ch.tagName.getText()
      if (isIconComponentTag(cTag, ch) || cTag === 'i') sawGraphic = true
      else if (cTag === 'input' || cTag === 'select' || cTag === 'textarea') sawFormControlOnly = true
      else sawTextOrData = true
    } else if (ts.isJsxElement(ch)) {
      const cTag = ch.openingElement.tagName.getText()
      if (cTag === 'svg' || (cTag === 'i' && ch.children.length === 0)) {
        sawGraphic = true
      } else if (cTag === 'select' || cTag === 'textarea') {
        sawFormControlOnly = true
      } else {
        const sub = analyzeChildrenIconOnly(ch)
        if (sub.iconOnly) sawGraphic = true
        else if (sub.hasOwnText) sawTextOrData = true
      }
    } else if (ts.isJsxExpression(ch) && ch.expression) {
      const e = ch.expression
      const raw = e.getText().trim()
      if (isPureSymbolExpression(e)) {
        sawGraphic = true
      } else if (/^(?:props\.)?(?:icon|glyph|leadingIcon|trailingIcon|startIcon|endIcon)$/i.test(raw)) {
        sawGraphic = true
      } else if (
        ts.isPropertyAccessExpression(e) &&
        /^(?:icon|glyph)$/i.test(e.name.text)
      ) {
        sawGraphic = true
      } else if (
        ts.isBinaryExpression(e) &&
        e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken &&
        (ts.isJsxSelfClosingElement(e.right) || ts.isJsxElement(e.right))
      ) {
        const rightTag = ts.isJsxSelfClosingElement(e.right)
          ? e.right.tagName.getText()
          : e.right.openingElement.tagName.getText()
        if (ts.isJsxSelfClosingElement(e.right) && isIconComponentTag(rightTag, e.right)) sawGraphic = true
        else if (rightTag === 'svg') sawGraphic = true
        else sawTextOrData = true
      } else {
        sawTextOrData = true
      }
    }
  }

  return {
    iconOnly: sawGraphic && !sawTextOrData && (sawFormControlOnly || !sawTextOrData),
    hasOwnText: sawTextOrData,
  }
}

function hasStopPropagationChild(node: ts.JsxElement): boolean {
  for (const ch of node.children) {
    if (ts.isJsxElement(ch)) {
      const oc = attrText(ch.openingElement, 'onClick') ?? ''
      if (/stopPropagation\s*\(/.test(oc)) return true
    } else if (ts.isJsxSelfClosingElement(ch)) {
      const oc = attrText(ch, 'onClick') ?? ''
      if (/stopPropagation\s*\(/.test(oc)) return true
    }
  }
  return false
}

const PLURAL_NOUN_RE =
  /^\s+(items|projects|jobs|users|members|results|days|hours|minutes|seconds|files|tasks|messages|alerts|trackers|companies|applications|resumes|tickets|flags|runs|deployments|pipelines|clusters|endpoints|invoices|deals|contacts|events|rows|errors|warnings|rules|secrets|runners|backups)\b/i

function isCountLikeExpression(expr: ts.Expression): boolean {
  const txt = expr.getText()
  if (txt.includes('?')) return false
  if (ts.isNumericLiteral(expr)) return false
  // Multiplying an integer count by >= 2 (e.g. `jobs.length * 4`) can never equal 1
  if (
    ts.isBinaryExpression(expr) &&
    expr.operatorToken.kind === ts.SyntaxKind.AsteriskToken &&
    ((ts.isNumericLiteral(expr.right) && Number(expr.right.text) >= 2) ||
      (ts.isNumericLiteral(expr.left) && Number(expr.left.text) >= 2))
  ) {
    return false
  }
  return /\.(?:length|size)\b|\b(?:count|total|num|len|length)\b/i.test(txt)
}

export function analyzeJSX(source: Source, facts: ClassFact[] = [], program = jsxProgram([source])) {
  const file = program.getSourceFile(resolve(source.file))!
  const checker = program.getTypeChecker()
  const slots: Slot[] = [],
    findings: Finding[] = []
  const identifiers: IdentifierSite[] = []
  const elements: ElementFact[] = []
  const edits = new MagicString(source.text)
  const modules = new Map<string, string>()
  for (const s of file.statements) {
    if (
      ts.isImportDeclaration(s) &&
      ts.isStringLiteral(s.moduleSpecifier) &&
      s.importClause?.name &&
      s.moduleSpecifier.text.endsWith('.module.css')
    ) {
      modules.set(s.importClause.name.text, join(dirname(source.file), s.moduleSpecifier.text))
    }
  }
  const globals = facts.filter((f) => !f.file.endsWith('.module.css'))
  const references = new Map<ts.Symbol, ts.JsxExpression[]>()
  walk(file, (n) => {
    if (!ts.isJsxExpression(n) || !n.expression || !ts.isIdentifier(n.expression)) return
    const symbol = checker.getSymbolAtLocation(n.expression)
    if (!symbol) return
    if (!references.has(symbol)) references.set(symbol, [])
    references.get(symbol)!.push(n)
  })
  function insideAction(node: ts.Node, seen = new Set<ts.Node>()): boolean {
    for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
      if (ts.isJsxElement(p) && interactive(p.openingElement)) return true
      if (ts.isVariableDeclaration(p) && !seen.has(p)) {
        const symbol = checker.getSymbolAtLocation(p.name)
        const refs = symbol && references.get(symbol)
        if (refs?.length) return refs.every((r) => insideAction(r, new Set(seen).add(p!)))
      }
      if (ts.isFunctionDeclaration(p)) break
    }
    return false
  }
  function styles(node: Opening) {
    const classAttr = attr(node, 'className')?.initializer
    const names: string[] = [],
      matched: ClassFact[] = [],
      classKeys: string[] = [],
      dynamicClassPrefixes: string[] = []
    function pushStaticTokens(raw: string) {
      for (const tok of raw.split(/\s+/)) {
        if (!tok) continue
        names.push(tok)
        classKeys.push(tok)
      }
      matched.push(...globals.filter((f) => names.includes(f.name)))
    }
    function collect(value: ts.Expression) {
      if (ts.isParenthesizedExpression(value) || ts.isAsExpression(value)) {
        collect(value.expression)
      } else if (ts.isStringLiteralLike(value)) {
        pushStaticTokens(value.text)
      } else if (ts.isPropertyAccessExpression(value) || ts.isElementAccessExpression(value)) {
        const base = value.expression.getText()
        const key = ts.isPropertyAccessExpression(value)
          ? value.name.text
          : ts.isStringLiteralLike(value.argumentExpression)
            ? value.argumentExpression.text
            : undefined
        if (key && modules.has(base)) {
          names.push(key)
          classKeys.push(modules.get(base) + '|' + key)
          matched.push(...facts.filter((f) => f.file === modules.get(base) && f.name === key))
        }
      } else if (ts.isTemplateExpression(value)) {
        pushStaticTokens(value.head.text)
        let trailingPrefix = /([\w-]+-)$/.exec(value.head.text)?.[1]
        for (const span of value.templateSpans) {
          if (trailingPrefix) dynamicClassPrefixes.push(trailingPrefix)
          // Also resolve string-literal union types flowing into dynamic class tokens (e.g. tone: 'green'|'orange')
          const spanType = checker.getTypeAtLocation(span.expression)
          const unionTypes = spanType.isUnion() ? spanType.types : [spanType]
          if (unionTypes.length > 0 && unionTypes.every((t) => t.isStringLiteral())) {
            for (const t of unionTypes) {
              if (t.isStringLiteral()) {
                const full = (trailingPrefix ?? '') + t.value
                names.push(full)
                classKeys.push(full)
              }
            }
          }
          collect(span.expression)
          pushStaticTokens(span.literal.text)
          trailingPrefix = /([\w-]+-)$/.exec(span.literal.text)?.[1]
        }
      } else if (ts.isConditionalExpression(value)) {
        collect(value.whenTrue)
        collect(value.whenFalse)
      } else if (
        ts.isBinaryExpression(value) &&
        value.operatorToken.kind === ts.SyntaxKind.PlusToken
      ) {
        collect(value.left)
        collect(value.right)
      } else if (
        ts.isBinaryExpression(value) &&
        (value.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
          value.operatorToken.kind === ts.SyntaxKind.BarBarToken)
      ) {
        collect(value.right)
      } else if (ts.isCallExpression(value)) {
        for (const arg of value.arguments) {
          if (ts.isExpression(arg)) collect(arg)
        }
      }
    }
    if (classAttr && ts.isStringLiteral(classAttr)) collect(classAttr)
    if (classAttr && ts.isJsxExpression(classAttr) && classAttr.expression) collect(classAttr.expression)
    const inline = attr(node, 'style')?.initializer
    const props = new Map<string, string>()
    let hasUnresolvableBg = false
    if (
      inline &&
      ts.isJsxExpression(inline) &&
      inline.expression &&
      ts.isObjectLiteralExpression(inline.expression)
    ) {
      for (const p of inline.expression.properties)
        if (ts.isPropertyAssignment(p)) {
          const propName = p.name.getText().replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
          const val = ts.isStringLiteralLike(p.initializer)
            ? p.initializer.text
            : ts.isNumericLiteral(p.initializer)
              ? p.initializer.text + 'px'
              : ''
          props.set(propName, val)
          if (propName === 'background' || propName === 'background-color' || propName === 'background-image') {
            hasUnresolvableBg = true
          }
        }
    }
    if (names.some((n) => /^(?:bg-gradient-|bg-\[|bg-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black))/.test(n))) {
      // Tailwind background present on element: do not let CSS inherited-bg guess a CSS canvas underneath it
      hasUnresolvableBg = true
    }
    return {
      names,
      classKeys: [...new Set(classKeys)],
      dynamicClassPrefixes: [...new Set(dynamicClassPrefixes)],
      hasUnresolvableBg,
      hidden:
        names.some((n) => /^(?:sr-?only|visually-?hidden)$/i.test(n)) ||
        matched.some((f) => f.hidden) ||
        hiddenBox(props),
      truncated:
        names.some((n) => n === 'truncate' || n.startsWith('line-clamp-')) ||
        matched.some((f) => f.truncated) ||
        props.get('text-overflow') === 'ellipsis' ||
        props.has('-webkit-line-clamp'),
    }
  }

  let helper = '__creakText'
  while (source.text.includes(helper)) helper += '_'
  const hiddenNodes = new Set<ts.Node>()
  const elementsByNode = new Map<ts.Node, ElementFact>()
  let transformed = false

  walk(file, (n) => {
    // Check template literal pluralization bugs anywhere in the file (e.g. `${count} messages`)
    // Skip `"X of Y items"` / `"X/Y items"` fraction denominators where plural is standard English.
    if (ts.isTemplateExpression(n)) {
      let prevLit = n.head.text
      for (const span of n.templateSpans) {
        const m = span.literal.text.match(PLURAL_NOUN_RE)
        const afterFraction = /(?:\bof|\/)\s*$/i.test(prevLit)
        if (m && m[1] && !afterFraction && isCountLikeExpression(span.expression)) {
          findings.push({
            code: 'pluralization-bug',
            file: source.file,
            line: line(n),
            subject: `${span.expression.getText()} ${m[1]}`,
            symptom: `Hardcoded plural "${m[1]}" can render as "1 ${m[1]}".`,
            cause: `Template interpolates ${span.expression.getText()} before static plural "${m[1]}" without singular/plural branching.`,
            tradeoffs: [
              `Branch on count === 1 (e.g. count === 1 ? "${m[1].replace(/s$/, '')}" : "${m[1]}").`,
              'Use Intl.PluralRules for localized copy.',
            ],
          })
        }
        prevLit = span.literal.text
      }
    }

    if (!ts.isJsxElement(n) && !ts.isJsxSelfClosingElement(n)) return
    const node = ts.isJsxElement(n) ? n.openingElement : n
    const tag = node.tagName.getText()
    const style = styles(node)
    if (style.hidden) hiddenNodes.add(n)
    let hidden = style.hidden
    for (let p = n.parent; !hidden && p; p = p.parent) hidden = hiddenNodes.has(p)

    const ancestry: AncestryFrame[] = []
    for (let p = n.parent; p; p = p.parent) {
      const anc = elementsByNode.get(p)
      if (anc) {
        ancestry.unshift({
          tag: anc.tag,
          classKeys: anc.classKeys,
          hasUnresolvableBg: anc.ancestry[anc.ancestry.length - 1]?.hasUnresolvableBg ?? false,
        })
      }
    }
    const selfAncestry: AncestryFrame[] = [
      ...ancestry,
      { tag, classKeys: style.classKeys, hasUnresolvableBg: style.hasUnresolvableBg },
    ]

    const clickable =
      interactive(node) ||
      ['input', 'select', 'textarea'].includes(tag) ||
      !!attr(node, 'onClick') ||
      attrText(node, 'role') === 'button'

    const childInfo = ts.isJsxElement(n)
      ? analyzeChildrenIconOnly(n)
      : { iconOnly: isIconComponentTag(tag, node), hasOwnText: false }

    const loc = line(node)
    const elFact: ElementFact = {
      file: source.file,
      tag,
      line: loc,
      hidden,
      clickable,
      iconOnly: childInfo.iconOnly,
      classKeys: style.classKeys,
      dynamicClassPrefixes: style.dynamicClassPrefixes,
      ancestry: selfAncestry,
      descendantClasses: [],
      descendantTags: [],
      hasInteractiveDescendant: false,
      hasOwnText: childInfo.hasOwnText,
    }
    elementsByNode.set(n, elFact)
    elements.push(elFact)

    // Propagate descendant classes, tags, and interactivity up to JSX ancestors
    for (let p = n.parent; p; p = p.parent) {
      const anc = elementsByNode.get(p)
      if (!anc) continue
      for (const ck of style.classKeys) {
        if (!anc.descendantClasses.includes(ck)) anc.descendantClasses.push(ck)
      }
      if (!anc.descendantTags.includes(tag)) anc.descendantTags.push(tag)
      if (clickable || attrText(node, 'tabIndex') !== undefined) {
        anc.hasInteractiveDescendant = true
      }
    }

    const report = (code: string, symptom: string, cause: string, tradeoffs: string[]) =>
      findings.push({ code, file: source.file, line: loc, subject: tag, symptom, cause, tradeoffs })

    // HTML5 nested-interactive invariant: interactive control nested inside an ancestor <button>, <a href>, or <Link to>
    const isNativeControl =
      interactive(node) || ['input', 'select', 'textarea'].includes(tag)
    if (isNativeControl) {
      const interactiveAnc = ancestry.find((a) => a.tag === 'button' || a.tag === 'a' || a.tag === 'Link')
      if (interactiveAnc) {
        report(
          'nested-interactive',
          'Nested interactive controls break keyboard and pointer activation.',
          `<${tag}> is nested inside <${interactiveAnc.tag}>, which violates HTML interactive content rules.`,
          [
            `Replace the outer <${interactiveAnc.tag}> with a non-interactive container (e.g. <div> or <label>).`,
            'Keep each interactive element as a sibling rather than nesting controls.',
          ],
        )
      }
    }
    const index = attrText(node, 'tabIndex')
    const onClickText = attrText(node, 'onClick') ?? ''
    const isStopPropagationOnly =
      /^(?:\([^)]*\)|[a-z_$][\w$]*)\s*=>\s*\{?\s*[a-z_$][\w$]*\.stopPropagation\(\)\s*;?\s*\}?$/i.test(
        onClickText.trim(),
      )
    const isDismissHandler =
      /^(?:on)?(?:close|dismiss)/i.test(onClickText.trim()) ||
      /target\s*===\s*[\w$.]*currentTarget/i.test(onClickText) ||
      /(?:close|dismiss|set\w*(?:open|modal|drawer|sheet|menu|dialog|overlay|palette)\w*\s*\(\s*false\s*\))/i.test(
        onClickText,
      )
    const isEmptyElement =
      ts.isJsxSelfClosingElement(n) ||
      (ts.isJsxElement(n) && n.children.every((ch) => ts.isJsxText(ch) && !ch.text.trim()))
    const isFullBleedScrim =
      (style.names.includes('fixed') || style.names.includes('absolute')) &&
      (style.names.includes('inset-0') ||
        (style.names.includes('inset-x-0') && style.names.includes('inset-y-0')))
    const isDialogBackdrop =
      (attrText(node, 'role') === 'dialog' || attrText(node, 'aria-modal') === 'true') &&
      isDismissHandler
    const isAriaHidden = attrText(node, 'aria-hidden') === 'true'
    const isBackdropOverlay =
      tag === 'div' &&
      (isAriaHidden ||
        isDialogBackdrop ||
        (isFullBleedScrim &&
          (isEmptyElement || isDismissHandler || (ts.isJsxElement(n) && hasStopPropagationChild(n)))) ||
        ((style.classKeys.some((k) =>
          /(?:backdrop|overlay|scrim|mask|dimmer|modal)$/i.test(k.split('|').pop() ?? k),
        ) ||
          /target\s*===\s*[\w$.]*currentTarget/i.test(onClickText)) &&
          (isEmptyElement || isDismissHandler)))

    if (
      ['div', 'span'].includes(tag) &&
      attr(node, 'onClick') &&
      !isStopPropagationOnly &&
      !isBackdropOverlay &&
      !(
        /^(button|link|tab|menuitem|option|switch|checkbox|radio)$/.test(attrText(node, 'role') ?? '') &&
        index !== undefined &&
        Number(index) >= 0
      )
    ) {
      report(
        'click-semantics',
        'Keyboard users can miss an action.',
        'A generic element handles clicks without a detected interactive role and tab stop.',
        [
          'A native control supplies keyboard behavior.',
          'A custom control needs a role, focus, and equivalent key handling.',
        ],
      )
    }
    const href = attrText(node, tag === 'Link' ? 'to' : 'href')
    if (
      (tag === 'a' || tag === 'Link') &&
      href &&
      (/^(?:https?:\/\/)?(?:www\.)?example\.com(?:[/?#]|$)/i.test(href) ||
        (href === '#' && !attr(node, 'onClick')))
    ) {
      report('placeholder-link', 'The link can open a placeholder.', `The destination is ${href}.`, [
        'Supply the intended destination.',
        'Use a button if the control performs an action.',
      ])
    }
    if (!ts.isJsxElement(n)) return

    // Check adjacent JSX pluralization bug: `{ticket.messages.length} messages`
    // Skip `"X of Y items"` / `"X/Y items"` fraction denominators.
    for (let i = 0; i < n.children.length - 1; i++) {
      const curr = n.children[i]
      const next = n.children[i + 1]
      const prev = i > 0 ? n.children[i - 1] : undefined
      const afterFraction = !!(prev && ts.isJsxText(prev) && /(?:\bof|\/)\s*$/i.test(prev.text))
      if (curr && next && !afterFraction && ts.isJsxExpression(curr) && curr.expression && ts.isJsxText(next)) {
        const m = next.text.match(PLURAL_NOUN_RE)
        if (m && m[1] && isCountLikeExpression(curr.expression)) {
          findings.push({
            code: 'pluralization-bug',
            file: source.file,
            line: line(curr),
            subject: `${curr.expression.getText()} ${m[1]}`,
            symptom: `Hardcoded plural "${m[1]}" can render as "1 ${m[1]}".`,
            cause: `JSX renders ${curr.expression.getText()} directly before static plural "${m[1]}" without singular/plural branching.`,
            tradeoffs: [
              `Branch on count === 1 (e.g. count === 1 ? "${m[1].replace(/s$/, '')}" : "${m[1]}").`,
              'Use Intl.PluralRules for localized copy.',
            ],
          })
        }
      }
    }

    const action = interactive(node) || insideAction(n)
    const kinds = new Set<Kind>()
    const hasTitleOrLabel =
      !!attr(node, 'title') ||
      !!attr(node, 'aria-label') ||
      (ts.isJsxElement(n.parent) &&
        (!!attr(n.parent.openingElement, 'title') || !!attr(n.parent.openingElement, 'aria-label')))

    function record(expression: string, kind: Kind, pos: ts.Node) {
      const stress =
        kind !== 'static' &&
        !hidden &&
        (/^[a-z]/.test(tag) || (tag === 'Link' && !!attr(node, 'to'))) &&
        !['script', 'style', 'textarea'].includes(tag)
      slots.push({
        file: source.file,
        line: line(pos),
        tag,
        expression,
        kind,
        hidden,
        interactive: action,
        truncated: style.truncated,
        teaser: action && style.truncated && kind === 'prose',
        stress,
      })
      const normExpr = expression.replace(/([a-z])([A-Z])/g, '$1_$2')
      if (
        stress &&
        kind === 'identifier' &&
        /(?:^|[._])(?:id|name|email|slug|sku|code|identifier|token)$/i.test(normExpr)
      ) {
        identifiers.push({
          file: source.file,
          line: line(pos),
          expression,
          ancestry: selfAncestry.map((a) => ({ tag: a.tag, classKeys: a.classKeys })),
        })
      }
      // Static truncated atomic identifier without title/disclosure (never flags prose teasers!)
      if (
        stress &&
        style.truncated &&
        kind === 'identifier' &&
        !hasTitleOrLabel &&
        /(?:^|[._])(?:email|slug|url|branch|commit|file_?name|token|key|endpoint|domain|host)$/i.test(normExpr)
      ) {
        findings.push({
          code: 'truncated-identifier',
          file: source.file,
          line: line(pos),
          subject: `${tag} (${expression})`,
          symptom: 'An atomic identifier can be cut off with no way to read the full value.',
          cause: `Truncated <${tag}> renders identifier ${expression} without a title or accessible label.`,
          tradeoffs: [
            `Add title={${expression}} or an interactive disclosure so users can inspect the full value.`,
            'Widen the container if the identifier should remain readable inline.',
          ],
        })
      }
      if (stress) {
        kinds.add(kind)
        edits.prependLeft(pos.getStart(), `${helper}("${kind}", (`)
        edits.appendLeft(pos.end, '))')
      }
    }
    function binding(e: ts.Expression) {
      if (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e))
        return binding(e.expression)
      if (ts.isConditionalExpression(e)) {
        binding(e.whenTrue)
        binding(e.whenFalse)
        return
      }
      if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
        return binding(e.right)
      if (ts.isStringLiteralLike(e) || ts.isNumericLiteral(e)) {
        record(e.text, 'static', e)
        return
      }
      if (ts.isTemplateExpression(e)) {
        for (const span of e.templateSpans) binding(span.expression)
        return
      }
      if (
        !(
          ts.isPropertyAccessExpression(e) ||
          ts.isIdentifier(e) ||
          ts.isElementAccessExpression(e) ||
          (ts.isCallExpression(e) &&
            /\.(format|toFixed|toLocaleString|trim)$/.test(e.expression.getText())) ||
          (ts.isBinaryExpression(e) &&
            [ts.SyntaxKind.MinusToken, ts.SyntaxKind.AsteriskToken, ts.SyntaxKind.SlashToken].includes(
              e.operatorToken.kind,
            ))
        )
      )
        return
      if (ts.isIdentifier(e) && ['undefined', 'NaN', 'children'].includes(e.text)) return
      const type = checker.getTypeAtLocation(e)
      const variants = type.isUnion() ? type.types : [type]
      if (
        staticMapValue(e, checker) ||
        variants.every((t) => t.flags & (ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral))
      ) {
        record(e.getText(), 'static', e)
        return
      }
      const symbol = checker.getSymbolAtLocation(e)
      const declaration = symbol?.valueDeclaration
      if (
        declaration &&
        ts.isVariableDeclaration(declaration) &&
        declaration.initializer &&
        /^[\s(]*</.test(declaration.initializer.getText())
      )
        return
      const kind = expressionKind(e)
      record(e.getText(), kind === 'identifier' && type.flags & ts.TypeFlags.Number ? 'numeric' : kind, e)
    }
    for (const child of n.children) {
      if (ts.isJsxText(child) && child.text.trim()) record(child.text.trim(), 'static', child)
      if (ts.isJsxExpression(child) && child.expression) binding(child.expression)
    }
    if (kinds.size) {
      const location = JSON.stringify(source.file + ':' + loc)
        .replace(/&/g, '\\u0026')
        .replace(/</g, '\\u003c')
      edits.appendLeft(
        node.attributes.end,
        ` data-creak-slot="${[...kinds].join(' ')}" data-creak-src={${location}}`,
      )
      transformed = true
    }
  })
  if (transformed) {
    const directives = file.statements.find(
      (s) => !(ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression)),
    )
    const offset = directives?.getStart() ?? 0
    edits.appendLeft(offset, `import { stressText as ${helper} } from 'virtual:creak-text';\n`)
  }
  return {
    slots,
    elements,
    findings,
    identifiers,
    transform: transformed
      ? { code: edits.toString(), map: edits.generateMap({ source: source.file, hires: true }) }
      : null,
  }
}

export function creakCompiler(): CreakVitePlugin {
  let root: string, active: boolean, facts: ClassFact[], program: ts.Program
  let files: Source[]
  function refresh() {
    files = sources(root)
    facts = analyzeCSS(files).classes
    program = jsxProgram(files)
  }
  return {
    name: 'creak-compiler',
    enforce: 'pre',
    configResolved(config) {
      root = config.root
      active =
        ['development', 'test'].includes(config.mode) ||
        (config.command === 'serve' && !config.isProduction)
    },
    buildStart() {
      if (active) refresh()
    },
    resolveId(id) {
      if (active && id === 'virtual:creak-text') return '\0' + id
    },
    load(id) {
      if (id === '\0virtual:creak-text')
        return `export function stressText(kind, value) {
        if (!globalThis.__CREAK_STRESS__ || (typeof value !== 'string' && typeof value !== 'number')) return value
        if (kind === 'numeric' || kind === 'count') return '99999999'
        if (kind === 'prose') return 'A longer description for text layout checks. '.repeat(8)
        return String(value).repeat(4)
      }`
    },
    handleHotUpdate(ctx) {
      if (active && /\.(?:css|[jt]sx?)$/.test(ctx.file)) {
        refresh()
        ctx.server.moduleGraph.invalidateAll()
        ctx.server.ws.send({ type: 'full-reload' })
        return []
      }
    },
    transform(code, id) {
      const file = id.split('?')[0] ?? ''
      if (!active || !/\.[jt]sx$/.test(file) || file.includes('/node_modules/')) return
      const source = { file: relative(root, file), text: code }
      if (program.getSourceFile(resolve(source.file))?.text !== code) {
        files = [...files.filter((f) => f.file !== source.file), source]
        program = jsxProgram(files)
      }
      return analyzeJSX(source, facts, program).transform
    },
  }
}
