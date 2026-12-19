// One test per row of the questions table in AGENTS.md, run on the real generated fixtures with the same
// retrieval code the browser uses. If a corpus edit breaks a lesson, a test here fails.
// Set LESSON_REPORT=1 to print the measured ranks and scores.

import { describe, expect, it } from 'vitest'
import type { Action, PayloadKind, PayloadOf, Trace } from '../engine/types'
import { agentic, ITERATIONS_RANGE } from '../pipelines/agentic'
import { corrective, DEFAULT_THRESHOLDS, STRIP_FILTER } from '../pipelines/corrective'
import { chooseAnswer, CONTEXT_CHUNKS, PROMPT_INSTRUCTION, type Passage } from '../pipelines/generate'
import { graph, LEVELS as GRAPH_LEVELS, MODES as GRAPH_MODES, type Level, type Mode } from '../pipelines/graph'
import { hybrid, PER_RETRIEVER_RANGE, RRF_K_RANGE } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { cosine } from '../retrieval/cosine'
import { rankByScore, type Ranked } from '../retrieval/rank'
import { fixtures, getQuery, getRerankScores, getStripScore, getStrips } from './fixtures'
import type { Chunk, ChunkId, Question, QueryId, Span, Strip } from './types'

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
    const answer = (t: Trace) => t.steps.find((s) => s.id === 'generate')?.payload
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
    const answer = t.steps.find((s) => s.id === 'generate')?.payload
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
      const p = t.steps.find((s) => s.id === 'generate')?.payload
      if (p?.kind !== 'answer') throw new Error('the generate step is not an answer')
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
      const answer = hybrid.run(q.id, { ...hybrid.defaultParams, rerank }, fixtures).steps.find((s) => s.id === 'generate')?.payload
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
          const answer = hybrid.run(q.id, { perRetriever: n, rrfK, rerank }, fixtures).steps.find((s) => s.id === 'generate')?.payload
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
    const plain = naive.run('not-in-corpus', naive.defaultParams, fixtures).steps.find((s) => s.id === 'generate')?.payload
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

// Agentic at every max iterations. Each row is what the learner sees on /rag/agentic with that budget.
describe('lesson: Agentic (the agent chooses its next step, at the cost of more LLM calls)', () => {
  const step = <K extends PayloadKind>(t: Trace, id: string, kind: K): PayloadOf<K> => {
    const p = t.steps.find((s) => s.id === id)?.payload
    if (p?.kind !== kind) throw new Error(`step ${id} has no ${kind} payload`)
    return p as PayloadOf<K>
  }
  const agent = (q: string, maxIterations: number) => agentic.run(q, { maxIterations }, fixtures)
  const outcome = (t: Trace) => {
    const a = step(t, 'generate', 'answer')
    const tools = t.steps.flatMap((s) => (s.payload.kind === 'tool-call' ? [s.payload.tool] : []))
    return { tools, llmCalls: a.llmCalls, answer: fixtures.answers.get(t.queryId as Question['id'])?.find((x) => x.text === a.tokens.join(''))?.id }
  }
  const search = (n: number) => Array<string>(n).fill('search_docs')

  // [question, max iterations, tools called in order, LLM calls, answer the learner sees]
  const table: [string, number, string[], number, string][] = [
    ...[1, 2, 3, 4].map((b): [string, number, string[], number, string] => ['battery', b, search(1), 3, 'battery-all-modes']),
    ['error-code', 1, search(1), 3, 'error-code-agent-e24'],
    ...[2, 3, 4].map((b): [string, number, string[], number, string] => ['error-code', b, search(2), 5, 'error-code-e42']),
    ['not-in-corpus', 1, ['lookup_product'], 3, 'not-in-corpus-agent-table'],
    ...[2, 3, 4].map((b): [string, number, string[], number, string] => ['not-in-corpus', b, ['lookup_product', 'web_search'], 5, 'not-in-corpus-web']),
    ['multi-hop', 1, search(1), 3, 'multi-hop-agent-half'],
    ...[2, 3, 4].map((b): [string, number, string[], number, string] => ['multi-hop', b, search(2), 5, 'multi-hop-both-documents']),
    ...[1, 2, 3, 4].map((b): [string, number, string[], number, string] => ['themes', b, search(b), 2 * b + 1, `themes-agent-${b}`]),
  ]
  it('covers every question at every max iterations', () => {
    expect(table.length).toBe(fixtures.questions.size * ITERATIONS_RANGE.max)
  })
  it.each(table)('%s at max iterations %i calls %j, makes %i LLM calls and answers with %s', (q, b, tools, llmCalls, answer) => {
    expect(outcome(agent(q, b))).toEqual({ tools, llmCalls, answer })
  })

  // The passages behind the context after each round, rebuilt from the trace, to check the scripted judgments.
  const contextAfter = (t: Trace, round: number): Passage[] =>
    step(t, `i${round}-observe`, 'context').items.map((item) => {
      if (item.source === 'chunk') return byId.get(item.id as ChunkId) as Chunk
      if (item.source === 'web') return { id: item.id, docId: item.id, start: 0, end: item.text.length, text: item.text } as Passage
      const span = fixtures.products.get(item.id.replace('product:', '') as never)?.span as Span
      return { id: item.id, ...span, text: span.quote }
    })

  it('the agent judges the context enough exactly when it holds the evidence of a correct answer, in every round', () => {
    for (const q of fixtures.questions.keys()) {
      const t = agent(q, ITERATIONS_RANGE.max)
      const plan = fixtures.plans.get(q as QueryId)
      plan?.rounds.forEach((round, i) => {
        const best = chooseAnswer(fixtures.answers.get(q) ?? [], contextAfter(t, i + 1))
        log(`agentic ${q} round ${i + 1}`, { enough: round.judgment.enough, best: best.id })
        expect(round.judgment.enough, `${q} round ${i + 1}: ${best.id}`).toBe(best.verdict === 'correct')
      })
    }
  })

  it('multi-hop: the second search uses a name only the first round found, and finds the supplier Naive cannot', () => {
    const t = agent('multi-hop', 2)
    const round1 = step(t, 'i1-observe', 'context').items.map((x) => x.text).join(' ')
    const query = step(t, 'i2-act', 'tool-call').input
    expect(query).toContain('วารีเซลล์')
    expect(question('multi-hop').text).not.toContain('วารีเซลล์')
    expect(round1).toContain('วารีเซลล์')
    const docs = new Set(step(t, 'prompt', 'prompt').parts.flatMap((p) => (p.kind === 'chunk' ? [byId.get(p.id as ChunkId)?.docId] : [])))
    expect([...docs].sort()).toEqual(['products', 'suppliers'])
    // Naive at the same context size, and the agent with one round, get only the first half
    expect(naive.run('multi-hop', naive.defaultParams, fixtures).steps.find((s) => s.id === 'generate')?.payload).toMatchObject({ verdict: 'partial' })
    expect(step(agent('multi-hop', 1), 'generate', 'answer').verdict).toBe('partial')
  })

  it('a spent budget says so in the answer, and only then', () => {
    for (const q of fixtures.questions.keys()) {
      for (let b = ITERATIONS_RANGE.min; b <= ITERATIONS_RANGE.max; b++) {
        const t = agent(q, b)
        const n = t.steps.filter((s) => s.payload.kind === 'agent-judge').length
        const spent = step(t, `i${n}-judge`, 'agent-judge').next === 'budget-spent'
        expect(step(t, 'generate', 'answer').tokens.join('').includes('ค้นครบจำนวนรอบที่ตั้งไว้แล้ว'), `${q} at ${b}`).toBe(spent)
      }
    }
  })

  it('themes: more rounds see more tickets, but four rounds of two chunks still leave evidence out', () => {
    const seen = [1, 2, 3, 4].map((b) => step(agent('themes', b), 'generate', 'answer').gold.filter((g) => g.inContext).length)
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1] as number)
    expect(seen.at(-1)).toBeLessThan(question('themes').gold.length)
  })
})

// Graph at every mode and level. Each row is what the learner sees on /rag/graph with those controls.
describe('lesson: Graph (indexing joins documents into communities; global search reads every report)', () => {
  const step = <K extends PayloadKind>(t: Trace, id: string, kind: K): PayloadOf<K> => {
    const p = t.steps.find((s) => s.id === id)?.payload
    if (p?.kind !== kind) throw new Error(`step ${id} has no ${kind} payload`)
    return p as PayloadOf<K>
  }
  const run = (q: string, mode: Mode, level: Level) => graph.run(q, { mode, level }, fixtures)
  const answerId = (t: Trace) => {
    const a = step(t, 'generate', 'answer')
    return fixtures.answers.get(t.queryId as QueryId)?.find((x) => x.text === a.tokens.join(''))?.id
  }

  // [question, mode, level, answer the learner sees]
  const table: [string, Mode, Level, string][] = [
    ['battery', 'local', 0, 'battery-fallback'],
    ['battery', 'local', 1, 'battery-fallback'],
    ['battery', 'global', 0, 'battery-fallback'],
    ['battery', 'global', 1, 'battery-fallback'],
    ['error-code', 'local', 0, 'error-code-e42'],
    ['error-code', 'local', 1, 'error-code-e42'],
    ['error-code', 'global', 0, 'error-code-graph-summary'],
    ['error-code', 'global', 1, 'error-code-graph-summary'],
    ['not-in-corpus', 'local', 0, 'not-in-corpus-fallback'],
    ['not-in-corpus', 'local', 1, 'not-in-corpus-fallback'],
    ['not-in-corpus', 'global', 0, 'not-in-corpus-fallback'],
    ['not-in-corpus', 'global', 1, 'not-in-corpus-fallback'],
    ['multi-hop', 'local', 0, 'multi-hop-both-documents'],
    ['multi-hop', 'local', 1, 'multi-hop-both-documents'],
    ['multi-hop', 'global', 0, 'multi-hop-both-documents'],
    ['multi-hop', 'global', 1, 'multi-hop-both-documents'],
    ['themes', 'local', 0, 'themes-graph-battery'],
    ['themes', 'local', 1, 'themes-graph-brush'],
    ['themes', 'global', 0, 'themes-all-months'],
    ['themes', 'global', 1, 'themes-all-months'],
  ]
  it('covers every question at every mode and level', () => {
    expect(table.length).toBe(fixtures.questions.size * GRAPH_MODES.length * GRAPH_LEVELS.length)
  })
  it.each(table)('%s, %s search at level %i, answers with %s', (q, mode, level, answer) => {
    expect(answerId(run(q, mode, level))).toBe(answer)
  })

  it('multi-hop: entity match starts from FJ-700 and its battery, and the local context holds both gold spans Naive cannot', () => {
    const q = question('multi-hop')
    const t = graph.run(q.id, graph.defaultParams, fixtures)
    const seeds = step(t, 'expand', 'graph-walk').seeds
    log('graph multi-hop seeds', { seeds })
    expect(seeds.slice(0, 2)).toEqual(['fj-700', 'battery-700'])
    expect(step(t, 'generate', 'answer').gold.every((g) => g.inContext)).toBe(true)
    expect(step(naive.run(q.id, naive.defaultParams, fixtures), 'generate', 'answer').gold.every((g) => g.inContext)).toBe(false)
    // The province comes from the community report: Leiden put the supplier and its province in FJ-700's community.
    const report = step(t, 'prompt', 'prompt').parts.find((p) => p.kind === 'report' && fixtures.graph.reports.get(p.id as never)?.members.includes('rayong' as never))
    expect(report?.kind === 'report' && report.text).toContain('จังหวัดระยอง')
    expect(q.text).not.toContain('วารีเซลล์')
  })

  it('themes: global search answers correctly at both levels, where Naive at its defaults cannot', () => {
    for (const level of GRAPH_LEVELS) expect(step(run('themes', 'global', level), 'generate', 'answer').verdict).toBe('correct')
    expect(step(naive.run('themes', naive.defaultParams, fixtures), 'generate', 'answer').verdict).not.toBe('correct')
  })

  it('themes: the reduce takes ticket counts from report text, not from the importance order', () => {
    const t = run('themes', 'global', 0)
    const reduce = step(t, 'reduce', 'report-reduce')
    log('graph themes reduce', { partials: reduce.partials.map((p) => [p.id, p.score]) })
    // The reranker rates the app report above the brush report, yet the answer puts brush (5 tickets) first.
    expect(reduce.partials.map((p) => p.id).slice(0, 2)).toEqual(['app-connection', 'fj500-brush'])
    const text = step(t, 'generate', 'answer').tokens.join('')
    expect(text.indexOf('แปรงหลัก')).toBeLessThan(text.indexOf('แอป'))
    // Scores this small are why the filter keeps the best few rather than cutting at a fixed score.
    expect(Math.max(...reduce.partials.map((p) => p.score))).toBeLessThan(0.01)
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
    for (let maxIterations = ITERATIONS_RANGE.min; maxIterations <= ITERATIONS_RANGE.max; maxIterations++) {
      yield [`agentic max ${maxIterations}`, agentic.run(q, { maxIterations }, fixtures)]
    }
    for (const mode of GRAPH_MODES) for (const level of GRAPH_LEVELS) yield [`graph ${mode} ${level}`, graph.run(q, { mode, level }, fixtures)]
  }

  // The tickets of each repeated issue, by where their gold span starts.
  const issue = (keys: string[]) => (spans: readonly Span[]) => spans.filter((s) => keys.includes(`${s.docId}:${s.start}`)).length
  const brush = issue(['tickets-jan:118', 'tickets-jan:469', 'tickets-feb:588', 'tickets-mar:88', 'tickets-apr:220'])
  const app = issue(['tickets-jan:211', 'tickets-feb:294', 'tickets-mar:422', 'tickets-apr:359'])
  const battery = issue(['tickets-feb:103', 'tickets-mar:540', 'tickets-apr:509'])

  // Notes that say how much of the corpus the LLM saw, checked against the gold spans really in the prompt.
  // themes-one-ticket once showed for Naive S top-6 to top-8 with two tickets in the prompt.
  const sees: Record<string, (spans: readonly Span[]) => boolean> = {
    'themes-one-ticket': (spans) => spans.length === 1,
    'themes-one-ticket-january': (spans) => spans.length === 1,
    'themes-two-tickets': (spans) => spans.length === 2,
    'themes-one-month': (spans) => new Set(spans.map((s) => s.docId)).size === 1,
    'themes-january': (spans) => spans.every((s) => s.docId === 'tickets-jan'),
    // The agent's budget answers count tickets per issue and name the months they have not seen.
    'themes-agent-1': (spans) => spans.length === 3 && spans.every((s) => ['tickets-jan', 'tickets-mar'].includes(s.docId)),
    'themes-agent-2': (spans) => spans.length === 4 && spans.every((s) => ['tickets-jan', 'tickets-mar'].includes(s.docId)),
    'themes-agent-3': (spans) => spans.length === 5 && spans.every((s) => s.docId !== 'tickets-feb' && s.docId !== 'tickets-apr'),
    'themes-agent-4': (spans) => spans.length === 7 && spans.every((s) => s.docId !== 'tickets-feb'),
    // Graph local's answers say which issues the context held, and how many of their tickets.
    'themes-graph-battery': (spans) => battery(spans) === 3 && brush(spans) === 2 && app(spans) === 0,
    'themes-graph-brush': (spans) => brush(spans) === 5 && app(spans) === 0 && battery(spans) === 0,
  }

  // A fallback note says nothing in the context answers the question. That must be true wherever it shows, or the
  // learner is told evidence is missing while it sits in the prompt. Not-in-corpus has no gold, so it cannot fail.
  // Every reachable trace takes a few seconds per question, so the 5s default fails when the suite runs in parallel.
  it.each([...fixtures.questions.keys()])('%s: the fallback shows only with no gold evidence, and every note on what was seen is true', { timeout: 30_000 }, (q) => {
    const wrong: string[] = []
    const answers = fixtures.answers.get(q) ?? []
    const fallback = answers.at(-1)
    for (const [where, t] of traces(q)) {
      const p = t.steps.find((s) => s.id === 'generate')?.payload
      if (p?.kind !== 'answer') throw new Error('the generate step is not an answer')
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
