import { describe, expect, it } from 'vitest'
import { fixtures } from '../../data/fixtures'
import { MAX_AGENT_ROUNDS } from '../../data/types'
import { AGENTIC_STEP_IDS, agentic } from '../../pipelines/agentic'
import { CORRECTIVE_STEP_IDS, corrective } from '../../pipelines/corrective'
import { graph, GRAPH_STEP_IDS, LEVELS, MODES } from '../../pipelines/graph'
import { hybrid, HYBRID_STEP_IDS } from '../../pipelines/hybrid'
import { naive, NAIVE_STEP_IDS } from '../../pipelines/naive'
import { agenticContent } from './agentic'
import { correctiveContent } from './corrective'
import { countWords } from './explain'
import { GLOSSARY, glossSegments, type TermId } from './glossary'
import { graphContent, graphGlobalContent } from './graph'
import { hybridContent } from './hybrid'
import { naiveContent } from './naive'
import { QUESTION_LABELS } from './questions'

describe('Thai explanations', () => {
  it('cover every Naive step', () => {
    expect(Object.keys(naiveContent).sort()).toEqual([...NAIVE_STEP_IDS].sort())
  })

  it('cover every Hybrid step', () => {
    expect(Object.keys(hybridContent).sort()).toEqual([...HYBRID_STEP_IDS].sort())
  })

  it('cover every Corrective step', () => {
    expect(Object.keys(correctiveContent).sort()).toEqual([...CORRECTIVE_STEP_IDS].sort())
  })

  it('cover every Agentic step, naming the round in each round step', () => {
    expect(Object.keys(agenticContent).sort()).toEqual([...AGENTIC_STEP_IDS].sort())
    expect(agenticContent['i3-judge'].title).toMatch(/^รอบ 3: /)
  })

  it.each(AGENTIC_STEP_IDS)('agentic %s: what and why stay within 80 words', (id) => {
    const { what, why } = agenticContent[id]
    expect(countWords(`${what} ${why}`)).toBeLessThanOrEqual(80)
  })

  it('reads input and output from every real Agentic step payload, at every max iterations', () => {
    for (const q of fixtures.questions.keys()) {
      for (let maxIterations = 1; maxIterations <= MAX_AGENT_ROUNDS; maxIterations++) {
        for (const step of agentic.run(q, { maxIterations }, fixtures).steps) {
          const io = agenticContent[step.id as keyof typeof agenticContent].io(step.payload)
          expect(io.input.length).toBeGreaterThan(0)
          expect(io.output.length).toBeGreaterThan(0)
        }
      }
    }
  })

  it.each(CORRECTIVE_STEP_IDS)('corrective %s: what and why stay within 80 words', (id) => {
    const { what, why } = correctiveContent[id]
    expect(countWords(`${what} ${why}`)).toBeLessThanOrEqual(80)
  })

  it('reads input and output from every real Corrective step payload, on every branch', () => {
    for (const q of fixtures.questions.keys()) {
      for (const t of [corrective.defaultParams, { lower: 0, upper: 0.01 }, { lower: 0, upper: 0.99 }, { lower: 0.98, upper: 0.99 }]) {
        for (const step of corrective.run(q, t, fixtures).steps) {
          const io = correctiveContent[step.id as keyof typeof correctiveContent].io(step.payload)
          expect(io.input.length).toBeGreaterThan(0)
          expect(io.output.length).toBeGreaterThan(0)
        }
      }
    }
  })

  it.each(NAIVE_STEP_IDS)('naive %s: what and why stay within 80 words', (id) => {
    const { what, why } = naiveContent[id]
    expect(countWords(`${what} ${why}`)).toBeLessThanOrEqual(80)
  })

  it.each(HYBRID_STEP_IDS)('hybrid %s: what and why stay within 80 words', (id) => {
    const { what, why } = hybridContent[id]
    expect(countWords(`${what} ${why}`)).toBeLessThanOrEqual(80)
  })

  it('reads input and output from every real Hybrid step payload, rerank on and off', () => {
    for (const q of fixtures.questions.keys()) {
      for (const rerank of [false, true]) {
        for (const step of hybrid.run(q, { ...hybrid.defaultParams, rerank }, fixtures).steps) {
          const io = hybridContent[step.id as keyof typeof hybridContent].io(step.payload)
          expect(io.input.length).toBeGreaterThan(0)
          expect(io.output.length).toBeGreaterThan(0)
        }
      }
    }
  })

  const GRAPH_IDS = [...new Set(MODES.flatMap((mode) => GRAPH_STEP_IDS[mode]))]

  it('cover every Graph step of local and global search', () => {
    expect(Object.keys(graphContent).sort()).toEqual([...GRAPH_IDS].sort())
  })

  it.each(GRAPH_IDS)('graph %s: what and why stay within 80 words', (id) => {
    for (const content of [graphContent, graphGlobalContent]) {
      const { what, why } = content[id]
      expect(countWords(`${what} ${why}`)).toBeLessThanOrEqual(80)
    }
  })

  it('reads input and output from every real Graph step payload, in both modes at both levels', () => {
    for (const q of fixtures.questions.keys()) {
      for (const mode of MODES) {
        for (const level of LEVELS) {
          for (const step of graph.run(q, { mode, level }, fixtures).steps) {
            const io = (mode === 'global' ? graphGlobalContent : graphContent)[step.id as keyof typeof graphContent].io(step.payload)
            expect(io.input.length).toBeGreaterThan(0)
            expect(io.output.length).toBeGreaterThan(0)
          }
        }
      }
    }
  })

  it('counts Thai words, not characters or spaces', () => {
    expect(countWords('แปรงหลักติดขัด')).toBeGreaterThan(1)
    expect(countWords('top-k คือ')).toBeLessThan(5)
  })

  it('reads input and output from every real step payload', () => {
    for (const step of naive.run('themes', naive.defaultParams, fixtures).steps) {
      const io = naiveContent[step.id as keyof typeof naiveContent].io(step.payload)
      expect(io.input.length).toBeGreaterThan(0)
      expect(io.output.length).toBeGreaterThan(0)
    }
  })

  it('labels every question', () => {
    expect(Object.keys(QUESTION_LABELS).sort()).toEqual([...fixtures.questions.keys()].sort())
  })
})

describe('glossary', () => {
  const ids = Object.keys(GLOSSARY) as TermId[]
  const prose = [naiveContent, hybridContent, correctiveContent, agenticContent, graphContent].flatMap((c) => Object.values(c)).flatMap((e) => [e.what, e.why])
  const linked = (texts: readonly string[]) => new Set(glossSegments(texts).flat().flatMap((s) => (typeof s === 'string' ? [] : [s.termId])))

  it('every term is met, and so can be opened, in the explanations of a pipeline', () => {
    const found = new Set(prose.flatMap((text) => [...linked([text])]))
    expect(ids.filter((id) => !found.has(id))).toEqual([])
  })

  it('keeps each explanation short: a sentence or two', () => {
    for (const id of ids) expect(countWords(GLOSSARY[id].text), id).toBeLessThanOrEqual(45)
  })

  it('states the real vector size wherever it gives one', () => {
    const dims = fixtures.chunks.M[0]?.vector.length
    for (const id of ids) {
      for (const n of GLOSSARY[id].text.match(/\d+(?= (?:ตัวเลข|มิติ))/g) ?? []) if (n !== '2') expect(Number(n), id).toBe(dims)
    }
  })

  it('links the first appearance of each term only, prefers the longest spelling, and keeps every character', () => {
    const texts = ['cosine similarity ของ chunks กับ chunk', 'อีก chunk หนึ่ง และ top-k ไม่ใช่ top-kx หรือ xBM25']
    const segments = glossSegments(texts)
    expect(segments.map((s) => s.map((x) => (typeof x === 'string' ? x : x.text)).join(''))).toEqual(texts)
    expect(segments.flat().filter((x) => typeof x !== 'string')).toEqual([
      { termId: 'cosine', text: 'cosine similarity' },
      { termId: 'chunk', text: 'chunks' },
      { termId: 'topK', text: 'top-k' },
    ])
  })
})
