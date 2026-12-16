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
}

export type Corpus = {
  documents: ReadonlyMap<DocId, Document>
  questions: ReadonlyMap<QueryId, Question>
  answers: ReadonlyMap<QueryId, readonly ScriptedAnswer[]> // in priority order, fallback last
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

export type Fixtures = Corpus & {
  embeddingModel: string
  rerankerModel: string
  chunkParams: Readonly<Record<ChunkSize, ChunkParams>>
  chunks: Readonly<Record<ChunkSize, readonly Chunk[]>>
  queries: ReadonlyMap<QueryId, QueryFixture>
  // bge-reranker-v2-m3 relevance in [0, 1] for every (query, M chunk) pair
  rerank: ReadonlyMap<QueryId, ReadonlyMap<ChunkId, number>>
  // newmm word pieces of each scripted answer, for the typing reveal; joined they equal the answer text
  answerTokens: ReadonlyMap<string, readonly string[]>
}
