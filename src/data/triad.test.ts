// The RAG Triad step on every pipeline × question, read from the traces the site plays, and the lessons AGENTS.md
// promises for it, at the thresholds the chart shows.
// Set TRIAD_REPORT=<file> to write every run's step there, for setting thresholds.

import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { PayloadOf, Trace } from '../engine/types'
import { agentic } from '../pipelines/agentic'
import { corrective, DEFAULT_THRESHOLDS } from '../pipelines/corrective'
import { graph } from '../pipelines/graph'
import { hybrid } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { TRIAD_STEP_ID } from '../pipelines/triad'
import { contextLowDespiteEvidence, TRIAD_THRESHOLDS, triadLegs } from '../retrieval/triad'
import { fixtures } from './fixtures'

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

function triadRun(label: string, queryId: string) {
  const run = RUNS.find((r) => r.label === label)
  if (!run) throw new Error(`no run ${label}`)
  const trace = run.trace(queryId)
  const last = trace.steps.at(-1)
  if (last?.id !== TRIAD_STEP_ID || last.payload.kind !== 'triad') throw new Error(`${label}: the trace does not end in the Triad`)
  const answer = trace.steps.find((s) => s.id === 'generate')?.payload as PayloadOf<'answer'>
  const triad = last.payload
  const mean = triad.context.reduce((a, c) => a + c.score, 0) / triad.context.length
  return { run: label, question: queryId, verdict: answer.verdict, answerText: answer.tokens.join(''), triad, legs: triadLegs(triad), contextMean: mean }
}

describe('RAG Triad step', () => {
  const rows = RUNS.flatMap(({ label }) => [...fixtures.questions.keys()].map((q) => triadRun(label, q)))

  it('ends every trace and judges the answer the generate step shows', () => {
    for (const r of rows) expect(r.triad.answer, `${r.run} ${r.question}`).toBe(r.answerText)
    const out = process.env.TRIAD_REPORT
    if (out) writeFileSync(out, JSON.stringify(rows, null, 1))
  })

  // A context can be empty (CRAG that keeps nothing); then only a fallback, which has no claims, can answer.
  it('every claim has a context item to be checked against', () => {
    for (const r of rows) for (const c of r.triad.claims) expect(c.best, `${r.run} ${r.question} ${c.text}`).not.toBeNull()
  })
})

describe('RAG Triad lessons', () => {
  it("the context threshold is Corrective's lower one: the same judge's line for irrelevant", () => {
    expect(TRIAD_THRESHOLDS.context).toBe(DEFAULT_THRESHOLDS.lower)
  })

  it('Naive on not-in-corpus: the answer is relevant but not grounded, and the claim that answers is unsupported', () => {
    const r = triadRun('naive', 'not-in-corpus')
    expect(r.legs.answer).toBeGreaterThan(0.9)
    expect(r.legs.grounded.score).toBeLessThanOrEqual(0.5)
    const answering = r.triad.claims.find((c) => c.text.includes('แผงโซลาร์เซลล์'))
    expect(answering?.best?.score).toBeLessThan(TRIAD_THRESHOLDS.claim)
  })

  it('Corrective on not-in-corpus: context relevance and groundedness both higher than Naive', () => {
    const naiveRun = triadRun('naive', 'not-in-corpus')
    const crag = triadRun('corrective', 'not-in-corpus')
    expect(crag.legs.context.score).toBeGreaterThan(naiveRun.legs.context.score ?? 0)
    expect(crag.legs.grounded.score).toBeGreaterThan(naiveRun.legs.grounded.score ?? 0)
  })

  it('Naive on multi-hop: fully grounded, yet only half the evidence', () => {
    const r = triadRun('naive', 'multi-hop')
    expect(r.legs.grounded.score).toBe(1)
    expect(r.triad.evidence).toEqual({ found: 1, total: 2 })
  })

  it("Hybrid on error-code: the reranker's mistake raises context relevance while the answer goes wrong", () => {
    const plain = triadRun('hybrid', 'error-code')
    const reranked = triadRun('hybrid rerank', 'error-code')
    expect(reranked.legs.context.score).toBeGreaterThan(plain.legs.context.score ?? 0)
    expect(reranked.contextMean).toBeGreaterThan(plain.contextMean)
    expect(plain.verdict).toBe('correct')
    expect(reranked.verdict).toBe('wrong')
    expect(reranked.legs.answer).toBeLessThan(plain.legs.answer)
  })

  it('a correct answer whose evidence is in the context is fully grounded wherever it is given', () => {
    const correct = [...fixtures.answers.values()].flat().find((a) => a.id === 'battery-all-modes')?.text
    expect(correct).toBeDefined()
    for (const { label } of RUNS) {
      const r = triadRun(label, 'battery')
      if (r.triad.answer === correct) expect(r.legs.grounded.score, label).toBe(1)
    }
  })

  it('context relevance can be low while every span the answer needs is in the context, and the scene says why', () => {
    // themes: each ticket alone looks unrelated to "what do customers complain about most"; together they answer it
    for (const label of ['naive L k8', 'graph global']) {
      const r = triadRun(label, 'themes')
      expect(r.verdict, label).toBe('correct')
      expect(contextLowDespiteEvidence(r.legs.context, r.triad.evidence), label).toBe(true)
    }
    // Naive on not-in-corpus retrieved the wrong topic: low, with no evidence to excuse it
    const wrong = triadRun('naive', 'not-in-corpus')
    expect(contextLowDespiteEvidence(wrong.legs.context, wrong.triad.evidence)).toBe(false)
  })
})
