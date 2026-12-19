// The RAG Triad on every pipeline × question, from the real final context and the answer each run chooses.
// Set TRIAD_REPORT=<file> to write every run's raw judge scores there, for setting thresholds.

import { writeFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Trace } from '../engine/types'
import { agentic } from '../pipelines/agentic'
import { corrective, DEFAULT_THRESHOLDS } from '../pipelines/corrective'
import { chooseAnswer, inContext, type Passage } from '../pipelines/generate'
import { graph } from '../pipelines/graph'
import { hybrid } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { bestSupport, share, TRIAD_THRESHOLDS } from '../retrieval/triad'
import { fixtures, getAnswerScore, getClaims, getContextScore } from './fixtures'
import type { QueryId } from './types'

// generate() is where a run's context meets its answer; record what each call received.
const calls = vi.hoisted(() => [] as { context: readonly Passage[]; budgetSpent: boolean }[])
vi.mock('../pipelines/generate', async (original) => {
  const m = await original<typeof import('../pipelines/generate')>()
  return {
    ...m,
    generate: (...args: Parameters<typeof m.generate>) => {
      calls.push({ context: args[2], budgetSpent: args[5] ?? false })
      return m.generate(...args)
    },
  }
})

// The items the LLM reads: the prompt's passages, or, in global search, the reports whose partial answers it reduces.
function judged(trace: Trace): string[] {
  for (const step of [...trace.steps].reverse()) {
    const p = step.payload
    if (p.kind === 'prompt') return p.parts.flatMap((part) => ('id' in part ? [part.id] : []))
    if (p.kind === 'report-reduce') return p.partials.map((r) => r.id)
  }
  throw new Error(`${trace.pipeline}: no prompt in the trace`)
}

const RUNS: { label: string; trace: (q: string) => Trace }[] = [
  { label: 'naive', trace: (q) => naive.run(q, naive.defaultParams, fixtures) },
  { label: 'naive L k8', trace: (q) => naive.run(q, { chunkSize: 'L', topK: 8 }, fixtures) },
  { label: 'hybrid', trace: (q) => hybrid.run(q, hybrid.defaultParams, fixtures) },
  { label: 'hybrid rerank', trace: (q) => hybrid.run(q, { ...hybrid.defaultParams, rerank: true }, fixtures) },
  { label: 'corrective', trace: (q) => corrective.run(q, corrective.defaultParams, fixtures) },
  { label: 'agentic', trace: (q) => agentic.run(q, agentic.defaultParams, fixtures) },
  { label: 'graph local', trace: (q) => graph.run(q, graph.defaultParams, fixtures) },
  { label: 'graph global', trace: (q) => graph.run(q, { ...graph.defaultParams, mode: 'global' }, fixtures) },
]

function triadRun(label: string, trace: (q: string) => Trace, queryId: QueryId) {
  calls.length = 0
  const items = judged(trace(queryId))
  const call = calls.at(-1)
  if (!call) throw new Error(`${label}: generate was not called`)
  const answers = fixtures.answers.get(queryId) ?? []
  const answer = chooseAnswer(answers, call.context, call.budgetSpent)
  const full = answers.find((a) => a.verdict === 'correct' && a.requiresEvidence.length > 0)
  const spans = full?.requiresEvidence ?? []
  return {
    run: label,
    question: queryId,
    answer: answer.id,
    verdict: answer.verdict,
    context: items.map((id) => ({ id, score: getContextScore(fixtures, queryId, id) })),
    claims: getClaims(fixtures, answer.id).map((c) => ({ text: c.text, best: bestSupport(c.scores, items) })),
    answerRelevance: getAnswerScore(fixtures, answer.id),
    evidence: { found: spans.filter((s) => inContext(s, call.context)).length, total: spans.length },
  }
}

describe('RAG Triad report', () => {
  const rows = RUNS.flatMap(({ label, trace }) => [...fixtures.questions.keys()].map((q) => triadRun(label, trace, q)))

  // A context can be empty (CRAG that keeps nothing); then only a fallback, which has no claims, can answer.
  it('every run has scores for its whole context, every claim and the answer', () => {
    for (const r of rows) {
      for (const c of r.claims) expect(c.best, `${r.run} ${r.question} ${c.text}`).not.toBeNull()
    }
    const out = process.env.TRIAD_REPORT
    if (out) writeFileSync(out, JSON.stringify(rows, null, 1))
  })
})

// The lessons AGENTS.md promises for the evaluate step, at the thresholds the chart shows.
describe('RAG Triad lessons', () => {
  const { context: T_CONTEXT, claim: T_CLAIM } = TRIAD_THRESHOLDS
  const legs = (label: string, queryId: string) => {
    const run = RUNS.find((r) => r.label === label)
    if (!run) throw new Error(`no run ${label}`)
    const r = triadRun(label, run.trace, queryId as QueryId)
    const scores = r.context.map((c) => c.score)
    return {
      ...r,
      contextShare: share(scores, T_CONTEXT).score ?? 0,
      contextMean: scores.reduce((a, b) => a + b, 0) / scores.length,
      grounded: share(r.claims.map((c) => c.best?.score ?? 0), T_CLAIM).score ?? 0,
    }
  }

  it("the context threshold is Corrective's lower one: the same judge's line for irrelevant", () => {
    expect(T_CONTEXT).toBe(DEFAULT_THRESHOLDS.lower)
  })

  it('Naive on not-in-corpus: the answer is relevant but not grounded, and the claim that answers is unsupported', () => {
    const r = legs('naive', 'not-in-corpus')
    expect(r.answerRelevance).toBeGreaterThan(0.9)
    expect(r.grounded).toBeLessThanOrEqual(0.5)
    const answering = r.claims.find((c) => c.text.includes('แผงโซลาร์เซลล์'))
    expect(answering?.best?.score).toBeLessThan(T_CLAIM)
  })

  it('Corrective on not-in-corpus: context relevance and groundedness both higher than Naive', () => {
    const naiveRun = legs('naive', 'not-in-corpus')
    const crag = legs('corrective', 'not-in-corpus')
    expect(crag.contextShare).toBeGreaterThan(naiveRun.contextShare)
    expect(crag.grounded).toBeGreaterThan(naiveRun.grounded)
  })

  it('Naive on multi-hop: fully grounded, yet only half the evidence', () => {
    const r = legs('naive', 'multi-hop')
    expect(r.grounded).toBe(1)
    expect(r.evidence).toEqual({ found: 1, total: 2 })
  })

  it("Hybrid on error-code: the reranker's mistake raises context relevance while the answer goes wrong", () => {
    const plain = legs('hybrid', 'error-code')
    const reranked = legs('hybrid rerank', 'error-code')
    expect(reranked.contextShare).toBeGreaterThan(plain.contextShare)
    expect(reranked.contextMean).toBeGreaterThan(plain.contextMean)
    expect(plain.verdict).toBe('correct')
    expect(reranked.verdict).toBe('wrong')
    expect(reranked.answerRelevance).toBeLessThan(plain.answerRelevance)
  })

  it('a correct answer whose evidence is in the context is fully grounded wherever it is given', () => {
    for (const { label } of RUNS) {
      const r = legs(label, 'battery')
      if (r.answer === 'battery-all-modes') expect(r.grounded, label).toBe(1)
    }
  })
})
