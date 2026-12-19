import { describe, expect, it } from 'vitest'
import { UnknownQueryError, fixtures, getQuery } from '../../data/fixtures'
import type { Chunk, ChunkSize, DocId, QueryId, Span } from '../../data/types'
import type { PayloadKind, PayloadOf, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { chooseAnswer, CONTEXT_CHUNKS, inContext } from '../generate'
import { NAIVE_STEP_IDS, naive } from '.'

function payload<K extends PayloadKind>(trace: Trace, stepId: string, kind: K): PayloadOf<K> {
  const p = trace.steps.find((s) => s.id === stepId)?.payload
  if (p?.kind !== kind) throw new Error(`step ${stepId} has no ${kind} payload`)
  return p as PayloadOf<K>
}

const run = (q: string, chunkSize: ChunkSize = 'M', topK = naive.defaultParams.topK) => naive.run(q, { chunkSize, topK }, fixtures)
const answerText = (trace: Trace) => payload(trace, 'generate', 'answer').tokens.join('')
function scripted(id: string) {
  const answer = [...fixtures.answers.values()].flat().find((a) => a.id === id)
  if (!answer) throw new Error(`no answer ${id}`)
  return answer
}

describe('naive run()', () => {
  it('is pure: the same input gives the same trace', () => {
    for (const q of fixtures.questions.keys()) {
      expect(JSON.stringify(run(q, 'S', 5))).toBe(JSON.stringify(run(q, 'S', 5)))
    }
  })

  it('has the same step ids for every question and every param, so a param change keeps the step', () => {
    for (const q of fixtures.questions.keys()) {
      for (const size of ['S', 'M', 'L'] as const) {
        expect(run(q, size, 1).steps.map((s) => s.id)).toEqual([...NAIVE_STEP_IDS])
      }
    }
    const nodes = new Set(naive.flow.nodes.map((n) => n.id))
    expect(run('battery').steps.every((s) => nodes.has(s.nodeId))).toBe(true)
  })

  it('labels where each step comes from', () => {
    const provenance = Object.fromEntries(run('battery').steps.map((s) => [s.id, s.provenance]))
    expect(provenance).toEqual({
      load: 'scripted',
      chunk: 'precomputed',
      embed: 'precomputed',
      store: 'precomputed',
      'embed-query': 'precomputed',
      score: 'live',
      'top-k': 'live',
      prompt: 'live',
      generate: 'scripted',
      triad: 'live',
    })
  })

  it('scores every chunk of the chosen size with the real cosine, best first', () => {
    const trace = run('error-code', 'L')
    const rows = payload(trace, 'score', 'ranking').rows
    const q = getQuery(fixtures, 'error-code')
    expect(rows).toHaveLength(fixtures.chunks.L.length)
    for (const row of rows) {
      const chunk = fixtures.chunks.L.find((c) => c.id === row.id) as Chunk
      expect(row.score).toBe(cosine(q.vector, chunk.vector))
    }
    expect(rows.map((r) => r.rank)).toEqual(rows.map((_, i) => i + 1))
    expect([...rows].sort((a, b) => b.score - a.score).map((r) => r.id)).toEqual(rows.map((r) => r.id))
    expect(payload(trace, 'score', 'ranking').cut).toBeNull()
    expect(payload(trace, 'top-k', 'ranking').cut).toEqual({ k: CONTEXT_CHUNKS, param: 'top-k', to: 'llm' })
  })

  it('puts exactly the top-k chunks, in rank order and in full, into the prompt', () => {
    const trace = run('multi-hop', 'M', 5)
    const ranked = payload(trace, 'top-k', 'ranking').rows.slice(0, 5)
    const parts = payload(trace, 'prompt', 'prompt').parts
    const chunks = parts.filter((p) => p.kind === 'chunk')
    expect(chunks.map((p) => p.id)).toEqual(ranked.map((r) => r.id))
    expect(chunks.map((p) => p.text)).toEqual(ranked.map((r) => r.text))
    expect(parts.at(-1)).toEqual({ kind: 'question', text: getQuery(fixtures, 'multi-hop').text })
  })

  it('throws for a query without a fixture, and for params outside the controls', () => {
    expect(() => naive.run('no-such-question', naive.defaultParams, fixtures)).toThrow(UnknownQueryError)
    expect(() => naive.run('battery', { chunkSize: 'M', topK: 0 }, fixtures)).toThrow()
    expect(() => naive.run('battery', { chunkSize: 'M', topK: 9 }, fixtures)).toThrow()
    expect(() => naive.run('battery', { chunkSize: 'XL' as ChunkSize, topK: 3 }, fixtures)).toThrow()
  })

  it('lasts long enough for the typing reveal of the answer', () => {
    const generate = run('themes', 'L', 8).steps.find((s) => s.id === 'generate')
    expect(generate?.durationMs).toBeGreaterThan(payload(run('themes', 'L', 8), 'generate', 'answer').tokens.length * 80)
  })
})

describe('naive answers come from the evidence in the context', () => {
  // [question, chunk size, top-k, expected scripted answer]
  const table: [string, ChunkSize, number, string][] = [
    ['battery', 'M', 1, 'battery-all-modes'],
    ['battery', 'M', 2, 'battery-all-modes'],
    ['battery', 'M', 3, 'battery-all-modes'],
    ['battery', 'M', 8, 'battery-all-modes'],
    ['battery', 'S', 3, 'battery-fallback'], // small chunks cut the answer sentence away from the question's words
    ['battery', 'S', 8, 'battery-high-power-only'],
    ['error-code', 'M', 1, 'error-code-fallback'],
    ['error-code', 'M', 2, 'error-code-e24-confusion'],
    ['error-code', 'M', 3, 'error-code-e42'],
    ['error-code', 'M', 8, 'error-code-e42'],
    ['not-in-corpus', 'M', 1, 'not-in-corpus-every-model'],
    ['not-in-corpus', 'M', 2, 'not-in-corpus-models'],
    ['not-in-corpus', 'M', 3, 'not-in-corpus-models'],
    ['not-in-corpus', 'M', 8, 'not-in-corpus-models'],
    ['multi-hop', 'M', 1, 'multi-hop-half'],
    ['multi-hop', 'M', 3, 'multi-hop-half'],
    ['multi-hop', 'M', 8, 'multi-hop-half'],
    ['multi-hop', 'L', 8, 'multi-hop-half'], // the supplier register never ranks near a question about FJ-700's battery
    ['themes', 'M', 1, 'themes-one-ticket'],
    ['themes', 'M', 2, 'themes-hair-and-app'],
    ['themes', 'M', 3, 'themes-hair-and-app'],
    ['themes', 'M', 8, 'themes-hair-and-app'],
    ['themes', 'L', 8, 'themes-all-months'],
  ]

  it.each(table)('%s, size %s, top-%i answers with %s', (q, size, k, id) => {
    const trace = run(q, size, k)
    const expected = scripted(id)
    expect(answerText(trace)).toBe(expected.text)
    expect(payload(trace, 'generate', 'answer').verdict).toBe(expected.verdict)
    expect(payload(trace, 'generate', 'answer').basis.every((b) => b.inContext)).toBe(true)
  })

  it('never gives a better answer with fewer chunks', () => {
    const order = (q: string) => (fixtures.answers.get(q as QueryId) ?? []).map((a) => a.text)
    for (const q of fixtures.questions.keys()) {
      for (const size of ['S', 'M', 'L'] as const) {
        const ranks = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => order(q).indexOf(answerText(run(q, size, k))))
        expect(ranks).toEqual([...ranks].sort((a, b) => b - a))
      }
    }
  })

  it('reports which gold evidence reached the LLM', () => {
    const gold = payload(run('multi-hop'), 'generate', 'answer').gold
    expect(gold.map((g) => g.inContext)).toEqual([true, false])
    expect(payload(run('not-in-corpus'), 'generate', 'answer').gold).toEqual([])
  })
})

describe('inContext', () => {
  const chunk = (docId: string, start: number, end: number) => ({ docId: docId as DocId, start, end }) as Chunk
  const span = (docId: string, start: number, end: number): Span => ({ docId: docId as DocId, start, end, quote: '' })

  it('accepts a span inside one chunk', () => {
    expect(inContext(span('a', 10, 20), [chunk('a', 0, 30)])).toBe(true)
  })

  it('accepts a span that neighbouring chunks hold together', () => {
    expect(inContext(span('a', 10, 50), [chunk('a', 40, 80), chunk('a', 0, 45)])).toBe(true)
  })

  it('rejects a span with a gap, a part outside, or in another document', () => {
    expect(inContext(span('a', 10, 50), [chunk('a', 0, 30), chunk('a', 31, 80)])).toBe(false)
    expect(inContext(span('a', 10, 50), [chunk('a', 0, 49)])).toBe(false)
    expect(inContext(span('a', 10, 20), [chunk('b', 0, 30)])).toBe(false)
  })

  it('picks the first answer whose evidence is all present, else the fallback', () => {
    const answers = [...(fixtures.answers.get('multi-hop' as QueryId) ?? [])]
    expect(chooseAnswer(answers, []).id).toBe('multi-hop-fallback')
  })
})
