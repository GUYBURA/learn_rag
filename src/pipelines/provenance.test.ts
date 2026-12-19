import { describe, expect, it } from 'vitest'
import { fixtures } from '../data/fixtures'
import type { Provenance, Trace } from '../engine/types'
import { agentic } from './agentic'
import { corrective } from './corrective'
import { graph } from './graph'
import { hybrid } from './hybrid'
import { naive } from './naive'

// AGENTS.md rule 2: live = computed in the browser, precomputed = computed ahead of time by tools/, scripted = written
// by hand. The RAG Triad step is live: it counts shares against thresholds in the browser; its scene labels the
// scripted claims and precomputed scores inside it. This pins the badge of every step to where its data really comes from, so a step cannot be relabelled
// without this table changing.
const L = 'live'
const P = 'precomputed'
const S = 'scripted'
const EXPECTED: Record<string, Record<string, Provenance | readonly Provenance[]>> = {
  naive: { load: S, chunk: P, embed: P, store: P, 'embed-query': P, score: L, 'top-k': L, prompt: L, generate: S, triad: L },
  hybrid: { tokenize: P, embed: P, bm25: L, dense: L, 'fuse-rrf': L, rerank: [L, P], 'top-k': L, prompt: L, generate: S, triad: L }, // rerank: L when off (passes through), P when on
  corrective: {
    embed: P, retrieve: L, evaluate: P, decide: L, split: P, 'score-strips': P, 'filter-strips': L,
    rewrite: S, 'web-search': S, 'score-web': P, 'filter-web': L, prompt: L, generate: S, triad: L,
  },
  agentic: { embed: P, think: S, act: [L, S], observe: L, judge: S, prompt: L, generate: S, triad: L }, // act: search_docs is live, the other tools are scripted
  graph: {
    chunks: P, extract: S, merge: P, communities: P, reports: S, // extraction and report text are written by hand; the merge and Leiden run in tools/
    match: L, expand: L, context: L, prompt: L, map: S, filter: L, reduce: L, generate: S, triad: L,
  },
}

const traces = (): [string, Trace][] =>
  [...fixtures.questions.keys()].flatMap((q): [string, Trace][] => [
    ['naive', naive.run(q, naive.defaultParams, fixtures)],
    ['hybrid', hybrid.run(q, hybrid.defaultParams, fixtures)],
    ['hybrid', hybrid.run(q, { ...hybrid.defaultParams, rerank: true }, fixtures)],
    ['corrective', corrective.run(q, corrective.defaultParams, fixtures)],
    ['agentic', agentic.run(q, agentic.defaultParams, fixtures)],
    ['graph', graph.run(q, { mode: 'local', level: 0 }, fixtures)],
    ['graph', graph.run(q, { mode: 'global', level: 0 }, fixtures)],
  ])

describe('provenance badges', () => {
  it('every step of every pipeline carries the provenance of where its data comes from', () => {
    for (const [pipeline, trace] of traces()) {
      for (const step of trace.steps) {
        const expected = EXPECTED[pipeline]?.[step.id.replace(/^i\d-/, '')]
        if (expected === undefined) throw new Error(`${pipeline} has a step ${step.id} this table does not know`)
        const allowed = Array.isArray(expected) ? expected : [expected]
        expect(allowed, `${pipeline}/${trace.queryId}/${step.id}`).toContain(step.provenance)
      }
    }
  })
})
