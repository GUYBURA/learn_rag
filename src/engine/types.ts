import type { Fixtures } from '../data/types'

export type Provenance = 'live' | 'precomputed' | 'scripted'

export type PipelineId = 'naive' | 'hybrid' | 'corrective' | 'agentic' | 'graph'

// One variant per scene. Each phase adds the kinds its pipeline needs.
export type StepPayload = {
  kind: 'document'
  title: string
  text: string
}

export type Step = {
  id: string // unique within a trace and stable, e.g. 'fuse-rrf', 'i2-act'; used in URLs and tests
  nodeId: string // node highlighted on the FlowMap
  iteration?: number // agent loop round
  provenance: Provenance
  durationMs: number // at 1x speed
  payload: StepPayload
}

export type Trace = { pipeline: PipelineId; queryId: string; steps: Step[] }

export type FlowNode = { id: string; label: string }
export type FlowEdge = { from: string; to: string }
export type FlowGraph = { nodes: FlowNode[]; edges: FlowEdge[] }

export type Pipeline<P> = {
  id: PipelineId
  flow: FlowGraph
  defaultParams: P
  run(queryId: string, params: P, data: Fixtures): Trace // pure, sync
}
