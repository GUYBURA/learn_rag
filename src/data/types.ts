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

// A scripted web search result. Not part of the corpus: only CRAG's web search returns it. Its id shares the DocId
// space so answer evidence can quote it. Every site is fictional (.example).
export type WebPage = {
  id: DocId
  title: string
  site: string
  text: string
}

// A query an LLM would write mid-pipeline, such as CRAG's rewrite for web search. Scripted, and registered in
// data/source/ so tools/ builds its fixtures like a question's.
export type GeneratedQuery = {
  id: QueryId
  from: QueryId // the question it was written from
  kind: 'rewrite'
  text: string
}

export type Corpus = {
  documents: ReadonlyMap<DocId, Document>
  questions: ReadonlyMap<QueryId, Question>
  answers: ReadonlyMap<QueryId, readonly ScriptedAnswer[]> // in priority order, fallback last
  web: ReadonlyMap<DocId, WebPage>
  generated: ReadonlyMap<QueryId, GeneratedQuery>
  searches: ReadonlyMap<QueryId, readonly DocId[]> // the pages a generated query returns, in order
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

export type Fixtures = Corpus & {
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
}
