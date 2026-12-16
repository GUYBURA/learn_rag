import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { motion } from 'motion/react'
import { Fragment, isValidElement, type ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import fixturesJson from '../data/generated/fixtures.json'
import { withThaiBreaks } from './breaks'
import { knownRuns, THAI_RUN, thaiPieces } from './words'

const SRC = join(import.meta.dirname, '..')

// The same files tools/src/rag_tools/thai_lines.py scans: Thai copy in code and the hand-written data.
function siteTexts(): string[] {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((f) => relative(SRC, join(SRC, f)).replaceAll('\\', '/'))
    .filter((f) => /\.(ts|tsx|json)$/.test(f) && !f.endsWith('.test.ts') && !f.startsWith('data/generated/'))
  const strings: string[] = []
  const collect = (v: unknown): void => {
    if (typeof v === 'string') strings.push(v)
    else if (Array.isArray(v)) v.forEach(collect)
    else if (typeof v === 'object' && v !== null) Object.values(v).forEach(collect)
  }
  collect(fixturesJson)
  return [...files.map((f) => readFileSync(join(SRC, f), 'utf8')), ...strings]
}

type Props = { className?: string; children?: unknown }
const children = (type: unknown, text: unknown) => (withThaiBreaks(type, { children: text }) as Props).children
// A rendered tree as text: [word] for a word span, | for <wbr>, <…> for any other element.
const shape = (node: unknown): string => {
  if (Array.isArray(node)) return node.map(shape).join('')
  if (!isValidElement(node)) return String(node)
  const el = node as ReactElement<Props>
  if (el.type === 'wbr') return '|'
  return el.props.className === 'thai-word' ? `[${shape(el.props.children)}]` : `<${shape(el.props.children)}>`
}

describe('Thai line breaks', () => {
  it('keep newmm words whole where Chrome would split them: นำมา|บวก, not มาบ|วก', () => {
    expect(thaiPieces('แล้วนำมาบวกกัน เช่น')).toEqual([['แล้ว', 'นำมา', 'บวก', 'กัน'], ' ', ['เช่น']])
    expect(thaiPieces('ได้ 1/(k + อันดับ)')).toEqual([['ได้'], ' 1/(k + ', ['อันดับ'], ')'])
    expect(thaiPieces('RRF k = 60')).toEqual(['RRF k = 60'])
  })

  it('know the words of every Thai run in the source and the fixtures, and of nothing else', () => {
    const runs = new Set(siteTexts().flatMap((t) => t.match(THAI_RUN) ?? []))
    const missing = [...runs].filter((r) => !knownRuns().has(r))
    const stale = [...knownRuns()].filter((r) => !runs.has(r))
    expect({ missing, stale }, 'src/data/generated/thai-words.json is stale; run `uv run --project tools build-thai-words`').toEqual({
      missing: [],
      stale: [],
    })
  })

  it('say so loudly, and leave the text as it is, for Thai text without words', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(thaiPieces('ฮฮฮฮ ok')).toEqual(['ฮฮฮฮ', ' ok'])
    expect(error).toHaveBeenCalledWith(expect.stringContaining('build-thai-words'))
    error.mockRestore()
  })

  it('render each word as one nowrap span with a <wbr> between the words of a run', () => {
    expect(shape(children('p', 'แล้วนำมาบวกกัน k'))).toBe('<[แล้ว]|[นำมา]|[บวก]|[กัน] k>')
  })

  it('keep adjacent text as one inline span, so a flex container still sees one item', () => {
    expect(shape(children('p', [12, ' ตัวอักษร', { type: 'b' }, 'chunk']))).toBe('<12 [ตัวอักษร]>[object Object]chunk')
  })

  it('reach text in nested arrays, fragments, and motion components', () => {
    expect(shape(children('p', ['ใช้ ', ['อันดับ']]))).toBe('<[ใช้] ><[อันดับ]>')
    expect(shape(children(Fragment, 'อันดับ'))).toBe('<[อันดับ]>')
    expect(shape(children(motion.span, 'อันดับ'))).toBe('<[อันดับ]>')
  })

  it('leave alone text that is not laid out in HTML lines, components, and text without Thai', () => {
    for (const type of ['text', 'title', 'option']) expect(children(type, 'คำถาม')).toBe('คำถาม')
    const component = () => null
    expect(children(component, 'คำถาม')).toBe('คำถาม')
    const props = { children: ['chunk ', 42] }
    expect(withThaiBreaks('span', props)).toBe(props)
  })
})
