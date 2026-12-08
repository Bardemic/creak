import ts from 'typescript'
import { dirname, join } from 'node:path'
import { line, parse, walk, type Source } from './project.ts'

export interface Evidence {
  file: string
  line: number
  name: string
  kind: 'guard' | 'session' | 'query' | 'loader' | 'beforeLoad' | 'loaderDeps'
}
export interface RouteInfo {
  id: string
  path: string
  target: boolean
  file: string
  componentFile: string | null
  component: string | null
  parents: string[]
  dependencies: Evidence[]
}
function stringType(n: ts.TypeNode | undefined) {
  if (n && ts.isLiteralTypeNode(n) && ts.isStringLiteral(n.literal)) return n.literal.text
}
function typeName(n: ts.TypeNode | undefined) {
  if (n && ts.isTypeQueryNode(n)) return n.exprName.getText()
}

export function discoverRoutes(files: Source[]) {
  const trees = files.filter((s) => /(?:^|\/)routeTree\.gen\.ts$/.test(s.file))
  if (!trees.length) return { tree: null, routes: [] as RouteInfo[] }
  if (trees.length !== 1) throw new Error('Select one project with one generated route tree.')
  const tree = parse(trees[0]!)
  const sourceMap = new Map(files.map((s) => [s.file, s]))
  const parsed = new Map<string, ts.SourceFile>()
  function get(file: string) {
    if (!parsed.has(file)) parsed.set(file, parse(sourceMap.get(file)!))
    return parsed.get(file)!
  }
  function imports(f: ts.SourceFile) {
    const map = new Map<string, string>()
    for (const st of f.statements) {
      if (
        !ts.isImportDeclaration(st) ||
        !ts.isStringLiteral(st.moduleSpecifier) ||
        !st.moduleSpecifier.text.startsWith('.')
      )
        continue
      const base = join(dirname(f.fileName), st.moduleSpecifier.text)
      const target = [
        base,
        ...['.tsx', '.ts', '.jsx', '.js', '/index.tsx', '/index.ts'].map((ext) => base + ext),
      ].find((p) => sourceMap.has(p))
      if (!target) continue
      const clause = st.importClause
      if (clause?.name) map.set(clause.name.text, target)
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings))
        for (const e of clause.namedBindings.elements) map.set(e.name.text, target)
    }
    return map
  }
  const treeImports = imports(tree)
  const alias = new Map<string, string>()
  const targets = new Set<string>()
  const metadata = new Map<string, { id: string; path: string; parent: string }>()
  walk(tree, (n) => {
    if (ts.isVariableDeclaration(n) && n.initializer && ts.isCallExpression(n.initializer)) {
      let call: ts.Expression = n.initializer
      while (ts.isCallExpression(call) && ts.isPropertyAccessExpression(call.expression)) {
        call = call.expression.expression
      }
      if (ts.isIdentifier(call)) alias.set(n.name.getText(), call.text)
    }
    if (!ts.isInterfaceDeclaration(n)) return
    for (const member of n.members) {
      if (!ts.isPropertySignature(member) || !member.type) continue
      if (n.name.text === 'FileRoutesByFullPath') {
        const key = typeName(member.type)
        if (key) targets.add(key)
      }
      if (n.name.text !== 'FileRoutesByPath' || !ts.isTypeLiteralNode(member.type)) continue
      const fields = new Map(
        member.type.members.filter(ts.isPropertySignature).map((m) => [m.name.getText(), m.type]),
      )
      const key = typeName(fields.get('preLoaderRoute')),
        id = stringType(fields.get('id')),
        path = stringType(fields.get('fullPath')),
        parent = typeName(fields.get('parentRoute'))
      if (!key || id === undefined || path === undefined || !parent)
        throw new Error('Incomplete FileRoutesByPath entry: ' + member.name.getText())
      metadata.set(key, { id, path, parent })
    }
  })
  if (!metadata.size || !targets.size)
    throw new Error('The generated tree needs FileRoutesByPath and FileRoutesByFullPath metadata.')
  function routeImport(key: string) {
    const seen = new Set<string>()
    while (alias.has(key)) {
      if (seen.has(key)) throw new Error('Cyclic generated route alias: ' + key)
      seen.add(key)
      key = alias.get(key)!
    }
    return key
  }
  const targetImports = new Set([...targets].map(routeImport))

  const cache = new Map<
    string,
    {
      dependencies: Evidence[]
      components: string[]
      component: string | null
      componentFile: string | null
    }
  >()
  function inspect(file: string) {
    const cached = cache.get(file)
    if (cached) return cached
    const ast = get(file),
      links = imports(ast),
      dependencies: Evidence[] = [],
      components = new Set<string>()
    let component: string | null = null,
      componentFile: string | null = null
    const evidence = (n: ts.Node, kind: Evidence['kind'], name: string) =>
      dependencies.push({ file, line: line(n), kind, name })
    walk(ast, (n) => {
      if (
        (ts.isPropertyAssignment(n) || ts.isMethodDeclaration(n) || ts.isShorthandPropertyAssignment(n)) &&
        ts.isObjectLiteralExpression(n.parent) &&
        ts.isCallExpression(n.parent.parent) &&
        /create(?:LazyFileRoute|FileRoute|RootRoute(?:WithContext)?)/.test(
          n.parent.parent.expression.getText(),
        )
      ) {
        const key = n.name.getText()
        if (key === 'component' && ts.isPropertyAssignment(n)) {
          component = ts.isIdentifier(n.initializer) ? n.initializer.text : '(inline)'
          componentFile = links.get(component) ?? file
        }
        if (key === 'loader' || key === 'beforeLoad' || key === 'loaderDeps') evidence(n, key, n.getText())
      }
      if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
        const tag = n.tagName.getText()
        if (links.has(tag)) components.add(links.get(tag)!)
        if (/^(?:RequireAuth|ProtectedRoute|AuthGuard|AuthGate|VerifyEmailGate|RequireSession)$/.test(tag))
          evidence(n, 'guard', tag)
      }
      if (ts.isCallExpression(n)) {
        const name = n.expression.getText()
        if (/\b(?:useQuery|useSuspenseQuery|useInfiniteQuery|ensureQueryData|fetchQuery)$/.test(name))
          evidence(n, 'query', name)
        if (/\b(?:useSession|useAuth|useAccount|getSession|requireAuth)$/.test(name))
          evidence(n, 'session', name)
      }
    })
    if (componentFile && componentFile !== file) components.add(componentFile)
    const result = { dependencies, components: [...components], component, componentFile }
    cache.set(file, result)
    return result
  }
  const routes: RouteInfo[] = []
  for (const [key, m] of metadata) {
    const parents: string[] = []
    const file = treeImports.get(key)
    if (!file) throw new Error('Missing route import: ' + key)
    const chain = new Set<string>()
    let current: string | undefined = key
    while (current) {
      if (chain.has(current)) throw new Error('Cyclic route parent: ' + current)
      chain.add(current)
      const parent: string | undefined = metadata.get(current)?.parent
      current = parent && routeImport(parent)
      if (current) parents.push(metadata.get(current)?.id ?? '__root__')
    }
    const visited = new Set<string>(),
      dependencies: Evidence[] = []
    function visit(file: string) {
      if (visited.has(file)) return
      visited.add(file)
      const info = inspect(file)
      dependencies.push(...info.dependencies)
      for (const component of info.components) visit(component)
    }
    for (const k of chain) {
      const source = treeImports.get(k)
      if (!source) throw new Error('Missing parent import: ' + k)
      visit(source)
    }
    const lazyFile = file.replace(/(\.[jt]sx?)$/, '.lazy$1')
    const implementation = sourceMap.has(lazyFile) ? lazyFile : file
    visit(implementation)
    const info = inspect(implementation)
    routes.push({
      id: m.id,
      path: m.path,
      target: targetImports.has(key),
      parents,
      file,
      component: info.component,
      componentFile: info.componentFile,
      dependencies,
    })
  }
  return {
    tree: tree.fileName,
    routes: routes.sort((a, b) => a.path.localeCompare(b.path, 'en') || a.id.localeCompare(b.id, 'en')),
  }
}

export interface Fixture {
  name: string
  routes: '*' | readonly string[]
  auth: unknown
  queries: readonly { key: readonly unknown[]; data: unknown }[]
  params?: Record<string, Record<string, string>>
}
export function defineFixtures<T extends readonly Fixture[]>(fixtures: T): T {
  return fixtures
}
export interface Case {
  route: string
  path: string
  url: string
  fixture: string
  width: number
}

export function executionPlan(routes: RouteInfo[], fixtures: readonly Fixture[], widths: number[]) {
  const cases: Case[] = []
  const missingFixtures: string[] = []
  const names = new Set<string>()
  for (const f of fixtures) {
    if (!f.name || names.has(f.name)) throw new Error('Missing or duplicate fixture name: ' + f.name)
    names.add(f.name)
    if (f.routes !== '*')
      for (const p of f.routes) {
        if (!routes.some((r) => r.target && r.path === p)) throw new Error('Unknown fixture route: ' + p)
      }
  }
  for (const r of routes.filter((r) => r.target)) {
    const applicable = fixtures
      .filter((f) => f.routes === '*' || f.routes.includes(r.path))
      .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    if (!applicable.length) missingFixtures.push(r.path)
    for (const f of applicable) {
      const params = f.params?.[r.path] ?? {}
      const segments = r.path.split('/').map((segment) =>
        segment.replace(
          /\{(-?)\$(\w*)\}|\$(\w*)/g,
          (_, optional: string | undefined, wrapped: string | undefined, plain: string | undefined) => {
            const name = wrapped ?? plain
            const value = params[name || '_splat']
            if (value === undefined && optional === '-') return ''
            if (!value) throw new Error(`Missing parameter ${name || '_splat'} for ${r.path} in ${f.name}`)
            return name ? encodeURIComponent(value) : value.split('/').map(encodeURIComponent).join('/')
          },
        ),
      )
      const url = '/' + segments.filter(Boolean).join('/')
      for (const width of [...new Set(widths)].sort((a, b) => a - b))
        cases.push({ route: r.id, path: r.path, url, fixture: f.name, width })
    }
  }
  return { cases, missingFixtures }
}

// Each case owns its context. The adapter controls navigation, viewport size, and cleanup.
export async function executePlan<T>(
  cases: readonly Case[],
  fixtures: readonly Fixture[],
  open: (c: Case, fixture: Fixture) => Promise<{ verify(): Promise<T>; close(): Promise<void> }>,
) {
  const results: { scenario: Case; result: T }[] = []
  for (const scenario of cases) {
    const fixture = fixtures.find((f) => f.name === scenario.fixture)
    if (!fixture) throw new Error('Unknown fixture: ' + scenario.fixture)
    const instance = await open(scenario, fixture)
    try {
      results.push({ scenario, result: await instance.verify() })
    } finally {
      await instance.close()
    }
  }
  return results
}
