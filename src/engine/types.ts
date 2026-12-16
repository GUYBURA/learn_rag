import type { Fixtures, PipelineId, Verdict } from '../data/types'

export type { PipelineId, Verdict }

export type Provenance = 'live' | 'precomputed' | 'scripted'

export type Point = readonly [number, number]

// A quoted piece of a document, and whether the context sent to the LLM holds all of it.
export type EvidenceCheck = { docTitle: string; quote: string; inContext: boolean }

export type PromptPart =
  | { kind: 'instruction'; text: string }
  | { kind: 'chunk'; id: string; number: number; docTitle: string; text: string }
  | { kind: 'question'; text: string }

export type RankRow = {
  id: string
  docTitle: string
  text: string
  score: number
  rank: number
  before?: number // rank in the list this ranking reorders
  matched?: readonly string[] // query terms found in the chunk, for a lexical ranking
}

// Where a ranking is cut: rows ranked below `k` go no further. `param` names the control that sets k.
export type Cut = { k: number; param: string; to: 'llm' | 'fusion' }

// What a ranking's scores are computed from, which decides what the scene says about them.
export type ScoreBasis = 'vectors' | 'terms' | 'cross-encoder' | 'ranks'

// A BM25 term. `df`: how many chunks hold it. `code`: a code such as E-42 that tools/ kept as one token.
export type Term = { text: string; df: number; code: boolean }

export type Lexical = {
  tokenizer: string
  terms: readonly (Term & { idf: number })[] // the query's terms, as tools/ segmented them
  unmatched: number // chunks holding none of the terms; they score 0 and are not listed
}

// A stage that reorders a list with another model, and may be switched off. When on, each row's `before` is its
// rank in the list it received; when off, the list passes through unchanged.
export type Reorder = { by: string; from: string; on: boolean }

export type FusionList = {
  name: string
  metric: string
  rows: readonly { id: string; docTitle: string; score: number; rank: number }[]
}

export type FusionRow = {
  id: string
  docTitle: string
  text: string
  ranks: readonly (number | null)[] // rank in each input list, null where absent; same order as `lists`
  score: number
  rank: number
}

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
      kind: 'tokens'
      tokenizer: string
      // One chunk's BM25 terms in order, each with the number of chunks that hold it (its document frequency)
      chunk: { id: string; docTitle: string; text: string; terms: readonly Term[] }
      totalChunks: number
      vocabulary: number // distinct terms over every chunk
    }
  | {
      kind: 'ranking'
      metric: string
      basis: ScoreBasis
      rows: readonly RankRow[] // best first
      cut: Cut | null // null: scored, nothing cut yet
      lexical?: Lexical // the query's terms, for a ranking that scores word matches
      reorder?: Reorder // this step may reorder the list it receives
    }
  | {
      kind: 'fusion'
      k: number // RRF constant
      lists: readonly FusionList[] // the input rankings, each already cut
      rows: readonly FusionRow[] // the merged list, best first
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
