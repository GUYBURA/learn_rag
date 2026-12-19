// One contract for hand-written source data (data/source/) and the output of tools/ (data/generated/).
// Raw JSON becomes these types only through parse functions in ./source.ts and ./fixtures.ts.

declare const brand: unique symbol
type Brand<T, B extends string> = T & { readonly [brand]: B }

export type DocId = Brand<string, 'DocId'>
export type ChunkId = Brand<string, 'ChunkId'>
export type QueryId = Brand<string, 'QueryId'>

export type ChunkSize = 'S' | 'M' | 'L'
export const CHUNK_SIZES: readonly ChunkSize[] = ['S', 'M', 'L']

export type DocKind = 'manual' | 'error-codes' | 'warranty' | 'products' | 'suppliers' | 'service' | 'app' | 'faq' | 'ticket'

export type Document = {
  id: DocId
  title: string
  kind: DocKind
  text: string
}

// A character range of a document. Offsets are UTF-16 code units; the corpus is BMP-only, so they equal the
// code point offsets that tools/ computes in Python.
export type Span = {
  docId: DocId
  start: number
  end: number
  quote: string
}

export type Question = {
  id: QueryId
  text: string
  gold: readonly Span[]
  decoy: readonly Span[]
}

// How a scripted answer measures up against the question's gold evidence, written by hand with the answer.
export type Verdict = 'correct' | 'partial' | 'wrong' | 'none'
export const VERDICTS: readonly Verdict[] = ['correct', 'partial', 'wrong', 'none']

export type PipelineId = 'naive' | 'hybrid' | 'corrective' | 'agentic' | 'graph'
export const PIPELINE_IDS: readonly PipelineId[] = ['naive', 'hybrid', 'corrective', 'agentic', 'graph']

// Scripted LLM output. Among a question's answers, in order, the first whose evidence is all in the context wins;
// the last one is the fallback and needs no evidence.
export type ScriptedAnswer = {
  id: string
  queryId: QueryId
  verdict: Verdict
  text: string
  note: string // why this answer is right or wrong, shown to the learner
  // A note in place of `note` for one pipeline, where `note`'s account of why the evidence was missed is not true
  notes: Readonly<Partial<Record<PipelineId, string>>>
  requiresEvidence: readonly Span[]
  // Written for an agent that stopped with its rounds spent and says its answer is incomplete. Only such an agent
  // can give it, and for that agent it comes before the others.
  budgetSpent: boolean
}

// A scripted web search result. Not part of the corpus: only a web search (CRAG's, the agent's) returns it. Its id
// shares the DocId space so answer evidence can quote it. Every site is fictional (.example).
export type WebPage = {
  id: DocId
  title: string
  site: string
  text: string
}

// A query an LLM would write mid-pipeline: CRAG's rewrite for web search, or an agent's own search. Scripted, and
// registered in data/source/ so tools/ builds its fixtures like a question's.
export type GeneratedQuery = {
  id: QueryId
  from: QueryId // the question it was written from
  kind: 'rewrite' | 'agent'
  text: string
}

// A row of the product table the agent's lookup_product reads. Scripted, and grounded: the row is a line of the
// products document, so evidence is checked against it as against a chunk.
export type ProductRow = { id: string; span: Span }

export const TOOL_NAMES = ['search_docs', 'lookup_product', 'web_search'] as const
export type ToolName = (typeof TOOL_NAMES)[number]

// What an agent asks a tool for. A query is registered with fixtures: a question, or a generated query of it.
export type ToolCall =
  | { tool: 'search_docs'; query: QueryId }
  | { tool: 'lookup_product'; products: readonly string[] }
  | { tool: 'web_search'; query: QueryId }

// One round of an agent, scripted: what it thinks, the tool it calls, and whether it then judges the context enough.
export type AgentRound = { thought: string; call: ToolCall; judgment: { enough: boolean; text: string } }

export const MAX_AGENT_ROUNDS = 4
// The rounds an agent plays for a question. Only the last round may be judged enough, and a plan that never is
// runs the full MAX_AGENT_ROUNDS, so every budget from 1 to the maximum has a round to play.
export type AgentPlan = { queryId: QueryId; rounds: readonly AgentRound[] }

export type Corpus = {
  documents: ReadonlyMap<DocId, Document>
  questions: ReadonlyMap<QueryId, Question>
  answers: ReadonlyMap<QueryId, readonly ScriptedAnswer[]> // in priority order, fallback last
  web: ReadonlyMap<DocId, WebPage>
  generated: ReadonlyMap<QueryId, GeneratedQuery>
  searches: ReadonlyMap<QueryId, readonly DocId[]> // the pages a generated query returns, in order
  products: ReadonlyMap<string, ProductRow>
  plans: ReadonlyMap<QueryId, AgentPlan>
}

export type Point2d = readonly [number, number]

export type Chunk = {
  id: ChunkId
  docId: DocId
  size: ChunkSize
  index: number
  start: number
  end: number
  text: string
  tokens: readonly string[] // BM25 terms from PyThaiNLP newmm; never segmented in the browser
  vector: readonly number[] // multilingual-e5-small, normalized
  xy: Point2d // PCA projection for display only
}

export type QueryFixture = {
  id: QueryId
  text: string
  tokens: readonly string[]
  vector: readonly number[]
  xy: Readonly<Record<ChunkSize, Point2d>>
}

export type ChunkParams = { size: number; overlap: number } // target characters per chunk, shared with the previous one

export type StripId = Brand<string, 'StripId'>

// A knowledge strip for CRAG's refinement: one line of an M chunk or of a web page (tools/strips.py).
// Offsets are into the document or page `docId`, so evidence spans can be checked against strips as against chunks.
export type Strip = {
  id: StripId // `<source>/<index>`
  source: string // the chunk id or web page id it was cut from
  docId: DocId
  start: number
  end: number
  text: string
}

export type EntityId = Brand<string, 'EntityId'>
export type ReportId = Brand<string, 'ReportId'>

export const ENTITY_TYPES = ['product', 'part', 'error-code', 'company', 'place', 'service-center', 'ticket', 'concept'] as const
export type EntityType = (typeof ENTITY_TYPES)[number]

// Graph RAG's extraction, written by hand in data/source/graph.json as a stand-in for an LLM reading each M chunk.
export type Entity = { id: EntityId; name: string; type: EntityType; aliases: readonly string[] }
export type Relation = { source: EntityId; target: EntityId; label: string; evidence: Span }
// Written for one community after seeing the real partition; `members` is that community, sorted.
export type CommunityReport = { id: ReportId; members: readonly EntityId[]; title: string; text: string }
// Global search's map step for one question and one report: what the LLM would write from that report alone. Its
// evidence is quoted by relations inside the report's community. A pair without one found nothing to answer with.
export type PartialAnswer = { queryId: QueryId; reportId: ReportId; text: string; requiresEvidence: readonly Span[] }
export type GraphSource = {
  entities: ReadonlyMap<EntityId, Entity> // in order of first appearance
  relations: readonly Relation[] // in extraction order
  reports: ReadonlyMap<ReportId, CommunityReport>
  partials: readonly PartialAnswer[]
}

export type GraphEntity = Entity & {
  degree: number // distinct neighbours after merging
  xy: Point2d // igraph layout with a fixed seed, in [0, 1]
  vector: readonly number[] // multilingual-e5-small of the name as a passage, normalized
}
export type ExtractedRelation = Relation & { chunkId: ChunkId } // the M chunk whose extraction found it
export type GraphEdge = { source: EntityId; target: EntityId; weight: number } // relations between one pair, merged
export type Community = { id: string; members: readonly EntityId[]; reportId: ReportId }
export type CommunityLevel = { resolution: number; communities: readonly Community[] }

export type GraphFixtures = {
  entities: ReadonlyMap<EntityId, GraphEntity>
  relations: readonly ExtractedRelation[]
  edges: readonly GraphEdge[]
  levels: readonly CommunityLevel[] // Leiden, coarse then fine
  reports: ReadonlyMap<ReportId, CommunityReport>
  partials: readonly PartialAnswer[]
  // bge-reranker-v2-m3 relevance in [0, 1] of every (question, report) pair: global search's importance score
  reportScores: ReadonlyMap<QueryId, ReadonlyMap<ReportId, number>>
}

export type Fixtures = Corpus & {
  graph: GraphFixtures
  embeddingModel: string
  rerankerModel: string
  chunkParams: Readonly<Record<ChunkSize, ChunkParams>>
  chunks: Readonly<Record<ChunkSize, readonly Chunk[]>>
  queries: ReadonlyMap<QueryId, QueryFixture>
  // bge-reranker-v2-m3 relevance in [0, 1] for every (query, M chunk) pair
  rerank: ReadonlyMap<QueryId, ReadonlyMap<ChunkId, number>>
  strips: ReadonlyMap<string, readonly Strip[]> // by source: every M chunk and every web page
  // the same reranker as CRAG's evaluator, for every (question, strip) pair
  stripScores: ReadonlyMap<QueryId, ReadonlyMap<StripId, number>>
  // newmm word pieces of each scripted answer, for the typing reveal; joined they equal the answer text
  answerTokens: ReadonlyMap<string, readonly string[]>
  triad: TriadFixtures
}

// One statement of a scripted answer (data/source/claims.json), as a range of its text, with the judge's score of it
// against every context item. A fallback, which says only that the context lacks the answer, has none.
export type Claim = { start: number; end: number; text: string; scores: ReadonlyMap<string, number> }

// The RAG Triad's judge: the same reranker, keyed by context item id (a chunk of any size, strip, web page,
// `product:<id>`, report, `relation:<i>`).
export type TriadFixtures = {
  context: ReadonlyMap<QueryId, ReadonlyMap<string, number>> // the question against every item
  claims: ReadonlyMap<string, readonly Claim[]> // by answer id
  answers: ReadonlyMap<string, number> // by answer id: its own question against the answer text
}
