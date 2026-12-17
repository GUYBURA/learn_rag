// Enforces the mechanically checkable rules of AGENTS.md with the TypeScript compiler API.
// Run: pnpm lint

import { relative, resolve } from 'node:path'
import { SyntaxKind, type Node, type SourceFile } from 'typescript/unstable/ast'
import { computeLineStarts } from 'typescript/unstable/ast/scanner'
import { API } from 'typescript/unstable/sync'

type Facts = {
  file: string // repo-relative, forward slashes
  imports: { spec: string; pos: number }[]
  idents: { name: string; pos: number }[] // identifiers worth checking, wherever they appear
}

type Rule = {
  name: string
  applies: (file: string) => boolean
  check: (facts: Facts) => { pos: number; message: string }[]
}

const TIMERS = ['setTimeout', 'setInterval', 'requestAnimationFrame']
const WATCHED = new Set([...TIMERS, 'random', 'Date'])
const CLOCK_FILE = 'src/components/usePlayer.ts'
const UI_MODULES = /^(react|react-dom|react-router|motion)(\/|$)/

const under = (dir: string) => (file: string) => file.startsWith(dir)
const isTest = (file: string) => file.endsWith('.test.ts')

const rules: Rule[] = [
  {
    name: 'motion-import',
    applies: () => true,
    check: ({ imports }) =>
      imports
        .filter((i) => i.spec === 'framer-motion' || i.spec === 'motion')
        .map((i) => ({ pos: i.pos, message: `import motion from 'motion/react', not '${i.spec}'` })),
  },
  {
    name: 'engine-no-ui',
    applies: under('src/engine/'),
    check: ({ imports }) =>
      imports
        .filter((i) => UI_MODULES.test(i.spec))
        .map((i) => ({ pos: i.pos, message: `engine/ must not import '${i.spec}'` })),
  },
  {
    name: 'retrieval-pure',
    applies: (f) => under('src/retrieval/')(f) && !isTest(f),
    check: ({ imports, idents }) => [
      ...imports
        .filter((i) => !i.spec.startsWith('./'))
        .map((i) => ({ pos: i.pos, message: `retrieval/ is pure: it may import only its own modules, not '${i.spec}'` })),
      ...idents
        .filter((i) => i.name === 'Date' || i.name === 'random' || TIMERS.includes(i.name))
        .map((i) => ({ pos: i.pos, message: `retrieval/ is pure: '${i.name}' is not allowed` })),
    ],
  },
  {
    name: 'single-clock',
    applies: (f) => f !== CLOCK_FILE,
    check: ({ idents }) =>
      idents
        .filter((i) => TIMERS.includes(i.name))
        .map((i) => ({ pos: i.pos, message: `the player owns the only clock (${CLOCK_FILE}); '${i.name}' is not allowed here` })),
  },
  {
    name: 'deterministic',
    applies: (f) => !isTest(f),
    check: ({ idents }) =>
      idents
        .filter((i) => i.name === 'random')
        .map((i) => ({ pos: i.pos, message: 'Math.random breaks "same input, same trace"' })),
  },
  {
    name: 'scene-isolation',
    applies: under('src/scenes/'),
    check: ({ imports }) =>
      imports
        .filter((i) => /(^|\/)(pipelines|data)(\/|$)|engine\/player|^react-router/.test(i.spec))
        .map((i) => ({ pos: i.pos, message: `a scene receives only its payload; it must not import '${i.spec}'` })),
  },
]

function collect(sf: SourceFile, file: string): Facts {
  const facts: Facts = { file, imports: [], idents: [] }
  const visit = (node: Node): void => {
    const n = node as Node & { moduleSpecifier?: Node & { text?: string }; expression?: Node; arguments?: readonly (Node & { text?: string })[]; text?: string }
    if ((node.kind === SyntaxKind.ImportDeclaration || node.kind === SyntaxKind.ExportDeclaration) && n.moduleSpecifier?.text) {
      facts.imports.push({ spec: n.moduleSpecifier.text, pos: node.getStart(sf) })
    } else if (node.kind === SyntaxKind.CallExpression && n.expression?.kind === SyntaxKind.ImportKeyword && n.arguments?.[0]?.text) {
      facts.imports.push({ spec: n.arguments[0].text, pos: node.getStart(sf) })
    } else if (node.kind === SyntaxKind.Identifier && n.text && WATCHED.has(n.text)) {
      facts.idents.push({ name: n.text, pos: node.getStart(sf) })
    }
    node.forEachChild(visit)
  }
  sf.forEachChild(visit)
  return facts
}

function lineOf(text: string, pos: number): number {
  const starts = computeLineStarts(text)
  let line = 0
  while (line + 1 < starts.length && (starts[line + 1] as number) <= pos) line++
  return line + 1
}

const root = resolve(import.meta.dirname, '..')
const api = new API({ cwd: root })
let problems = 0
let checked = 0
try {
  const snapshot = api.updateSnapshot({ openProjects: [resolve(root, 'tsconfig.json')] })
  const project = snapshot.getProjects()[0]
  if (!project) throw new Error('tsconfig.json did not load')
  for (const fileName of project.program.getSourceFileNames()) {
    const file = relative(root, fileName).replaceAll('\\', '/')
    if (!file.startsWith('src/') || !/\.tsx?$/.test(file) || file.endsWith('.d.ts')) continue
    const sf = project.program.getSourceFile(fileName)
    if (!sf) throw new Error(`could not read ${file}`)
    checked++
    const facts = collect(sf, file)
    for (const rule of rules.filter((r) => r.applies(file))) {
      for (const p of rule.check(facts)) {
        problems++
        console.error(`${file}:${lineOf(sf.text, p.pos)}  ${p.message}  [${rule.name}]`)
      }
    }
  }
} finally {
  api.close()
}

if (checked === 0) {
  console.error('lint: no source files found under src/')
  process.exit(1)
}
console.log(`lint: ${checked} files, ${problems} problem${problems === 1 ? '' : 's'}`)
process.exit(problems ? 1 : 0)
