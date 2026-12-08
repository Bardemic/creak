import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

export interface Source {
  file: string
  text: string
}

const excluded = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'out',
  'test-results',
  'playwright-report',
])

export function sources(root: string): Source[] {
  const result: Source[] = []
  function visit(dir: string) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (entry.name.startsWith('.') || excluded.has(entry.name)) continue
      const file = join(dir, entry.name)
      if (entry.isDirectory()) visit(file)
      else if (entry.isFile() && /\.(?:[jt]sx?|css)$/.test(file) && !file.endsWith('.d.ts')) {
        result.push({ file, text: readFileSync(join(root, file), 'utf8') })
      }
    }
  }
  visit('')
  return result.sort((a, b) => a.file.localeCompare(b.file, 'en'))
}

export function parse({ file, text }: Source) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
}

export function walk(node: ts.Node, fn: (node: ts.Node) => void) {
  fn(node)
  ts.forEachChild(node, (child) => walk(child, fn))
}

export function line(node: ts.Node) {
  return node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1
}

export interface Finding {
  code: string
  file: string
  line: number
  subject: string
  symptom: string
  cause: string
  tradeoffs: string[]
}

export function describe(f: Finding) {
  return [
    `${f.file}:${f.line} [${f.code}] ${f.subject}`,
    `  Symptom — ${f.symptom}`,
    `  Structural cause — ${f.cause}`,
    `  Design trade-offs — ${f.tradeoffs.join(' ')}`,
  ].join('\n')
}

// Only report spare space when the browser measured both clipping and free row width.
export function measuredTruncation(
  file: string,
  line: number,
  subject: string,
  box: { scrollWidth: number; clientWidth: number; freeRowWidth: number; teaser: boolean },
): Finding | undefined {
  if (box.teaser || box.scrollWidth <= box.clientWidth || box.freeRowWidth < 1) return
  return {
    code: 'unused-row-width',
    file,
    line,
    subject,
    symptom: 'The row cuts off text while space remains.',
    cause: `The text box has ${box.clientWidth}px. The row has ${box.freeRowWidth}px of free space.`,
    tradeoffs: [
      'Widen the text column to show more content.',
      'Keep aligned columns and provide the full value on focus or activation.',
    ],
  }
}
