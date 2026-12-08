import { existsSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { analyzeCSS, bindingWrapFindings, controlSizeFindings } from './css-analyzer.ts'
import { analyzeJSX, jsxProgram } from './ast-jsx.ts'
import { analyzeTailwind } from './tailwind-analyzer.ts'
import { discoverRoutes, executionPlan, type Fixture } from './router-discovery.ts'
import { describe, sources, type Finding } from './project.ts'

export type ProjectAnalysisReport = Awaited<ReturnType<typeof analyzeProject>>

function mergeBreakpoints(
  a: { width: number; frequency: number }[],
  b: { width: number; frequency: number }[],
) {
  const counts = new Map<number, number>()
  for (const bp of [...a, ...b]) {
    counts.set(bp.width, (counts.get(bp.width) ?? 0) + bp.frequency)
  }
  return [...counts]
    .map(([width, frequency]) => ({ width, frequency }))
    .sort((x, y) => y.frequency - x.frequency || x.width - y.width)
}

function dedupeFindings(list: Finding[]): Finding[] {
  const seen = new Set<string>()
  const out: Finding[] = []
  for (const f of list) {
    const key = `${f.code}|${f.file}|${f.line}|${f.subject}|${f.cause}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(f)
  }
  return out
}

export async function analyzeProject(project: string, manifest?: string) {
  const root = resolve(project),
    files = sources(root)
  const cssClasses = analyzeCSS(files).classes
  const program = jsxProgram(files)
  const jsx = files
    .filter((s) => /\.[jt]sx$/.test(s.file))
    .map((s) => {
      const { slots, elements, findings, identifiers } = analyzeJSX(s, cssClasses, program)
      return { file: s.file, slots, elements, findings, identifiers }
    })
  const allElements = jsx.flatMap((s) => s.elements)
  const css = analyzeCSS(files, { elements: allElements })
  const tailwind = analyzeTailwind(files)

  css.breakpoints = mergeBreakpoints(css.breakpoints, tailwind.breakpoints)
  css.viewports = [...new Set([...css.viewports, ...tailwind.viewports])].sort((a, b) => a - b)

  css.findings.push(
    ...bindingWrapFindings(
      css.wrapRules,
      jsx.flatMap((s) => s.identifiers),
    ),
  )
  css.findings.push(
    ...controlSizeFindings(css.sizedClasses, allElements),
  )
  const router = discoverRoutes(files)
  const fixturePath = manifest ? resolve(manifest) : join(root, 'creak.fixtures.ts')
  const configured = manifest !== undefined || existsSync(fixturePath)
  const fixtures: readonly Fixture[] = configured
    ? (await import(pathToFileURL(fixturePath).href)).default
    : []
  if (!Array.isArray(fixtures)) throw new Error('Export the fixture array as the default export.')
  const plan = executionPlan(router.routes, fixtures, css.viewports)
  const findings = dedupeFindings([
    ...jsx.flatMap((s) => s.findings),
    ...tailwind.findings,
    ...css.findings,
  ])
  return {
    project: root,
    jsx,
    css,
    tailwind,
    router,
    fixtureFile: configured ? fixturePath : null,
    plan,
    findings,
    summary: {
      jsxFiles: jsx.length,
      cssFiles: files.filter((s) => s.file.endsWith('.css')).length,
      dynamicStressSlots: jsx.flatMap((s) => s.slots).filter((s) => s.stress).length,
      hiddenButtons: allElements.filter((e) => e.tag === 'button' && e.hidden).length,
      routes: router.routes.filter((r) => r.target).length,
      viewports: css.viewports.length,
      plannedCases: plan.cases.length,
      findings: findings.length,
    },
  }
}

export function humanReport(report: ProjectAnalysisReport) {
  const s = report.summary
  return [
    `creak analyze ${report.project}`,
    `${s.jsxFiles} JSX files, ${s.cssFiles} CSS files, ${s.dynamicStressSlots} dynamic stress slots, ${s.hiddenButtons} hidden buttons.`,
    `${s.routes} routes, ${s.viewports} shape-transition viewports, ${s.plannedCases} planned cases. ${report.plan.missingFixtures.length} routes need fixtures.`,
    `Widths (px) — ${report.css.viewports.join(', ')}`,
    `${s.findings} source findings.`,
    ...report.findings.map(describe),
  ].join('\n')
}

if (import.meta.main) {
  const [command, project, ...options] = process.argv.slice(2)
  try {
    if (command !== 'analyze' || !project)
      throw new Error('Usage: bun src/cli.ts analyze <projectDir> [--fixtures file] [--json|--human]')
    let format = 'both',
      manifest: string | undefined
    for (let i = 0; i < options.length; i++) {
      const opt = options[i]
      if (opt === '--fixtures' && options[i + 1]) manifest = options[++i]
      else if (opt === '--json' || opt === '--human') format = opt.slice(2)
      else throw new Error('Unknown or incomplete option: ' + (opt ?? ''))
    }
    const result = await analyzeProject(project, manifest)
    if (format !== 'human') console.log(JSON.stringify(result))
    if (format !== 'json') console.error(humanReport(result))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
