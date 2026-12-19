import { describe, expect, it } from 'vitest'
import { agentic } from '../pipelines/agentic'
import { corrective } from '../pipelines/corrective'
import { graph } from '../pipelines/graph'
import { hybrid } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { flowSegments, type Segment } from './FlowMap'

const shape = (segments: Segment[]) =>
  segments.map((s) => (s.kind === 'node' ? s.node.id : s.kind === 'loop' ? { loop: s.nodes.map((n) => n.id), again: s.again, exit: s.exit } : s.lanes.map((lane) => lane.map((n) => n.id))))

describe('flowSegments', () => {
  it('lays a straight pipeline out one stage after another', () => {
    expect(shape(flowSegments(naive.flow, 'Query'))).toEqual(naive.flow.nodes.filter((n) => n.group === 'Query').map((n) => n.id))
  })

  it('stacks stages that run side by side, then the stage they join into', () => {
    expect(shape(flowSegments(hybrid.flow, 'Indexing'))).toEqual([[['tokenize'], ['embed']]])
    expect(shape(flowSegments(hybrid.flow, 'Query'))).toEqual([[['bm25'], ['dense']], 'fuse-rrf', 'rerank', 'top-k', 'prompt', 'generate', 'triad'])
  })

  it("puts CRAG's two paths in lanes from the trigger to the prompt", () => {
    expect(shape(flowSegments(corrective.flow, 'Query'))).toEqual([
      'retrieve',
      'evaluate',
      'decide',
      [
        ['split', 'score-strips', 'filter-strips'],
        ['rewrite', 'web-search', 'score-web', 'filter-web'],
      ],
      'prompt',
      'generate',
      'triad',
    ])
  })

  it("wraps the agent's round in a loop, labelled with when it goes round again and when it leaves", () => {
    expect(shape(flowSegments(agentic.flow, 'Indexing'))).toEqual(['embed'])
    expect(shape(flowSegments(agentic.flow, 'Query'))).toEqual([
      { loop: ['think', 'act', 'observe', 'judge'], again: 'ยังไม่พอ', exit: 'พอแล้ว หรือครบรอบ' },
      'prompt',
      'generate',
      'triad',
    ])
  })

  it("lays Graph RAG's local and global search side by side, joining at generate, then the Triad", () => {
    expect(shape(flowSegments(graph.flow, 'Indexing'))).toEqual(['chunks', 'extract', 'merge', 'communities', 'reports'])
    expect(shape(flowSegments(graph.flow, 'Query'))).toEqual([
      [
        ['match', 'expand', 'context', 'prompt'],
        ['map', 'filter', 'reduce'],
      ],
      'generate',
      'triad',
    ])
  })

  it('refuses a loop whose body is not a single line of stages', () => {
    const flow = structuredClone(agentic.flow)
    flow.edges.push({ from: 'think', to: 'observe' })
    expect(() => flowSegments(flow, 'Query')).toThrow()
  })
})
