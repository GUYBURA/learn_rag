import { describe, expect, it } from 'vitest'
import { UnknownQueryError, fixtures, getQuery } from '../../data/fixtures'
import type { PayloadKind, PayloadOf, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { rankByScore } from '../../retrieval/rank'
import { LLM_CALLS as NAIVE_LLM_CALLS } from '../naive'
import { CONTEXT_CHARS, GRAPH_STEP_IDS, graph, LEVELS, MATCH_K, MODES, NO_PARTIAL, REDUCE_REPORTS, type GraphParams } from '.'

function payload<K extends PayloadKind>(trace: Trace, stepId: string, kind: K): PayloadOf<K> {
  const p = trace.steps.find((s) => s.id === stepId)?.payload
  if (p?.kind !== kind) throw new Error(`step ${stepId} has no ${kind} payload`)
  return p as PayloadOf<K>
}

const SETTINGS: GraphParams[] = MODES.flatMap((mode) => LEVELS.map((level) => ({ mode, level })))
const QUESTIONS = [...fixtures.questions.keys()]

describe('graph run()', () => {
  it('defaults to local search on the coarse level', () => {
    expect(graph.defaultParams).toEqual({ mode: 'local', level: 0 })
  })

  it('is pure: the same input gives the same trace', () => {
    for (const q of QUESTIONS) for (const p of SETTINGS) expect(graph.run(q, p, fixtures)).toEqual(graph.run(q, p, fixtures))
  })

  it('plays the shared indexing, then the steps of its mode, each on its own node of the flow', () => {
    for (const q of QUESTIONS) {
      for (const p of SETTINGS) {
        const t = graph.run(q, p, fixtures)
        expect(t.steps.map((s) => s.id)).toEqual([...GRAPH_STEP_IDS[p.mode]])
        for (const s of t.steps) expect(graph.flow.nodes.map((n) => n.id)).toContain(s.nodeId)
      }
    }
  })

  it('throws for a query without fixtures, and for params outside the controls', () => {
    expect(() => graph.run('no-such-query', graph.defaultParams, fixtures)).toThrow(UnknownQueryError)
    expect(() => graph.run('battery', { mode: 'drift' as never, level: 0 }, fixtures)).toThrow()
    expect(() => graph.run('battery', { mode: 'local', level: 2 as never }, fixtures)).toThrow()
  })

  it('counts indexing LLM calls from the data: one extraction per M chunk, one report per community of the level', () => {
    for (const p of SETTINGS) {
      const t = graph.run('battery', p, fixtures)
      expect(payload(t, 'extract', 'graph-build').llmCalls).toBe(fixtures.chunks.M.length)
      const reports = payload(t, 'reports', 'graph-communities')
      expect(reports.llmCalls).toEqual({ extract: fixtures.chunks.M.length, reports: fixtures.graph.levels[p.level]?.communities.length })
      expect(reports.baseline).toEqual({ label: 'Naive', llmCalls: 0 })
      expect(reports.communities.every((c) => c.report !== null)).toBe(true)
      expect(payload(t, 'communities', 'graph-communities').communities.every((c) => c.report === null)).toBe(true)
    }
    // the fine level has more communities, so more reports to write
    const calls = (level: 0 | 1) => payload(graph.run('battery', { mode: 'local', level }, fixtures), 'reports', 'graph-communities').llmCalls.reports
    expect(calls(1)).toBeGreaterThan(calls(0))
  })
})

describe('local search', () => {
  it('matches entities by cosine of their vectors with the question vector, and starts from the top few', () => {
    for (const q of QUESTIONS) {
      const t = graph.run(q, graph.defaultParams, fixtures)
      const query = getQuery(fixtures, q)
      const expected = rankByScore([...fixtures.graph.entities.values()], (e) => cosine(query.vector, e.vector))
      const match = payload(t, 'match', 'ranking')
      expect(match.rows.map((r) => [r.id, r.score])).toEqual(expected.map((r) => [r.item.id, r.score]))
      expect(match.cut?.k).toBe(MATCH_K)
      expect(payload(t, 'expand', 'graph-walk').seeds).toEqual(expected.slice(0, MATCH_K).map((r) => r.item.id))
    }
  })

  it('walks only relations that touch a seed, and keeps each part of the context within its share', () => {
    for (const q of QUESTIONS) {
      for (const level of LEVELS) {
        const t = graph.run(q, { mode: 'local', level }, fixtures)
        const walk = payload(t, 'expand', 'graph-walk')
        for (const r of walk.relations) expect(walk.seeds.includes(r.source) || walk.seeds.includes(r.target)).toBe(true)
        const context = payload(t, 'context', 'graph-context')
        expect(context.parts.reduce((n, p) => n + p.budget, 0)).toBeLessThanOrEqual(CONTEXT_CHARS)
        for (const part of context.parts) {
          const kept = part.items.filter((x) => x.kept)
          expect(kept.reduce((n, x) => n + x.chars, 0)).toBeLessThanOrEqual(part.budget)
          // filling stops at the first item that overflows: kept items are a prefix
          expect(part.items.slice(0, kept.length).every((x) => x.kept)).toBe(true)
        }
        // the prompt holds exactly the kept items, and calls the LLM once, as Naive does
        const ids = payload(t, 'prompt', 'prompt').parts.flatMap((p) => ('id' in p ? [p.id] : []))
        expect(ids).toEqual(context.parts.flatMap((p) => p.items.filter((x) => x.kept).map((x) => x.id)))
        expect(payload(t, 'generate', 'answer').llmCalls).toBe(NAIVE_LLM_CALLS)
      }
    }
  })
})

describe('global search', () => {
  it('maps every report of the level with its precomputed importance, and keeps the best few for the reduce', () => {
    for (const q of QUESTIONS) {
      for (const level of LEVELS) {
        const t = graph.run(q, { mode: 'global', level }, fixtures)
        const communities = fixtures.graph.levels[level]?.communities ?? []
        const map = payload(t, 'map', 'report-map')
        expect(map.rows.map((r) => r.id)).toEqual(communities.map((c) => c.reportId))
        for (const r of map.rows) expect(r.score).toBe(fixtures.graph.reportScores.get(q as never)?.get(r.id as never))
        const filter = payload(t, 'filter', 'ranking')
        expect(filter.cut?.k).toBe(REDUCE_REPORTS)
        // A report with nothing toward the question is dropped before the cut, as GraphRAG drops score-0 answers.
        for (const r of filter.rows) expect(r.dropped !== undefined, r.id).toBe(r.text === NO_PARTIAL)
        const answered = filter.rows.filter((r) => r.dropped === undefined)
        const reduce = payload(t, 'reduce', 'report-reduce')
        expect(reduce.partials.map((p) => p.id)).toEqual(answered.slice(0, REDUCE_REPORTS).map((r) => r.id))
        // With no partial left, GraphRAG makes no reduce call.
        expect(payload(t, 'generate', 'answer').llmCalls).toBe(communities.length + (answered.length > 0 ? 1 : 0))
      }
    }
  })

  it('has a partial answer for every report that holds something toward the question, whose evidence that report rests on', () => {
    // A report rests on the relations inside its community; a partial answer may quote only those.
    for (const p of fixtures.graph.partials) {
      const report = fixtures.graph.reports.get(p.reportId)
      const members = new Set<string>(report?.members)
      const quotes = fixtures.graph.relations.filter((r) => members.has(r.source) && members.has(r.target)).map((r) => r.evidence)
      for (const s of p.requiresEvidence) {
        expect(quotes.some((e) => e.docId === s.docId && e.start === s.start && e.end === s.end), `${p.queryId}/${p.reportId}: ${s.quote}`).toBe(true)
      }
    }
    const t = graph.run('not-in-corpus', { mode: 'global', level: 0 }, fixtures)
    expect(payload(t, 'map', 'report-map').rows.every((r) => r.partial === NO_PARTIAL)).toBe(true)
    expect(payload(t, 'reduce', 'report-reduce').partials).toEqual([])
  })
})
