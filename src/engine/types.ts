import type { Fixtures, PipelineId, ToolName, Verdict } from '../data/types'
import type { Action, Thresholds, Zone } from '../retrieval/crag'

export type { Action, PipelineId, Thresholds, ToolName, Verdict, Zone }

export type Provenance = 'live' | 'precomputed' | 'scripted'

export type Point = readonly [number, number]

// A quoted piece of a document, and whether the context sent to the LLM holds all of it.
export type EvidenceCheck = { docTitle: string; quote: string; inContext: boolean }

export type PromptPart =
  | { kind: 'instruction'; text: string }
  | { kind: 'chunk'; id: string; number: number; docTitle: string; text: string } // a chunk, or a strip of one
  | { kind: 'web'; id: string; number: number; title: string; site: string; text: string } // a web page, or a strip of one
  | { kind: 'product'; id: string; number: number; product: string; text: string } // a row of the product table
  | { kind: 'question'; text: string }
  | { kind: 'report'; id: string; number: number; title: string; text: string } // a community report of Graph RAG
  | { kind: 'relation'; id: string; number: number; source: string; target: string; label: string } // entity names

// An entity of Graph RAG's graph, at the position tools/ laid it out (fixed seed, in [0, 1]).
export type GraphNode = { id: string; name: string; type: string; xy: Point; degree: number }
// Relations between one pair of entities, merged into one edge weighted by their count.
export type GraphEdge = { source: string; target: string; weight: number }
// A relation as the extraction wrote it: the M chunk it was read from, and the words of the document it rests on.
export type GraphRelation = { id: string; source: string; target: string; label: string; chunkId: string; quote: string }

export type RankRow = {
  id: string
  docTitle: string
  text: string
  score: number
  rank: number
  before?: number // rank in the list this ranking reorders
  matched?: readonly string[] // query terms found in the chunk, for a lexical ranking
  site?: string // set for a row from a web page
  // Dropped before the ranking was cut, for this reason. Such rows come after every ranked row.
  dropped?: string
}

// Where a ranking is cut: rows ranked below `k` go no further, nor do rows scoring under `min`, when set.
// `param` names what sets k.
export type Cut = { k: number; param: string; to: 'llm' | 'fusion' | 'evaluator' | 'context'; min?: { value: number; param: string } }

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

// Where an agent is in its loop: round `iteration` of at most `budget`, and the LLM calls made so far, this step's
// included.
export type Round = { iteration: number; budget: number; llmCalls: number }

// What one round of an agent added to its context. Passages keep their id from the step that found them.
export type ContextItem = { id: string; round: number; source: 'chunk' | 'web' | 'product'; title: string; text: string }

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
      unit?: 'chunk' | 'strip' | 'entity' | 'report' // what a row is; chunk when unset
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
      // What the web search returned, each page in paragraphs. `split`: the paragraphs go on as strips (CRAG);
      // otherwise each page goes on whole.
      kind: 'web-search'
      query: string
      split: boolean
      pages: readonly { id: string; title: string; site: string; paragraphs: readonly { id: string; text: string }[] }[]
    }
  | { kind: 'product-table'; rows: readonly { id: string; product: string; text: string }[] } // rows looked up, in order
  | {
      // An agent's thought and the tool it chose, from the tools it is offered
      kind: 'agent-think'
      round: Round
      thought: string
      tools: readonly { name: ToolName; description: string }[]
      call: { tool: ToolName; input: string }
    }
  | {
      // The tool the agent called, with what it was given and what it returned
      kind: 'tool-call'
      tool: ToolName
      input: string
      result: Extract<StepPayload, { kind: 'ranking' | 'web-search' | 'product-table' }>
    }
  | {
      // The agent's context after a round: everything found so far, in the order found, and what this round added
      kind: 'context'
      round: Round
      items: readonly ContextItem[]
      repeated: readonly { id: string; title: string; round: number }[] // found again this round, already held
      chars: readonly number[] // context length after each round so far
    }
  | {
      // Whether the agent judged its context enough, and what happens next: answer, another round, or answer with
      // what it has because the rounds are spent
      kind: 'agent-judge'
      round: Round
      text: string
      next: 'answer' | 'loop' | 'budget-spent'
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
      baseline?: { label: string; llmCalls: number } // another pipeline's calls for the same question, to compare
    }
  | {
      // Graph RAG indexing. extract: an LLM reads each M chunk and writes the entities and relations it finds, so the
      // graph grows chunk by chunk. merge: an entity found in several chunks is one node, and relations between one
      // pair become one weighted edge.
      kind: 'graph-build'
      stage: 'extract' | 'merge'
      chunks: readonly { id: string; docTitle: string }[] // every M chunk, in the order the extraction reads them
      nodes: readonly GraphNode[]
      relations: readonly GraphRelation[] // in extraction order
      edges: readonly GraphEdge[]
      llmCalls: number // extraction calls: one per chunk
    }
  | {
      // Leiden communities at one level (detect); then one LLM call writes a report for each (report), which
      // completes the cost of indexing, compared with Naive's.
      kind: 'graph-communities'
      stage: 'detect' | 'report'
      level: number
      resolution: number
      nodes: readonly GraphNode[]
      edges: readonly GraphEdge[]
      communities: readonly { id: string; members: readonly string[]; report: { id: string; title: string; text: string } | null }[]
      llmCalls: { extract: number; reports: number } // indexing calls so far; reports is 0 until the report stage
      baseline: { label: string; llmCalls: number } // another pipeline's indexing calls
    }
  | {
      // Local search, from the entities nearest the question out along their relations
      kind: 'graph-walk'
      nodes: readonly GraphNode[]
      edges: readonly GraphEdge[]
      seeds: readonly string[] // entity ids, in match order
      // in the order they fill the context. seedLinks: how many seeds the far end links to; null between two seeds
      relations: readonly (GraphRelation & { seedLinks: number | null })[]
      communities: readonly { id: string; reportId: string; title: string; members: readonly string[]; seeds: number }[] // holding a seed, ranked
      sources: readonly { id: string; docTitle: string; text: string }[] // chunks the seeds were extracted from, ranked
    }
  | {
      // Local search's context: each part filled in order up to its share of the budget, in characters
      kind: 'graph-context'
      budget: number
      parts: readonly {
        part: 'report' | 'relation' | 'source'
        budget: number
        items: readonly { id: string; title: string; text: string; chars: number; kept: boolean }[]
      }[]
    }
  | {
      // Global search's map: every report of the level answers the question alone (one LLM call each), and gets an
      // importance score. The score is the reranker's, standing in for the LLM's own rating.
      kind: 'report-map'
      level: number
      metric: string
      rows: readonly { id: string; title: string; text: string; partial: string; score: number }[] // in community order
      llmCalls: number
    }
  | {
      // Global search's reduce: the partial answers that passed the filter, most important first, and the question
      kind: 'report-reduce'
      partials: readonly { id: string; title: string; text: string; score: number }[]
      question: string
      chars: number
    }
  | {
      // The RAG Triad, judged by a reranker. Only raw scores travel here; shares against the thresholds are computed
      // where they are shown. context: what the LLM read, each scored against the question. claims: the answer's
      // statements, each with its best-supporting context item (null when the context is empty). evidence: how many
      // of the full answer's evidence spans the context holds, which the Triad does not measure.
      kind: 'triad'
      judge: string
      thresholds: { context: number; claim: number }
      question: string
      answer: string
      context: readonly TriadItem[]
      claims: readonly { text: string; best: (TriadItem & { score: number }) | null }[]
      answerScore: number
      evidence: { found: number; total: number }
    }

// A context item as the Triad shows it. score: the judge's score of the item against the question.
export type TriadItem = { id: string; title: string; text: string; score: number }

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
// label: the condition under which a fork takes this edge. back: the edge returns to an earlier stage, closing a loop.
export type FlowEdge = { from: string; to: string; label?: string; back?: true }
export type FlowGraph = { nodes: FlowNode[]; edges: FlowEdge[]; note?: string } // note: a line under the diagram, for what boxes and arrows cannot say

export type Pipeline<P> = {
  id: PipelineId
  flow: FlowGraph
  defaultParams: P
  run(queryId: string, params: P, data: Fixtures): Trace // pure, sync
}
