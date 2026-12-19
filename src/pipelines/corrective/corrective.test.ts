import { describe, expect, it } from 'vitest'
import { UnknownQueryError, fixtures, getQuery, getRerankScores, getSearchResults, getStripScore, getStrips } from '../../data/fixtures'
import type { ChunkId, Fixtures, QueryId, StripId } from '../../data/types'
import type { Action, PayloadKind, PayloadOf, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { stripFate, triggerAction } from '../../retrieval/crag'
import { naive } from '../naive'
import { PROMPT_INSTRUCTION } from '../generate'
import { CORRECTIVE_STEP_IDS, corrective, DEFAULT_THRESHOLDS, RETRIEVE_K, STRIP_FILTER, type CorrectiveParams } from '.'

function payload<K extends PayloadKind>(trace: Trace, stepId: string, kind: K): PayloadOf<K> {
  const p = trace.steps.find((s) => s.id === stepId)?.payload
  if (p?.kind !== kind) throw new Error(`step ${stepId} has no ${kind} payload`)
  return p as PayloadOf<K>
}

const run = (q: string, params: Partial<CorrectiveParams> = {}, data: Fixtures = fixtures) => corrective.run(q, { ...corrective.defaultParams, ...params }, data)
const ids = (t: Trace) => t.steps.map((s) => s.id)
const actionOf = (t: Trace) => payload(t, 'decide', 'trigger').action
const chunks = fixtures.chunks.M
const byId = new Map(chunks.map((c) => [c.id as string, c]))

// Thresholds that put each question on each branch, read off the real evaluator scores (see the probe in the report:
// battery's best chunk scores 0.92, error-code's 0.48, not-in-corpus's 0.10, multi-hop's 0.96, themes' 0.0065).
const ON: Record<Action, CorrectiveParams> = {
  correct: { lower: 0.0, upper: 0.01 }, // reaches every question but themes
  ambiguous: { lower: 0.0, upper: 0.99 },
  incorrect: { lower: 0.98, upper: 0.99 },
}

const PATH: Record<Action, string[]> = {
  correct: ['embed', 'retrieve', 'evaluate', 'decide', 'split', 'score-strips', 'filter-strips', 'prompt', 'generate', 'triad'],
  incorrect: ['embed', 'retrieve', 'evaluate', 'decide', 'rewrite', 'web-search', 'score-web', 'filter-web', 'prompt', 'generate', 'triad'],
  ambiguous: [...CORRECTIVE_STEP_IDS],
}

describe('corrective run()', () => {
  it('defaults to thresholds read off the real scores, and retrieves 5 chunks for the evaluator', () => {
    expect(DEFAULT_THRESHOLDS).toEqual({ lower: 0.15, upper: 0.6 })
    expect(corrective.defaultParams).toBe(DEFAULT_THRESHOLDS)
    expect(RETRIEVE_K).toBe(5)
    expect(STRIP_FILTER).toEqual({ min: 0.2, topK: 5 })
  })

  it('is pure: the same input gives the same trace', () => {
    for (const q of fixtures.questions.keys()) {
      for (const params of Object.values(ON)) expect(JSON.stringify(run(q, params))).toBe(JSON.stringify(run(q, params)))
    }
  })

  it('takes the steps of the branch the trigger picks, in flow order, each on its own FlowMap node', () => {
    const nodes = new Set(corrective.flow.nodes.map((n) => n.id))
    for (const q of fixtures.questions.keys()) {
      for (const [action, params] of Object.entries(ON) as [Action, CorrectiveParams][]) {
        const trace = run(q, params)
        if (q === 'themes' && action === 'correct') {
          expect(actionOf(trace)).toBe('ambiguous') // every themes chunk scores under 0.01
          continue
        }
        expect(actionOf(trace)).toBe(action)
        expect(ids(trace)).toEqual(PATH[action])
        expect(trace.steps.every((s) => s.nodeId === s.id && nodes.has(s.nodeId))).toBe(true)
      }
    }
    expect(corrective.flow.nodes.map((n) => n.id)).toEqual([...CORRECTIVE_STEP_IDS])
  })

  it('runs every question at every pair of thresholds the controls allow, and the trigger agrees with the rules', () => {
    const reached = new Map<string, Set<Action>>()
    for (const q of fixtures.questions.keys()) {
      const scores = payload(run(q), 'evaluate', 'ranking').rows.map((r) => r.score)
      const seen = new Set<Action>()
      for (let lo = 0; lo < 100; lo += 3) {
        for (let hi = lo + 1; hi <= 100; hi += 3) {
          const t = { lower: lo / 100, upper: hi / 100 }
          const trace = run(q, t)
          expect(actionOf(trace)).toBe(triggerAction(scores, t))
          expect(ids(trace)).toEqual(PATH[actionOf(trace)])
          seen.add(actionOf(trace))
        }
      }
      reached.set(q, seen)
    }
    for (const [q, seen] of reached) expect([q, [...seen].sort()]).toEqual([q, q === 'themes' ? ['ambiguous', 'incorrect'] : ['ambiguous', 'correct', 'incorrect']])
  })

  it('labels where each step comes from', () => {
    expect(Object.fromEntries(run('error-code', ON.ambiguous).steps.map((s) => [s.id, s.provenance]))).toEqual({
      embed: 'precomputed',
      retrieve: 'live',
      evaluate: 'precomputed',
      decide: 'live',
      split: 'precomputed',
      'score-strips': 'precomputed',
      'filter-strips': 'live',
      rewrite: 'scripted',
      'web-search': 'scripted',
      'score-web': 'precomputed',
      'filter-web': 'live',
      prompt: 'live',
      generate: 'scripted',
      triad: 'live',
    })
  })

  it('retrieves with the real cosine as Naive does, and sends the top 5 to the evaluator', () => {
    const trace = run('battery')
    const retrieve = payload(trace, 'retrieve', 'ranking')
    const q = getQuery(fixtures, 'battery')
    expect(retrieve.rows).toHaveLength(chunks.length)
    for (const row of retrieve.rows) expect(row.score).toBe(cosine(q.vector, byId.get(row.id)?.vector ?? []))
    expect(retrieve.cut).toEqual({ k: RETRIEVE_K, param: 'top-k', to: 'evaluator' })
    expect(retrieve.rows.slice(0, 2).map((r) => r.id)).toEqual(payload(naive.run('battery', { chunkSize: 'M', topK: 2 }, fixtures), 'top-k', 'ranking').rows.slice(0, 2).map((r) => r.id))
  })

  it('scores the retrieved chunks with the precomputed reranker, and the trigger places each against the thresholds', () => {
    for (const q of fixtures.questions.keys()) {
      const trace = run(q)
      const retrieved = payload(trace, 'retrieve', 'ranking').rows.slice(0, RETRIEVE_K)
      const evaluated = payload(trace, 'evaluate', 'ranking')
      const scores = getRerankScores(fixtures, q)
      expect(new Set(evaluated.rows.map((r) => r.id))).toEqual(new Set(retrieved.map((r) => r.id)))
      for (const row of evaluated.rows) {
        expect(row.score).toBe(scores.get(row.id as ChunkId))
        expect(row.before).toBe(retrieved.find((r) => r.id === row.id)?.rank)
      }
      expect(evaluated.rows.map((r) => r.score)).toEqual([...evaluated.rows.map((r) => r.score)].sort((a, b) => b - a))
      const trigger = payload(trace, 'decide', 'trigger')
      expect(trigger.thresholds).toEqual(DEFAULT_THRESHOLDS)
      expect(trigger.rows.map((r) => [r.id, r.score])).toEqual(evaluated.rows.map((r) => [r.id, r.score]))
      for (const row of trigger.rows) expect(row.zone).toBe(row.score > 0.6 ? 'above' : row.score < 0.15 ? 'below' : 'between')
    }
  })

  it('splits every retrieved chunk into strips on its real text, and scores and filters them by the paper', () => {
    for (const q of ['battery', 'error-code', 'multi-hop']) {
      const trace = run(q, ON.ambiguous)
      const split = payload(trace, 'split', 'strips')
      expect(split.chunks.map((c) => c.id)).toEqual(payload(trace, 'retrieve', 'ranking').rows.slice(0, RETRIEVE_K).map((r) => r.id))
      for (const c of split.chunks) {
        const chunk = byId.get(c.id)
        expect(c.text).toBe(chunk?.text)
        expect(c.strips.map((s) => c.text.slice(s.start, s.end))).toEqual(getStrips(fixtures, c.id).map((s) => s.text))
      }
      const scored = payload(trace, 'score-strips', 'ranking')
      const filtered = payload(trace, 'filter-strips', 'ranking')
      expect(scored.rows.length).toBe(split.chunks.reduce((n, c) => n + c.strips.length, 0))
      for (const row of scored.rows) expect(row.score).toBe(getStripScore(fixtures, q, row.id as StripId))
      expect(scored.cut).toBeNull()
      expect(filtered.rows).toEqual(scored.rows)
      expect(filtered.cut).toEqual({ k: STRIP_FILTER.topK, param: 'top-k', to: 'llm', min: { value: STRIP_FILTER.min, param: 'เกณฑ์กรอง' } })
    }
  })

  it('rewrites the question into a registered query, and scores the web paragraphs against the original question', () => {
    for (const q of fixtures.questions.keys()) {
      const trace = run(q, ON.incorrect)
      const rewrite = payload(trace, 'rewrite', 'rewrite')
      const generated = fixtures.generated.get(rewrite.query.id as QueryId)
      expect(generated?.from).toBe(q)
      expect(rewrite.query.text).toBe(generated?.text)
      const search = payload(trace, 'web-search', 'web-search')
      expect(search.query).toBe(rewrite.query.text)
      expect(search.pages.map((p) => p.id)).toEqual(getSearchResults(fixtures, rewrite.query.id as QueryId).map((p) => p.id))
      const web = payload(trace, 'score-web', 'ranking')
      for (const row of web.rows) {
        expect(row.score).toBe(getStripScore(fixtures, q, row.id as StripId))
        expect(row.site).toMatch(/\.example$/)
      }
    }
  })

  it('puts the kept strips into the prompt in document order: internal knowledge first, then external', () => {
    for (const q of fixtures.questions.keys()) {
      for (const params of [ON.correct, ON.ambiguous, ON.incorrect, DEFAULT_THRESHOLDS]) {
        const trace = run(q, params)
        const kept = (step: string) => {
          if (!trace.steps.some((s) => s.id === step)) return []
          const rows = payload(trace, step, 'ranking').rows
          const keep = new Set(rows.filter((r) => stripFate(r.score, r.rank, STRIP_FILTER) === 'kept').map((r) => r.id))
          const order = step === 'filter-strips' ? payload(trace, 'split', 'strips').chunks.flatMap((c) => c.strips.map((s) => s.id)) : payload(trace, 'web-search', 'web-search').pages.flatMap((p) => p.paragraphs.map((s) => s.id))
          return order.filter((id) => keep.has(id))
        }
        const prompt = payload(trace, 'prompt', 'prompt')
        expect(prompt.parts[0]).toEqual({ kind: 'instruction', text: PROMPT_INSTRUCTION })
        expect(prompt.parts.filter((p) => p.kind === 'chunk').map((p) => p.id)).toEqual(kept('filter-strips'))
        expect(prompt.parts.filter((p) => p.kind === 'web').map((p) => p.id)).toEqual(kept('filter-web'))
        expect(prompt.parts.at(-1)).toEqual({ kind: 'question', text: getQuery(fixtures, q).text })
        expect(prompt.unit).toBe('strip')
      }
    }
  })

  it('counts the rewrite as an LLM call', () => {
    expect(payload(run('battery', ON.correct), 'generate', 'answer').llmCalls).toBe(1)
    expect(payload(run('battery', ON.ambiguous), 'generate', 'answer').llmCalls).toBe(2)
    expect(payload(run('battery', ON.incorrect), 'generate', 'answer').llmCalls).toBe(2)
  })

  it('throws for a query without a fixture, a question without a rewrite, and thresholds the controls cannot hold', () => {
    expect(() => run('no-such-question')).toThrow(UnknownQueryError)
    const noRewrite: Fixtures = { ...fixtures, generated: new Map([...fixtures.generated].filter(([, g]) => g.from !== 'battery')) }
    expect(() => run('battery', ON.incorrect, noRewrite)).toThrow(/no rewrite registered for "battery"/)
    expect(() => run('battery', ON.correct, noRewrite)).not.toThrow() // Correct never needs the rewrite
    const noFixture: Fixtures = { ...fixtures, queries: new Map([...fixtures.queries].filter(([id]) => id !== 'themes/rewrite')) }
    expect(() => run('themes', ON.incorrect, noFixture)).toThrow(UnknownQueryError)
    expect(() => getStripScore(fixtures, 'battery', 'no-such-strip' as StripId)).toThrow()
    for (const bad of [
      { lower: 0.6, upper: 0.6 },
      { lower: 0.7, upper: 0.6 },
      { lower: -0.01, upper: 0.6 },
      { lower: 0.1, upper: 1.01 },
      { lower: 0.155, upper: 0.6 },
      { lower: Number.NaN, upper: 0.6 },
    ]) {
      expect(() => run('battery', bad)).toThrow()
    }
  })

  it('lasts long enough for the typing reveal of the answer', () => {
    const trace = run('not-in-corpus')
    expect(trace.steps.find((s) => s.id === 'generate')?.durationMs).toBeGreaterThan(payload(trace, 'generate', 'answer').tokens.length * 80)
  })
})
