import type { Fixtures, Verdict } from '../data/types'

export type { Verdict }

export type Provenance = 'live' | 'precomputed' | 'scripted'

export type PipelineId = 'naive' | 'hybrid' | 'corrective' | 'agentic' | 'graph'

export type Point = readonly [number, number]

// A quoted piece of a document, and whether the context sent to the LLM holds all of it.
export type EvidenceCheck = { docTitle: string; quote: string; inContext: boolean }

export type PromptPart =
  | { kind: 'instruction'; text: string }
  | { kind: 'chunk'; id: string; number: number; docTitle: string; text: string }
  | { kind: 'question'; text: string }

// One variant per scene. Scenes see only these plain shapes, never the data layer, so ids are plain strings.
// Every number in a payload comes from a real computation (live) or from tools/ (precomputed).
export type StepPayload =
  | { kind: 'document'; title: string; text: string }
  | { kind: 'documents'; docs: readonly { id: string; title: string; chars: number }[] }
  | {
      kind: 'chunking'
      chunkSize: string
      target: number // characters per chunk the splitter aims for
      overlap: number // characters each chunk aims to share with the previous one
      doc: { id: string; title: string; text: string }
      chunks: readonly { id: string; start: number; end: number }[] // of `doc`, in order
      totalDocs: number
      totalChunks: number
    }
  | {
      kind: 'vector-map'
      model: string
      dims: number
      points: readonly { id: string; docTitle: string; xy: Point }[] // 2D PCA, display only
      highlight: string | null // chunk id whose vector is sampled below
      query: { text: string; xy: Point } | null
      sample: { label: string; values: readonly number[] } // the first values of one full vector
    }
  | { kind: 'vector-store'; model: string; dims: number; rows: readonly { id: string; docTitle: string; head: readonly number[] }[] }
  | {
      kind: 'ranking'
      metric: string
      rows: readonly { id: string; docTitle: string; text: string; score: number; rank: number }[] // best first
      topK: number | null // null: scored, nothing cut yet
    }
  | { kind: 'prompt'; parts: readonly PromptPart[]; chars: number } // chars: length of the prompt text as sent
  | {
      kind: 'answer'
      tokens: readonly string[] // word pieces from tools/; revealed one at a time, never per character
      verdict: Verdict
      note: string
      basis: readonly EvidenceCheck[] // what this answer was written from
      gold: readonly EvidenceCheck[] // what a full answer needs
      llmCalls: number
    }

export type PayloadKind = StepPayload['kind']
export type PayloadOf<K extends PayloadKind> = Extract<StepPayload, { kind: K }>

export type Step = {
  id: string // unique within a trace and stable, e.g. 'fuse-rrf', 'i2-act'; used in URLs and tests
  nodeId: string // node highlighted on the FlowMap
  iteration?: number // agent loop round
  provenance: Provenance
  durationMs: number // at 1x speed
  payload: StepPayload
}

export type Trace = { pipeline: PipelineId; queryId: string; steps: Step[] }

export type FlowNode = { id: string; label: string; group: string }
export type FlowEdge = { from: string; to: string }
export type FlowGraph = { nodes: FlowNode[]; edges: FlowEdge[] }

export type Pipeline<P> = {
  id: PipelineId
  flow: FlowGraph
  defaultParams: P
  run(queryId: string, params: P, data: Fixtures): Trace // pure, sync
}
