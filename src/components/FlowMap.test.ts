import { describe, expect, it } from 'vitest'
import { corrective } from '../pipelines/corrective'
import { hybrid } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { flowSegments, type Segment } from './FlowMap'

const shape = (segments: Segment[]) => segments.map((s) => (s.kind === 'node' ? s.node.id : s.lanes.map((lane) => lane.map((n) => n.id))))

describe('flowSegments', () => {
  it('lays a straight pipeline out one stage after another', () => {
    expect(shape(flowSegments(naive.flow, 'Query'))).toEqual(naive.flow.nodes.filter((n) => n.group === 'Query').map((n) => n.id))
  })

  it('stacks stages that run side by side, then the stage they join into', () => {
    expect(shape(flowSegments(hybrid.flow, 'Indexing'))).toEqual([[['tokenize'], ['embed']]])
    expect(shape(flowSegments(hybrid.flow, 'Query'))).toEqual([[['bm25'], ['dense']], 'fuse-rrf', 'rerank', 'top-k', 'prompt', 'generate'])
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
    ])
  })
})
