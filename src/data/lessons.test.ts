// One test per row of the questions table in AGENTS.md, run on the real generated fixtures with the same
// retrieval code the browser uses. If a corpus edit breaks a lesson, a test here fails.
// Set LESSON_REPORT=1 to print the measured ranks and scores.

import { describe, expect, it } from 'vitest'
import type { Trace } from '../engine/types'
import { CONTEXT_CHUNKS } from '../pipelines/generate'
import { hybrid, PER_RETRIEVER_RANGE, RRF_K_RANGE } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { cosine } from '../retrieval/cosine'
import { rankByScore, type Ranked } from '../retrieval/rank'
import { fixtures, getQuery, getRerankScores } from './fixtures'
import type { Chunk, ChunkId, Question, Span } from './types'

// The chunks that reach the LLM by default (Naive's top-k, Hybrid's cut): the lessons below must hold there.
const CONTEXT = CONTEXT_CHUNKS
const PER_RETRIEVER = [5, 10] // Hybrid "results per retriever" values the lesson must hold for
const LOW_RERANK = 0.15 // below this the reranker calls a chunk irrelevant; CRAG thresholds come in Phase 3

const chunks = fixtures.chunks.M
const byId = new Map(chunks.map((c) => [c.id, c]))
const report = process.env.LESSON_REPORT === '1'

function question(id: string): Question {
  const q = fixtures.questions.get(id as Question['id'])
  if (!q) throw new Error(`no question ${id}`)
  return q
}

const holds = (c: Chunk, s: Span) => c.docId === s.docId && c.start <= s.start && s.end <= c.end
const holdsAny = (spans: readonly Span[]) => (c: Chunk) => spans.some((s) => holds(c, s))

function dense(id: string): Ranked<Chunk>[] {
  const q = getQuery(fixtures, id)
  return rankByScore(chunks, (c) => cosine(q.vector, c.vector))
}

function log(title: string, rows: Record<string, unknown>): void {
  if (report) console.log(`[lesson] ${title}`, JSON.stringify(rows))
}

describe('lesson: battery (worded differently, Naive is enough)', () => {
  const q = question('battery')

  it('dense retrieval ranks the gold chunk first even though the wording differs', () => {
    const ranked = dense(q.id)
    const top = ranked[0] as Ranked<Chunk>
    log('battery dense top3', { ids: ranked.slice(0, 3).map((r) => [r.item.id, r.score.toFixed(4)]) })
    expect(holdsAny(q.gold)(top.item)).toBe(true)
    // The question shares no wording with the answer sentence: it says แบตเต็ม / ชั่วโมง, the manual says ชาร์จเต็ม / นาที.
    expect(q.text).not.toContain('นาที')
  })

  it('Hybrid, with or without rerank, gives the same answer as Naive: nothing more complex is needed', () => {
    const answer = (t: Trace) => t.steps.at(-1)?.payload
    const plain = answer(naive.run(q.id, naive.defaultParams, fixtures))
    for (const rerank of [false, true]) {
      const mixed = answer(hybrid.run(q.id, { ...hybrid.defaultParams, rerank }, fixtures))
      expect(mixed?.kind === 'answer' && plain?.kind === 'answer' && mixed.tokens.join('') === plain.tokens.join('')).toBe(true)
      expect(mixed?.kind === 'answer' && mixed.verdict).toBe('correct')
    }
  })
})

describe('lesson: error-code (dense ranks E-24 above E-42, BM25 is exact, Hybrid without rerank wins)', () => {
  // Checked on the Hybrid trace itself, so these are the rankings the learner sees.
  const q = question('error-code')
  const isGold = holdsAny(q.gold)
  const isDecoy = holdsAny(q.decoy)
  const trace = (perRetriever: number, rerank = false) => hybrid.run(q.id, { ...hybrid.defaultParams, perRetriever, rerank }, fixtures)
  const ranking = (t: Trace, step: string) => {
    const p = t.steps.find((s) => s.id === step)?.payload
    if (p?.kind !== 'ranking') throw new Error(`step ${step} is not a ranking`)
    return p.rows.map((r) => byId.get(r.id as ChunkId) as Chunk)
  }
  const rankWhere = (rows: Chunk[], pred: (c: Chunk) => boolean) => rows.findIndex(pred) + 1 || Infinity

  it('dense ranks an E-24 decoy above the E-42 gold, because its wording matches the question', () => {
    const rows = ranking(trace(5), 'dense')
    log('error-code dense top5', { ids: rows.slice(0, 5).map((c) => c.id) })
    expect(rankWhere(rows, isDecoy)).toBeLessThan(rankWhere(rows, isGold))
    expect(rankWhere(rows, isGold)).toBeGreaterThan(1)
  })

  it('BM25 ranks the E-42 gold first, because E-42 is a single rare token', () => {
    const t = trace(5)
    const bm25 = t.steps.find((s) => s.id === 'bm25')?.payload
    log('error-code bm25 top3', { ids: ranking(t, 'bm25').slice(0, 3).map((c) => c.id) })
    expect(getQuery(fixtures, q.id).tokens).toContain('E-42')
    expect(bm25?.kind === 'ranking' && bm25.lexical?.terms.some((term) => term.text === 'E-42' && term.code)).toBe(true)
    expect(rankWhere(ranking(t, 'bm25'), isGold)).toBe(1)
  })

  it.each(PER_RETRIEVER)('hybrid without rerank (k = 60, %i per retriever) puts the gold first and answers correctly', (n) => {
    const t = trace(n)
    log(`error-code rrf n=${n}`, { top3: ranking(t, 'top-k').slice(0, 3).map((c) => c.id) })
    expect(isGold(ranking(t, 'top-k')[0] as Chunk)).toBe(true)
    const answer = t.steps.at(-1)?.payload
    expect(answer?.kind === 'answer' && answer.verdict).toBe('correct')
  })

  it('measured: the reranker moves the gold from #1 to #3 at the default top-n', () => {
    // bge-reranker-v2-m3 prefers a February ticket log and the E-24 FAQ over the E-42 entry. This is the real
    // model's behaviour, taught at the rerank toggle: a reranker is another model and can be wrong.
    const t = trace(hybrid.defaultParams.perRetriever, true)
    log('error-code rrf+rerank', { top3: ranking(t, 'rerank').slice(0, 3).map((c) => c.id) })
    expect(rankWhere(ranking(t, 'rerank'), isGold)).toBe(3)
    const fused = t.steps.find((s) => s.id === 'fuse-rrf')?.payload
    expect(fused?.kind === 'fusion' && isGold(byId.get(fused.rows[0]?.id as ChunkId) as Chunk)).toBe(true)
  })

  it(`at the default ${CONTEXT} chunks, Naive answers with E-24's meaning and Hybrid without rerank answers correctly`, () => {
    const verdictOf = (t: Trace) => {
      const p = t.steps.at(-1)?.payload
      if (p?.kind !== 'answer') throw new Error('the last step is not an answer')
      return { verdict: p.verdict, gold: p.gold.every((g) => g.inContext) }
    }
    const plain = naive.run(q.id, naive.defaultParams, fixtures)
    expect(verdictOf(plain)).toEqual({ verdict: 'wrong', gold: false })
    expect(ranking(plain, 'top-k').slice(0, CONTEXT).some(isDecoy)).toBe(true)
    expect(verdictOf(hybrid.run(q.id, hybrid.defaultParams, fixtures))).toEqual({ verdict: 'correct', gold: true })
    // With rerank on, the gold sits at #3, past the cut, and the E-24 FAQ the reranker preferred answers instead.
    const reranked = trace(hybrid.defaultParams.perRetriever, true)
    expect(verdictOf(reranked)).toEqual({ verdict: 'wrong', gold: false })
    expect(ranking(reranked, 'top-k').slice(0, CONTEXT).some(isDecoy)).toBe(true)
  })
})

describe('lesson: not-in-corpus (Naive retrieves anyway; the reranker sees nothing relevant)', () => {
  const q = question('not-in-corpus')
  const answerable = ['battery', 'error-code', 'multi-hop'].map(question)

  it('has no gold evidence in the corpus', () => {
    expect(q.gold).toEqual([])
  })

  it('top-k still returns k chunks, with cosine scores as high as real hits elsewhere', () => {
    const top = dense(q.id).slice(0, CONTEXT)
    const goldCosines = answerable.map((a) => (dense(a.id).find((r) => holdsAny(a.gold)(r.item)) as Ranked<Chunk>).score)
    log('not-in-corpus dense', { top: top.map((r) => [r.item.id, r.score.toFixed(4)]), goldCosines })
    expect(top).toHaveLength(CONTEXT)
    expect((top[0] as Ranked<Chunk>).score).toBeGreaterThan(Math.min(...goldCosines))
  })

  it('every reranker score is low, and lower than the best gold of every answerable question', () => {
    const max = Math.max(...getRerankScores(fixtures, q.id).values())
    const bestGold = answerable.map((a) => Math.max(...chunks.filter(holdsAny(a.gold)).map((c) => getRerankScores(fixtures, a.id).get(c.id) as number)))
    log('not-in-corpus rerank', { max, bestGold })
    expect(max).toBeLessThan(LOW_RERANK)
    for (const g of bestGold) expect(g).toBeGreaterThan(max)
  })
})

describe('lesson: multi-hop (needs two documents; Naive gets one)', () => {
  const q = question('multi-hop')

  it('needs evidence from exactly two documents', () => {
    expect(new Set(q.gold.map((s) => s.docId)).size).toBe(2)
  })

  it(`Naive top-${CONTEXT} holds gold from one document but not the other`, () => {
    const top = dense(q.id).slice(0, CONTEXT)
    const found = new Set(q.gold.filter((s) => top.some((r) => holds(r.item, s))).map((s) => s.docId))
    log('multi-hop dense top', { top: top.map((r) => [r.item.id, r.score.toFixed(4)]), found: [...found] })
    expect(found.size).toBe(1)
  })

  it('Hybrid at its defaults, rerank on or off, also gets only the first half', () => {
    for (const rerank of [false, true]) {
      const answer = hybrid.run(q.id, { ...hybrid.defaultParams, rerank }, fixtures).steps.at(-1)?.payload
      expect(answer?.kind === 'answer' && answer.gold.map((g) => g.inContext)).toEqual([true, false])
    }
  })

  it('no Hybrid setting answers fully: one round of retrieval does not know to ask where the supplier is', () => {
    // The question names FJ-700 and its battery; the supplier register names neither, so no top-n, RRF k or
    // rerank choice brings it into the context. An agent's second query (Phase 4) or a graph hop (Phase 5) must.
    const full: string[] = []
    for (let n = PER_RETRIEVER_RANGE.min; n <= PER_RETRIEVER_RANGE.max; n++) {
      for (let rrfK = RRF_K_RANGE.min; rrfK <= RRF_K_RANGE.max; rrfK++) {
        for (const rerank of [false, true]) {
          const answer = hybrid.run(q.id, { perRetriever: n, rrfK, rerank }, fixtures).steps.at(-1)?.payload
          if (answer?.kind === 'answer' && answer.gold.every((g) => g.inContext)) full.push(`n=${n} k=${rrfK} rerank=${rerank}`)
        }
      }
    }
    expect(full).toEqual([])
  })
})

describe('lesson: themes (about the whole corpus; top-k cannot cover it)', () => {
  const q = question('themes')
  const goldDocs = new Set(q.gold.map((s) => s.docId))

  it(`spreads evidence over more documents than Naive top-${CONTEXT} can hold`, () => {
    expect(goldDocs.size).toBeGreaterThan(CONTEXT)
  })

  it('even the largest top-k (8) leaves gold evidence out', () => {
    for (const k of [CONTEXT, 8]) {
      const top = dense(q.id).slice(0, k)
      const covered = q.gold.filter((s) => top.some((r) => holds(r.item, s)))
      log(`themes top-${k}`, { covered: covered.length, of: q.gold.length, docs: new Set(top.map((r) => r.item.docId)).size })
      expect(covered.length).toBeLessThan(q.gold.length)
    }
  })
})

describe('scripted answers stay honest at every setting', () => {
  // A fallback note says nothing in the context answers the question. That must be true wherever it shows, or
  // the learner is told evidence is missing while it sits in the prompt.
  it('the fallback is chosen only when no gold evidence reached the LLM', () => {
    const shown: string[] = []
    const check = (where: string, t: Trace) => {
      const p = t.steps.at(-1)?.payload
      if (p?.kind !== 'answer') throw new Error('the last step is not an answer')
      const fallback = fixtures.answers.get(t.queryId as Question['id'])?.at(-1)
      if (fallback && p.tokens.join('') === fallback.text && p.gold.some((g) => g.inContext)) shown.push(where)
    }
    for (const q of fixtures.questions.keys()) {
      for (const chunkSize of ['S', 'M', 'L'] as const) {
        for (let topK = 1; topK <= 8; topK++) check(`naive ${q} ${chunkSize} top-${topK}`, naive.run(q, { chunkSize, topK }, fixtures))
      }
      for (let n = PER_RETRIEVER_RANGE.min; n <= PER_RETRIEVER_RANGE.max; n++) {
        for (let rrfK = RRF_K_RANGE.min; rrfK <= RRF_K_RANGE.max; rrfK++) {
          for (const rerank of [false, true]) check(`hybrid ${q} n=${n} k=${rrfK} rerank=${rerank}`, hybrid.run(q, { perRetriever: n, rrfK, rerank }, fixtures))
        }
      }
    }
    expect(shown).toEqual([])
  })
})
