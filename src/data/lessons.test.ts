// One test per row of the questions table in AGENTS.md, run on the real generated fixtures with the same
// retrieval code the browser uses. If a corpus edit breaks a lesson, a test here fails.
// Set LESSON_REPORT=1 to print the measured ranks and scores.

import { describe, expect, it } from 'vitest'
import { naive } from '../pipelines/naive'
import { bm25Scores, buildBm25Index } from '../retrieval/bm25'
import { cosine } from '../retrieval/cosine'
import { rankByScore, type Ranked } from '../retrieval/rank'
import { rrf } from '../retrieval/rrf'
import { fixtures, getQuery, getRerankScores } from './fixtures'
import type { Chunk, ChunkId, Question, Span } from './types'

// Naive's default top-k is the value the lessons below must hold for.
const NAIVE_TOP_K = naive.defaultParams.topK
const RRF_K = 60
const PER_RETRIEVER = [5, 10] // Hybrid "results per retriever" values the lesson must hold for
const LOW_RERANK = 0.15 // below this the reranker calls a chunk irrelevant; CRAG thresholds come in Phase 3

const chunks = fixtures.chunks.M
const byId = new Map(chunks.map((c) => [c.id, c]))
const bm25Index = buildBm25Index(chunks.map((c) => c.tokens))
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

function sparse(id: string): Ranked<Chunk>[] {
  const scores = bm25Scores(bm25Index, getQuery(fixtures, id).tokens)
  const score = new Map(chunks.map((c, i) => [c.id, scores[i] as number]))
  return rankByScore(chunks, (c) => score.get(c.id) as number).filter((r) => r.score > 0)
}

function hybrid(id: string, perRetriever: number): { id: ChunkId; rank: number; score: number }[] {
  const top = (ranked: Ranked<Chunk>[]) => ranked.slice(0, perRetriever).map((r) => r.item.id)
  return rrf([top(sparse(id)), top(dense(id))], RRF_K)
}

function reranked(id: string, candidates: readonly ChunkId[]): Ranked<Chunk>[] {
  const scores = getRerankScores(fixtures, id)
  return rankByScore(
    candidates.map((c) => byId.get(c) as Chunk),
    (c) => scores.get(c.id) as number,
  )
}

// Rank of the first item matching `pred`, or Infinity when none does.
function firstRank<T>(ranked: readonly { rank: number }[], items: readonly T[], pred: (item: T) => boolean): number {
  const i = items.findIndex(pred)
  return i === -1 ? Infinity : (ranked[i] as { rank: number }).rank
}
const rankOf = (ranked: Ranked<Chunk>[], pred: (c: Chunk) => boolean) => firstRank(ranked, ranked.map((r) => r.item), pred)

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
})

describe('lesson: error-code (dense confuses E-42 with E-24, BM25 is exact, Hybrid wins)', () => {
  const q = question('error-code')
  const isGold = holdsAny(q.gold)
  const isDecoy = holdsAny(q.decoy)

  it('dense ranks an E-24 decoy above the E-42 gold', () => {
    const ranked = dense(q.id)
    log('error-code dense top5', { ids: ranked.slice(0, 5).map((r) => [r.item.id, r.score.toFixed(4)]) })
    expect(rankOf(ranked, isDecoy)).toBeLessThan(rankOf(ranked, isGold))
    expect(rankOf(ranked, isGold)).toBeGreaterThan(1)
  })

  it('BM25 ranks the E-42 gold first, because E-42 is a single rare token', () => {
    const ranked = sparse(q.id)
    log('error-code bm25 top3', { ids: ranked.slice(0, 3).map((r) => [r.item.id, r.score.toFixed(3)]) })
    expect(getQuery(fixtures, q.id).tokens).toContain('E-42')
    expect(rankOf(ranked, isGold)).toBe(1)
  })

  it.each(PER_RETRIEVER)('hybrid RRF (k = 60, %i per retriever) puts the gold first', (n) => {
    const fused = hybrid(q.id, n)
    log(`error-code rrf n=${n}`, { top3: fused.slice(0, 3).map((e) => [e.id, e.score.toFixed(5)]) })
    expect(isGold(byId.get((fused[0] as { id: ChunkId }).id) as Chunk)).toBe(true)
  })

  it.each(PER_RETRIEVER)('measured: reranking the fused list (%i per retriever) pushes the gold down', (n) => {
    // bge-reranker-v2-m3 prefers an app-status ticket and the E-24 FAQ over the E-42 entry. This is the real
    // model's behaviour, kept as a finding for the Hybrid rerank toggle rather than hidden.
    const ranked = reranked(q.id, hybrid(q.id, n).map((e) => e.id))
    log(`error-code rrf+rerank n=${n}`, { top3: ranked.slice(0, 3).map((r) => [r.item.id, r.score.toFixed(4)]) })
    expect(rankOf(ranked, isGold)).toBeGreaterThan(1)
  })
})

describe('lesson: not-in-corpus (Naive retrieves anyway; the reranker sees nothing relevant)', () => {
  const q = question('not-in-corpus')
  const answerable = ['battery', 'error-code', 'multi-hop'].map(question)

  it('has no gold evidence in the corpus', () => {
    expect(q.gold).toEqual([])
  })

  it('top-k still returns k chunks, with cosine scores as high as real hits elsewhere', () => {
    const top = dense(q.id).slice(0, NAIVE_TOP_K)
    const goldCosines = answerable.map((a) => (dense(a.id).find((r) => holdsAny(a.gold)(r.item)) as Ranked<Chunk>).score)
    log('not-in-corpus dense', { top: top.map((r) => [r.item.id, r.score.toFixed(4)]), goldCosines })
    expect(top).toHaveLength(NAIVE_TOP_K)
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

  it(`Naive top-${NAIVE_TOP_K} holds gold from one document but not the other`, () => {
    const top = dense(q.id).slice(0, NAIVE_TOP_K)
    const found = new Set(q.gold.filter((s) => top.some((r) => holds(r.item, s))).map((s) => s.docId))
    log('multi-hop dense top', { top: top.map((r) => [r.item.id, r.score.toFixed(4)]), found: [...found] })
    expect(found.size).toBe(1)
  })
})

describe('lesson: themes (about the whole corpus; top-k cannot cover it)', () => {
  const q = question('themes')
  const goldDocs = new Set(q.gold.map((s) => s.docId))

  it(`spreads evidence over more documents than Naive top-${NAIVE_TOP_K} can hold`, () => {
    expect(goldDocs.size).toBeGreaterThan(NAIVE_TOP_K)
  })

  it('even the largest top-k (8) leaves gold evidence out', () => {
    for (const k of [NAIVE_TOP_K, 8]) {
      const top = dense(q.id).slice(0, k)
      const covered = q.gold.filter((s) => top.some((r) => holds(r.item, s)))
      log(`themes top-${k}`, { covered: covered.length, of: q.gold.length, docs: new Set(top.map((r) => r.item.docId)).size })
      expect(covered.length).toBeLessThan(q.gold.length)
    }
  })
})
