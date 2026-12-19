import { describe, expect, it } from 'vitest'
import { UnknownQueryError, fixtures, getQuery, getRerankScores } from '../../data/fixtures'
import type { Chunk, ChunkId, QueryId } from '../../data/types'
import type { PayloadKind, PayloadOf, Trace } from '../../engine/types'
import { bm25Scores, buildBm25Index } from '../../retrieval/bm25'
import { cosine } from '../../retrieval/cosine'
import { naive } from '../naive'
import { CONTEXT_CHUNKS } from '../generate'
import { HYBRID_STEP_IDS, hybrid, PER_RETRIEVER_RANGE, RRF_K_RANGE, type HybridParams } from '.'

function payload<K extends PayloadKind>(trace: Trace, stepId: string, kind: K): PayloadOf<K> {
  const p = trace.steps.find((s) => s.id === stepId)?.payload
  if (p?.kind !== kind) throw new Error(`step ${stepId} has no ${kind} payload`)
  return p as PayloadOf<K>
}

const run = (q: string, params: Partial<HybridParams> = {}) => hybrid.run(q, { ...hybrid.defaultParams, ...params }, fixtures)
const chunks = fixtures.chunks.M
const byId = new Map(chunks.map((c) => [c.id as string, c]))
const answerText = (trace: Trace) => payload(trace, 'generate', 'answer').tokens.join('')
function scripted(id: string) {
  const answer = [...fixtures.answers.values()].flat().find((a) => a.id === id)
  if (!answer) throw new Error(`no answer ${id}`)
  return answer
}

describe('hybrid run()', () => {
  it('defaults to rerank off, RRF k = 60, and sends the LLM as many chunks as Naive does: 2', () => {
    expect(hybrid.defaultParams).toEqual({ perRetriever: 5, rrfK: 60, rerank: false })
    expect(CONTEXT_CHUNKS).toBe(2)
    expect(naive.defaultParams.topK).toBe(CONTEXT_CHUNKS)
    expect(payload(run('battery'), 'prompt', 'prompt').parts.filter((p) => p.kind === 'chunk')).toHaveLength(CONTEXT_CHUNKS)
  })

  it('is pure: the same input gives the same trace', () => {
    for (const q of fixtures.questions.keys()) {
      for (const rerank of [false, true]) {
        expect(JSON.stringify(run(q, { perRetriever: 7, rrfK: 20, rerank }))).toBe(JSON.stringify(run(q, { perRetriever: 7, rrfK: 20, rerank })))
      }
    }
  })

  it('has the same step ids for every question and every param, so a param change keeps the step', () => {
    for (const q of fixtures.questions.keys()) {
      for (const params of [{ rerank: true }, { rerank: false, perRetriever: 3, rrfK: 1 }, { perRetriever: 10, rrfK: 100 }]) {
        expect(run(q, params).steps.map((s) => s.id)).toEqual([...HYBRID_STEP_IDS])
      }
    }
    const nodes = new Set(hybrid.flow.nodes.map((n) => n.id))
    expect(run('battery').steps.every((s) => nodes.has(s.nodeId))).toBe(true)
  })

  it('labels where each step comes from, and the rerank step by whether it runs', () => {
    const provenance = (rerank: boolean) => Object.fromEntries(run('battery', { rerank }).steps.map((s) => [s.id, s.provenance]))
    expect(provenance(true)).toEqual({
      tokenize: 'precomputed',
      embed: 'precomputed',
      bm25: 'live',
      dense: 'live',
      'fuse-rrf': 'live',
      rerank: 'precomputed',
      'top-k': 'live',
      prompt: 'live',
      generate: 'scripted',
      triad: 'live',
    })
    expect(provenance(false).rerank).toBe('live')
  })

  it('scores BM25 over the tokens tools/ produced, lists only chunks that match a term, and cuts at top-n', () => {
    const trace = run('error-code', { perRetriever: 4 })
    const bm25 = payload(trace, 'bm25', 'ranking')
    const query = getQuery(fixtures, 'error-code')
    const scores = bm25Scores(
      buildBm25Index(chunks.map((c) => c.tokens)),
      query.tokens,
    )
    expect(bm25.lexical?.terms.map((t) => t.text)).toEqual([...new Set(query.tokens)])
    expect(bm25.lexical?.terms.find((t) => t.text === 'E-42')?.code).toBe(true)
    expect(bm25.rows.length + (bm25.lexical?.unmatched ?? 0)).toBe(chunks.length)
    for (const row of bm25.rows) {
      expect(row.score).toBe(scores[chunks.findIndex((c) => c.id === row.id)])
      expect(row.score).toBeGreaterThan(0)
      expect(row.matched?.length).toBeGreaterThan(0)
      expect(row.matched?.every((t) => byId.get(row.id)?.tokens.includes(t))).toBe(true)
    }
    expect(bm25.rows.map((r) => r.rank)).toEqual(bm25.rows.map((_, i) => i + 1))
    expect(bm25.cut).toEqual({ k: 4, param: 'top-n', to: 'fusion' })
  })

  it('scores dense with the real cosine over every chunk', () => {
    const dense = payload(run('battery'), 'dense', 'ranking')
    const q = getQuery(fixtures, 'battery')
    expect(dense.rows).toHaveLength(chunks.length)
    for (const row of dense.rows) expect(row.score).toBe(cosine(q.vector, (byId.get(row.id) as Chunk).vector))
  })

  it('fuses the two top-n lists with RRF: every score is the sum of 1/(k + rank) over the lists that hold the chunk', () => {
    for (const rrfK of [1, 60, 100]) {
      const trace = run('multi-hop', { perRetriever: 6, rrfK })
      const fusion = payload(trace, 'fuse-rrf', 'fusion')
      const [sparse, dense] = [payload(trace, 'bm25', 'ranking'), payload(trace, 'dense', 'ranking')]
      expect(fusion.k).toBe(rrfK)
      expect(fusion.lists.map((l) => l.rows.map((r) => r.id))).toEqual([sparse.rows.slice(0, 6).map((r) => r.id), dense.rows.slice(0, 6).map((r) => r.id)])
      for (const row of fusion.rows) {
        fusion.lists.forEach((list, l) => {
          const at = list.rows.findIndex((r) => r.id === row.id)
          expect(row.ranks[l]).toBe(at === -1 ? null : at + 1)
        })
        const expected = row.ranks.reduce<number>((s, r) => (r === null ? s : s + 1 / (rrfK + r)), 0)
        expect(row.score).toBeCloseTo(expected, 12)
      }
      expect(fusion.rows.map((r) => r.score)).toEqual([...fusion.rows.map((r) => r.score)].sort((a, b) => b - a))
      expect(new Set(fusion.rows.map((r) => r.id)).size).toBe(fusion.rows.length)
    }
  })

  it('shows chunks found by only one retriever, and by both', () => {
    const rows = payload(run('error-code'), 'fuse-rrf', 'fusion').rows
    expect(rows.some((r) => r.ranks[0] === null)).toBe(true)
    expect(rows.some((r) => r.ranks[1] === null)).toBe(true)
    expect(rows.some((r) => r.ranks.every((x) => x !== null))).toBe(true)
  })

  it('reranks the fused list with the precomputed reranker scores when on, and passes it through when off', () => {
    const on = run('error-code', { rerank: true })
    const fused = payload(on, 'fuse-rrf', 'fusion').rows
    const reranked = payload(on, 'rerank', 'ranking')
    const scores = getRerankScores(fixtures, 'error-code')
    expect(reranked.reorder).toEqual({ by: fixtures.rerankerModel, from: 'RRF', on: true })
    expect(new Set(reranked.rows.map((r) => r.id))).toEqual(new Set(fused.map((r) => r.id)))
    for (const row of reranked.rows) {
      expect(row.score).toBe(scores.get(row.id as ChunkId))
      expect(row.before).toBe(fused.find((f) => f.id === row.id)?.rank)
    }
    expect(reranked.rows.map((r) => r.score)).toEqual([...reranked.rows.map((r) => r.score)].sort((a, b) => b - a))

    const off = run('error-code', { rerank: false })
    const passed = payload(off, 'rerank', 'ranking')
    expect(passed.reorder?.on).toBe(false)
    expect(passed.rows.map((r) => [r.id, r.score])).toEqual(payload(off, 'fuse-rrf', 'fusion').rows.map((r) => [r.id, r.score]))
    expect(passed.rows.every((r) => r.before === undefined)).toBe(true)
  })

  it(`puts exactly the first ${CONTEXT_CHUNKS} chunks of the final list, in order and in full, into the prompt`, () => {
    for (const rerank of [false, true]) {
      const trace = run('themes', { rerank, perRetriever: 8 })
      const final = payload(trace, 'top-k', 'ranking')
      expect(final.cut).toEqual({ k: CONTEXT_CHUNKS, param: 'top-k', to: 'llm' })
      expect(final.rows.map((r) => r.id)).toEqual(payload(trace, 'rerank', 'ranking').rows.map((r) => r.id))
      const parts = payload(trace, 'prompt', 'prompt').parts.filter((p) => p.kind === 'chunk')
      expect(parts.map((p) => p.id)).toEqual(final.rows.slice(0, CONTEXT_CHUNKS).map((r) => r.id))
      expect(parts.map((p) => p.text)).toEqual(final.rows.slice(0, CONTEXT_CHUNKS).map((r) => r.text))
    }
  })

  it('throws for a query without a fixture, and for params outside the controls', () => {
    expect(() => run('no-such-question')).toThrow(UnknownQueryError)
    expect(() => run('battery', { perRetriever: PER_RETRIEVER_RANGE.min - 1 })).toThrow()
    expect(() => run('battery', { perRetriever: PER_RETRIEVER_RANGE.max + 1 })).toThrow()
    expect(() => run('battery', { rrfK: RRF_K_RANGE.min - 1 })).toThrow()
    expect(() => run('battery', { rrfK: 2.5 })).toThrow()
  })

  it('lasts long enough for the typing reveal of the answer and the formula reveal of the merge', () => {
    const trace = run('themes', { perRetriever: 10 })
    expect(trace.steps.find((s) => s.id === 'generate')?.durationMs).toBeGreaterThan(payload(trace, 'generate', 'answer').tokens.length * 80)
    const fuse = trace.steps.find((s) => s.id === 'fuse-rrf')
    expect(fuse?.durationMs).toBeGreaterThan((0.5 + payload(trace, 'fuse-rrf', 'fusion').rows.length * 0.2) * 1000)
  })
})

describe('hybrid answers come from the evidence in the context', () => {
  // [question, results per retriever, RRF k, rerank, expected scripted answer]
  const table: [string, number, number, boolean, string][] = [
    ['battery', 5, 60, false, 'battery-all-modes'],
    ['battery', 5, 60, true, 'battery-all-modes'],
    ['error-code', 5, 60, false, 'error-code-e42'],
    ['error-code', 5, 60, true, 'error-code-e24-confusion'], // demoted to #3 by the reranker, past the 2-chunk cut
    ['error-code', 3, 60, true, 'error-code-e42'], // top-n 3: the February ticket the reranker prefers is not a candidate
    ['not-in-corpus', 5, 60, false, 'not-in-corpus-models'],
    ['not-in-corpus', 5, 60, true, 'not-in-corpus-models'],
    ['multi-hop', 5, 60, false, 'multi-hop-half'],
    ['multi-hop', 5, 60, true, 'multi-hop-half'], // the reranker scores the supplier chunk low
    ['multi-hop', 10, 1, false, 'multi-hop-half'], // even a tiny k: BM25 ranks the supplier chunk only 4th
    ['themes', 5, 60, false, 'themes-january'],
    ['themes', 5, 60, true, 'themes-connection-wins'], // the reranker brings in a March ticket with a second connection problem
  ]

  it.each(table)('%s, top-n %i, k %i, rerank %s answers with %s', (q, perRetriever, rrfK, rerank, id) => {
    const trace = run(q, { perRetriever, rrfK, rerank })
    const expected = scripted(id)
    const answer = payload(trace, 'generate', 'answer')
    expect(answerText(trace)).toBe(expected.text)
    expect(answer.verdict).toBe(expected.verdict)
    expect(answer.basis.every((b) => b.inContext)).toBe(true)
  })

  // Each Hybrid note in answers.json states facts about the rankings; these hold for every param value.
  it('keeps the facts the Hybrid notes state true on the real data', () => {
    const chunkOf = (q: string, i: number) => {
      const span = fixtures.questions.get(q as QueryId)?.gold[i]
      return chunks.find((c) => span && c.docId === span.docId && c.start <= span.start && span.end <= c.end) as Chunk
    }
    const rankIn = (trace: Trace, step: 'bm25' | 'dense', id: string) => payload(trace, step, 'ranking').rows.find((r) => r.id === id)
    const maxN = PER_RETRIEVER_RANGE.max

    // battery: both retrievers find the answer chunk; BM25 through FJ-500 and เต็ม
    const battery = run('battery')
    const batteryGold = chunkOf('battery', 0).id
    expect(rankIn(battery, 'bm25', batteryGold)?.rank).toBeLessThanOrEqual(PER_RETRIEVER_RANGE.min)
    expect(rankIn(battery, 'dense', batteryGold)?.rank).toBeLessThanOrEqual(PER_RETRIEVER_RANGE.min)
    expect(rankIn(battery, 'bm25', batteryGold)?.matched).toEqual(expect.arrayContaining(['FJ-500', 'เต็ม']))

    // error-code: BM25 puts the E-42 chunk first; dense puts the E-24 FAQ above it
    const code = run('error-code')
    const codeGold = chunkOf('error-code', 0).id
    expect(rankIn(code, 'bm25', codeGold)?.rank).toBe(1)
    expect(rankIn(code, 'dense', 'M:faq:0')?.rank).toBeLessThan(rankIn(code, 'dense', codeGold)?.rank as number)

    // not-in-corpus: the product chunk matches หุ่นยนต์ ดูด ฝุ่น รุ่น and is near the top of both lists
    const none = run('not-in-corpus')
    expect(rankIn(none, 'bm25', 'M:products:0')?.matched).toEqual(expect.arrayContaining(['หุ่นยนต์', 'ดูด', 'ฝุ่น', 'รุ่น']))
    expect(rankIn(none, 'bm25', 'M:products:0')?.rank).toBeLessThanOrEqual(2)
    expect(rankIn(none, 'dense', 'M:products:0')?.rank).toBeLessThanOrEqual(2)

    // error-code with rerank on: the reranker scores the February ticket log and the E-24 FAQ above the E-42 chunk
    const codeScores = getRerankScores(fixtures, 'error-code')
    for (const id of ['M:tickets-feb:1', 'M:faq:0']) expect(codeScores.get(id as ChunkId)).toBeGreaterThan(codeScores.get(codeGold) as number)

    // multi-hop: the supplier chunk names neither FJ-700 nor แบตเตอรี่, BM25 finds it through จังหวัด alone, dense
    // leaves it outside the top 10, and the reranker scores it below both product chunks
    const hop = run('multi-hop')
    const supplier = chunkOf('multi-hop', 1).id
    expect(byId.get(supplier)?.tokens).not.toContain('FJ-700')
    expect(byId.get(supplier)?.tokens).not.toContain('แบตเตอรี่')
    expect(rankIn(hop, 'bm25', supplier)?.matched).toEqual(['จังหวัด'])
    expect(rankIn(hop, 'dense', supplier)?.rank).toBeGreaterThan(maxN)
    const rerank = getRerankScores(fixtures, 'multi-hop')
    expect(rerank.get(supplier)).toBeLessThan(rerank.get(chunkOf('multi-hop', 0).id) as number)
    expect(rerank.get(supplier)).toBeLessThan(rerank.get('M:products:1' as ChunkId) as number)
  })

  it('shows the Hybrid note where one is written, never a note that explains a Naive miss', () => {
    for (const q of fixtures.questions.keys()) {
      for (let n = PER_RETRIEVER_RANGE.min; n <= PER_RETRIEVER_RANGE.max; n++) {
        for (const rrfK of [1, 2, 60, 100]) {
          for (const rerank of [false, true]) {
            const trace = run(q, { perRetriever: n, rrfK, rerank })
            const shown = (fixtures.answers.get(q as QueryId) ?? []).find((a) => a.text === answerText(trace))
            const note = payload(trace, 'generate', 'answer').note
            expect(note).toBe(shown?.notes.hybrid ?? shown?.note)
            expect(note).not.toMatch(/Naive ส่ง|คะแนน cosine/)
          }
        }
      }
    }
  })
})
