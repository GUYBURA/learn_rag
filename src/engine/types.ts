import type { Fixtures, PipelineId, Verdict } from '../data/types'
import type { Action, Thresholds, Zone } from '../retrieval/crag'

export type { Action, PipelineId, Thresholds, Verdict, Zone }

export type Provenance = 'live' | 'precomputed' | 'scripted'

export type Point = readonly [number, number]

// A quoted piece of a document, and whether the context sent to the LLM holds all of it.
export type EvidenceCheck = { docTitle: string; quote: string; inContext: boolean }

export type PromptPart =
  | { kind: 'instruction'; text: string }
  | { kind: 'chunk'; id: string; number: number; docTitle: string; text: string } // a chunk, or a strip of one
  | { kind: 'web'; id: string; number: number; title: string; site: string; text: string } // a strip of a web page
  | { kind: 'question'; text: string }

export type RankRow = {
  id: string
  docTitle: string
  text: string
  score: number
  rank: number
  before?: number // rank in the list this ranking reorders
  matched?: readonly string[] // query terms found in the chunk, for a lexical ranking
  site?: string // set for a row from a web page
}

// Where a ranking is cut: rows ranked below `k` go no further, nor do rows scoring under `min`, when set.
// `param` names what sets k.
export type Cut = { k: number; param: string; to: 'llm' | 'fusion' | 'evaluator'; min?: { value: number; param: string } }

// What a ranking's scores are computed from, which decides what the scene says about them.
// 'evaluator': the reranker standing in for CRAG's fine-tuned T5 evaluator.
export type ScoreBasis = 'vectors' | 'terms' | 'cross-encoder' | 'ranks' | 'evaluator'

export type TriggerRow = { id: string; docTitle: string; score: number; zone: Zone }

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
      unit?: 'chunk' | 'strip' // what a row is; chunk when unset
    }
  | {
      // CRAG's action trigger: every retrieved chunk's evaluator score against the two thresholds, and the action
      kind: 'trigger'
      metric: string
      thresholds: Thresholds
      rows: readonly TriggerRow[] // best first
      action: Action
    }
  | {
      // Retrieved chunks decomposed into knowledge strips. Strip offsets are into the chunk's `text`.
      kind: 'strips'
      chunks: readonly { id: string; docTitle: string; text: string; strips: readonly { id: string; start: number; end: number }[] }[]
    }
  | {
      // The question rewritten as keywords for a web search engine, registered in data/source/queries.json.
      kind: 'rewrite'
      question: string
      query: { id: string; text: string }
    }
  | {
      // What the web search returned: each page split into the paragraphs CRAG scores as strips
      kind: 'web-search'
      query: string
      pages: readonly { id: string; title: string; site: string; paragraphs: readonly { id: string; text: string }[] }[]
    }
  | {
      kind: 'fusion'
      k: number // RRF constant
      lists: readonly FusionList[] // the input rankings, each already cut
      rows: readonly FusionRow[] // the merged list, best first
    }
  // chars: length of the prompt text as sent. unit: what the passages are, chunk when unset.
  | { kind: 'prompt'; parts: readonly PromptPart[]; chars: number; unit?: 'chunk' | 'strip' }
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
export type FlowEdge = { from: string; to: string; label?: string } // label: the condition under which a fork takes this edge
export type FlowGraph = { nodes: FlowNode[]; edges: FlowEdge[]; note?: string } // note: a line under the diagram, for what boxes and arrows cannot say

export type Pipeline<P> = {
  id: PipelineId
  flow: FlowGraph
  defaultParams: P
  run(queryId: string, params: P, data: Fixtures): Trace // pure, sync
}
