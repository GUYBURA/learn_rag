import { describe, expect, it } from 'vitest'
import { UnknownQueryError, fixtures, getQuery } from '../../data/fixtures'
import { MAX_AGENT_ROUNDS, type AgentPlan, type Fixtures, type QueryId } from '../../data/types'
import type { PayloadKind, PayloadOf, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { rankByScore } from '../../retrieval/rank'
import { LLM_CALLS as NAIVE_LLM_CALLS } from '../naive'
import { AGENTIC_STEP_IDS, agentic, DEFAULT_ITERATIONS, LOOP_NODES, SEARCH_K } from '.'

function payload<K extends PayloadKind>(trace: Trace, stepId: string, kind: K): PayloadOf<K> {
  const p = trace.steps.find((s) => s.id === stepId)?.payload
  if (p?.kind !== kind) throw new Error(`step ${stepId} has no ${kind} payload`)
  return p as PayloadOf<K>
}

const run = (q: string, maxIterations = DEFAULT_ITERATIONS, data: Fixtures = fixtures) => agentic.run(q, { maxIterations }, data)
const BUDGETS = Array.from({ length: MAX_AGENT_ROUNDS }, (_, i) => i + 1)
const plan = (q: string) => fixtures.plans.get(q as QueryId) as AgentPlan
const roundsRun = (t: Trace) => Math.max(0, ...t.steps.map((s) => s.iteration ?? 0))

describe('agentic run()', () => {
  it('defaults to 3 rounds at most, and has a plan for every question', () => {
    expect(agentic.defaultParams).toEqual({ maxIterations: 3 })
    expect([...fixtures.plans.keys()].sort()).toEqual([...fixtures.questions.keys()].sort())
  })

  it('is pure: the same input gives the same trace', () => {
    for (const q of fixtures.questions.keys()) for (const b of BUDGETS) expect(run(q, b)).toEqual(run(q, b))
  })

  it('plays each round as think, act, observe, judge, each step on its own node and marked with its round', () => {
    for (const q of fixtures.questions.keys()) {
      for (const b of BUDGETS) {
        const t = run(q, b)
        const n = roundsRun(t)
        expect(n).toBe(Math.min(b, plan(q).rounds.length))
        const rounds = Array.from({ length: n }, (_, i) => LOOP_NODES.map((node) => `i${i + 1}-${node}`)).flat()
        expect(t.steps.map((s) => s.id)).toEqual(['embed', ...rounds, 'prompt', 'generate', 'triad'])
        for (const s of t.steps) {
          expect(AGENTIC_STEP_IDS).toContain(s.id)
          const m = /^i(\d)-(\w+)$/.exec(s.id)
          expect(s.iteration).toBe(m ? Number(m[1]) : undefined)
          expect(s.nodeId).toBe(m ? m[2] : s.id)
          expect(agentic.flow.nodes.map((x) => x.id)).toContain(s.nodeId)
        }
      }
    }
  })

  it('loops only while the agent judges the context not enough, and stops at the budget', () => {
    for (const q of fixtures.questions.keys()) {
      for (const b of BUDGETS) {
        const t = run(q, b)
        const n = roundsRun(t)
        for (let i = 1; i <= n; i++) {
          const judge = payload(t, `i${i}-judge`, 'agent-judge')
          const enough = plan(q).rounds[i - 1]?.judgment.enough
          expect(judge.next).toBe(enough ? 'answer' : i < b ? 'loop' : 'budget-spent')
          expect(judge.round).toMatchObject({ iteration: i, budget: b })
        }
        const answer = payload(t, 'generate', 'answer')
        const spent = payload(t, `i${n}-judge`, 'agent-judge').next === 'budget-spent'
        const shown = fixtures.answers.get(q as never)?.find((a) => a.text === answer.tokens.join(''))
        expect(shown?.budgetSpent, `${q} at ${b}`).toBe(spent)
      }
    }
  })

  it('counts two LLM calls a round (think and judge) and one for the answer, against Naive\'s one', () => {
    for (const q of fixtures.questions.keys()) {
      for (const b of BUDGETS) {
        const t = run(q, b)
        const n = roundsRun(t)
        for (let i = 1; i <= n; i++) {
          expect(payload(t, `i${i}-think`, 'agent-think').round.llmCalls).toBe(2 * i - 1)
          expect(payload(t, `i${i}-judge`, 'agent-judge').round.llmCalls).toBe(2 * i)
        }
        const a = payload(t, 'generate', 'answer')
        expect(a.llmCalls).toBe(2 * n + 1)
        expect(a.baseline).toEqual({ label: 'Naive', llmCalls: NAIVE_LLM_CALLS })
      }
    }
    expect(NAIVE_LLM_CALLS).toBe(1)
  })

  it('labels where each step comes from: search_docs and the context are live, the agent\'s words are scripted', () => {
    const t = run('not-in-corpus', 2)
    const prov = Object.fromEntries(t.steps.map((s) => [s.id, s.provenance]))
    expect(prov).toMatchObject({
      embed: 'precomputed',
      'i1-think': 'scripted',
      'i1-act': 'scripted', // lookup_product
      'i1-observe': 'live',
      'i1-judge': 'scripted',
      'i2-act': 'scripted', // web_search
      prompt: 'live',
      generate: 'scripted',
    })
    expect(run('multi-hop', 2).steps.find((s) => s.id === 'i2-act')?.provenance).toBe('live')
  })

  it('search_docs ranks every M chunk with the real cosine and keeps the top 2', () => {
    for (const q of fixtures.questions.keys()) {
      const t = run(q, MAX_AGENT_ROUNDS)
      plan(q).rounds.forEach((round, i) => {
        if (round.call.tool !== 'search_docs') return
        const tool = payload(t, `i${i + 1}-act`, 'tool-call')
        if (tool.result.kind !== 'ranking') throw new Error('search_docs returns a ranking')
        const query = getQuery(fixtures, round.call.query)
        const expected = rankByScore(fixtures.chunks.M, (c) => cosine(query.vector, c.vector))
        expect(tool.input).toBe(query.text)
        expect(tool.result.rows.map((r) => [r.id, r.score])).toEqual(expected.map((r) => [r.item.id, r.score]))
        expect(tool.result.cut).toEqual({ k: SEARCH_K, param: 'top-k', to: 'context' })
      })
    }
    expect(SEARCH_K).toBe(2)
  })

  it('adds each piece to the context once, in the order found, and the prompt holds exactly that context', () => {
    for (const q of fixtures.questions.keys()) {
      for (const b of BUDGETS) {
        const t = run(q, b)
        const n = roundsRun(t)
        const last = payload(t, `i${n}-observe`, 'context')
        const ids = last.items.map((x) => x.id)
        expect(new Set(ids).size).toBe(ids.length)
        expect(last.chars).toHaveLength(n)
        for (let i = 1; i < last.chars.length; i++) expect(last.chars[i]).toBeGreaterThanOrEqual(last.chars[i - 1] as number)
        expect(last.chars.at(-1)).toBe(last.items.reduce((s, x) => s + x.text.length, 0))
        const prompt = payload(t, 'prompt', 'prompt').parts.flatMap((p) => ('id' in p ? [p.id] : []))
        expect(prompt).toEqual(ids)
      }
    }
  })

  it('reports a piece found again as repeated, not added twice', () => {
    // multi-hop round 2 finds the FJ-700 product chunk again: it is already in the context from round 1
    const c = payload(run('multi-hop', 2), 'i2-observe', 'context')
    expect(c.repeated).toEqual([{ id: 'M:products:2', title: expect.any(String), round: 1 }])
    expect(c.items.map((x) => [x.id, x.round])).toEqual([
      ['M:products:2', 1],
      ['M:products:1', 1],
      ['M:suppliers:1', 2],
    ])
  })

  it('throws for a query without a fixture, a question without a plan, and a budget the control cannot hold', () => {
    expect(() => run('no-such-question')).toThrow(UnknownQueryError)
    const noFixture: Fixtures = { ...fixtures, queries: new Map([...fixtures.queries].filter(([id]) => id !== 'multi-hop/agent-2')) }
    expect(() => run('multi-hop', 2, noFixture)).toThrow(UnknownQueryError)
    expect(() => run('multi-hop', 1, noFixture)).not.toThrow() // round 2 never runs
    const noPlan: Fixtures = { ...fixtures, plans: new Map([...fixtures.plans].filter(([id]) => id !== 'battery')) }
    expect(() => run('battery', 3, noPlan)).toThrow(/no agent plan/)
    for (const bad of [0, 5, 2.5, Number.NaN]) expect(() => run('battery', bad)).toThrow(/max iterations/)
  })

  it('lasts long enough for the typing reveal of the answer', () => {
    const t = run('themes', 4)
    expect(t.steps.find((s) => s.id === 'generate')?.durationMs).toBeGreaterThan(payload(t, 'generate', 'answer').tokens.length * 80)
  })
})
