// One test per row of the questions table in AGENTS.md, run on the real generated fixtures with the same
// retrieval code the browser uses. If a corpus edit breaks a lesson, a test here fails.
// Set LESSON_REPORT=1 to print the measured ranks and scores.

import { describe, expect, it } from 'vitest'
import type { Action, PayloadKind, PayloadOf, Trace } from '../engine/types'
import { corrective, DEFAULT_THRESHOLDS, STRIP_FILTER } from '../pipelines/corrective'
import { CONTEXT_CHUNKS, PROMPT_INSTRUCTION } from '../pipelines/generate'
import { hybrid, PER_RETRIEVER_RANGE, RRF_K_RANGE } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { cosine } from '../retrieval/cosine'
import { rankByScore, type Ranked } from '../retrieval/rank'
import { fixtures, getQuery, getRerankScores, getStripScore, getStrips } from './fixtures'
import type { Chunk, ChunkId, Question, Span, Strip } from './types'

// The chunks that reach the LLM by default (Naive's top-k, Hybrid's cut): the lessons below must hold there.
const CONTEXT = CONTEXT_CHUNKS
const PER_RETRIEVER = [5, 10] // Hybrid "results per retriever" values the lesson must hold for
const LOW_RERANK = DEFAULT_THRESHOLDS.lower // below this the reranker calls a chunk irrelevant: CRAG's default lower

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

// Corrective at its default thresholds. Each lesson below is what the learner sees on /rag/corrective with nothing
// dragged; the thresholds were read off these scores, so these tests also pin down why the defaults are where they are.
describe('lesson: Corrective (the evaluator decides before the LLM sees anything)', () => {
  const step = <K extends PayloadKind>(t: Trace, id: string, kind: K): PayloadOf<K> => {
    const p = t.steps.find((s) => s.id === id)?.payload
    if (p?.kind !== kind) throw new Error(`step ${id} has no ${kind} payload`)
    return p as PayloadOf<K>
  }
  const crag = (q: string) => corrective.run(q, DEFAULT_THRESHOLDS, fixtures)
  const outcome = (t: Trace) => {
    const a = step(t, 'generate', 'answer')
    return { action: step(t, 'decide', 'trigger').action, answer: fixtures.answers.get(t.queryId as Question['id'])?.find((x) => x.text === a.tokens.join(''))?.id }
  }
  const evaluatorScores = (q: string) => step(crag(q), 'evaluate', 'ranking').rows.map((r) => r.score)
  const goldStrip = (q: string, docId: string) =>
    chunks.filter(holdsAny(question(q).gold)).flatMap((c) => getStrips(fixtures, c.id)).find((s) => s.docId === docId && question(q).gold.some((g) => s.start <= g.start && g.end <= s.end)) as Strip

  // [question, default action, answer the learner sees]
  const table: [string, Action, string][] = [
    ['battery', 'correct', 'battery-all-modes'],
    ['error-code', 'ambiguous', 'error-code-e42'],
    ['not-in-corpus', 'incorrect', 'not-in-corpus-web'],
    ['multi-hop', 'correct', 'multi-hop-half'],
    ['themes', 'incorrect', 'themes-fallback'],
  ]
  it.each(table)('%s takes the %s branch and answers with %s', (q, action, answer) => {
    log(`corrective ${q}`, { scores: evaluatorScores(q).map((s) => s.toFixed(4)) })
    expect(outcome(crag(q))).toEqual({ action, answer })
  })

  it('the default thresholds sit between the real scores that set them', () => {
    const best = (q: string) => Math.max(...evaluatorScores(q))
    const goldChunk = (q: string) => Math.max(...chunks.filter(holdsAny(question(q).gold)).map((c) => getRerankScores(fixtures, q).get(c.id) as number))
    // lower: above every chunk retrieved for not-in-corpus, below the E-42 chunk, so error-code is not discarded
    expect(best('not-in-corpus')).toBeLessThan(DEFAULT_THRESHOLDS.lower)
    expect(goldChunk('error-code')).toBeGreaterThan(DEFAULT_THRESHOLDS.lower)
    // upper: above the ticket the evaluator wrongly prefers for E-42, below the answer chunks of battery and multi-hop
    expect(best('error-code')).toBeLessThan(DEFAULT_THRESHOLDS.upper)
    expect(goldChunk('battery')).toBeGreaterThan(DEFAULT_THRESHOLDS.upper)
    expect(goldChunk('multi-hop')).toBeGreaterThan(DEFAULT_THRESHOLDS.upper)
  })

  it('error-code: refine keeps the E-42 strip and filters out the E-24 FAQ strip that misleads Naive', () => {
    const q = question('error-code')
    const gold = goldStrip('error-code', 'error-codes')
    const decoy = chunks.filter(holdsAny(q.decoy)).flatMap((c) => getStrips(fixtures, c.id)).filter((s) => q.decoy.some((d) => s.start <= d.start && d.end <= s.end))
    const score = (s: Strip) => getStripScore(fixtures, q.id, s.id)
    log('error-code strips', { gold: score(gold), decoys: decoy.map(score) })
    expect(score(gold)).toBeGreaterThanOrEqual(STRIP_FILTER.min)
    expect(decoy.length).toBeGreaterThan(0)
    for (const d of decoy) expect(score(d)).toBeLessThan(STRIP_FILTER.min)
    const prompt = step(crag(q.id), 'prompt', 'prompt').parts.map((p) => ('id' in p ? p.id : p.kind))
    expect(prompt).toContain(gold.id)
    for (const d of decoy) expect(prompt).not.toContain(d.id)
  })

  it('not-in-corpus: Naive answers from irrelevant chunks; CRAG discards them all and answers from the web', () => {
    const plain = naive.run('not-in-corpus', naive.defaultParams, fixtures).steps.at(-1)?.payload
    expect(plain?.kind === 'answer' && plain.verdict).toBe('wrong')
    // The Naive prompt has no "say you don't know" line, on purpose: that is not the fix CRAG is compared with.
    expect(PROMPT_INSTRUCTION).not.toMatch(/ไม่รู้|ไม่ทราบ|ไม่มีข้อมูล/)
    const t = crag('not-in-corpus')
    expect(step(t, 'prompt', 'prompt').parts.filter((p) => p.kind === 'chunk')).toEqual([])
    expect(step(t, 'prompt', 'prompt').parts.filter((p) => p.kind === 'web').length).toBeGreaterThan(0)
    expect(step(t, 'generate', 'answer').verdict).toBe('correct')
  })

  it('multi-hop and themes: no threshold makes CRAG answer fully, as the evaluator scores relevance one piece at a time', () => {
    const best = new Map<string, Set<string>>()
    for (const q of ['multi-hop', 'themes']) {
      const seen = new Set<string>()
      for (let lo = 0; lo < 100; lo++) {
        for (let hi = lo + 1; hi <= 100; hi++) seen.add(step(corrective.run(q, { lower: lo / 100, upper: hi / 100 }, fixtures), 'generate', 'answer').verdict)
      }
      best.set(q, seen)
    }
    expect([...(best.get('multi-hop') ?? [])].sort()).toEqual(['none', 'partial'])
    expect([...(best.get('themes') ?? [])]).toEqual(['none'])
  })
})

describe('scripted answers stay honest at every setting', () => {
  // Every trace a learner can reach, per question: Naive at every chunk size and top-k, Hybrid at every control
  // value, Corrective at every pair of thresholds.
  function* traces(q: string): Generator<[string, Trace]> {
    for (const chunkSize of ['S', 'M', 'L'] as const) {
      for (let topK = 1; topK <= 8; topK++) yield [`naive ${chunkSize} top-${topK}`, naive.run(q, { chunkSize, topK }, fixtures)]
    }
    for (let n = PER_RETRIEVER_RANGE.min; n <= PER_RETRIEVER_RANGE.max; n++) {
      for (let rrfK = RRF_K_RANGE.min; rrfK <= RRF_K_RANGE.max; rrfK++) {
        for (const rerank of [false, true]) yield [`hybrid n=${n} k=${rrfK} rerank=${rerank}`, hybrid.run(q, { perRetriever: n, rrfK, rerank }, fixtures)]
      }
    }
    for (let lo = 0; lo < 100; lo++) {
      for (let hi = lo + 1; hi <= 100; hi++) yield [`corrective ${lo / 100}/${hi / 100}`, corrective.run(q, { lower: lo / 100, upper: hi / 100 }, fixtures)]
    }
  }

  // Notes that say how much of the corpus the LLM saw, checked against the gold spans really in the prompt.
  // themes-one-ticket once showed for Naive S top-6 to top-8 with two tickets in the prompt.
  const sees: Record<string, (spans: readonly Span[]) => boolean> = {
    'themes-one-ticket': (spans) => spans.length === 1,
    'themes-two-tickets': (spans) => spans.length === 2,
    'themes-one-month': (spans) => new Set(spans.map((s) => s.docId)).size === 1,
    'themes-january': (spans) => spans.every((s) => s.docId === 'tickets-jan'),
  }

  // A fallback note says nothing in the context answers the question. That must be true wherever it shows, or the
  // learner is told evidence is missing while it sits in the prompt. Not-in-corpus has no gold, so it cannot fail.
  it.each([...fixtures.questions.keys()])('%s: the fallback shows only with no gold evidence, and every note on what was seen is true', (q) => {
    const wrong: string[] = []
    const answers = fixtures.answers.get(q) ?? []
    const fallback = answers.at(-1)
    for (const [where, t] of traces(q)) {
      const p = t.steps.at(-1)?.payload
      if (p?.kind !== 'answer') throw new Error('the last step is not an answer')
      const shown = answers.find((a) => a.text === p.tokens.join(''))
      if (!shown) throw new Error(`${where}: the answer shown is not a scripted answer of ${q}`)
      const seen = question(q).gold.filter((_, i) => p.gold[i]?.inContext)
      if (shown === fallback && seen.length > 0) wrong.push(`${where}: fallback with gold in context`)
      const claim = sees[shown.id]
      if (claim && !claim(seen)) wrong.push(`${where}: ${shown.id} with ${seen.length} gold spans in context`)
    }
    expect(wrong).toEqual([])
  })
})
