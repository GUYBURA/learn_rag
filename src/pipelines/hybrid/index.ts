// Hybrid RAG: BM25 over PyThaiNLP tokens and dense cosine run side by side on the same M chunks, their rankings are
// merged with Reciprocal Rank Fusion (Cormack et al. 2009), an optional cross-encoder reranks the merged list, and
// the top chunks go into the same prompt and generate stage as Naive.

import { getQuery, getRerankScores } from '../../data/fixtures'
import type { Chunk, ChunkId, Fixtures, QueryId } from '../../data/types'
import { REVEAL_MS_PER_TOKEN } from '../../engine/timing'
import type { FlowGraph, Pipeline, RankRow, Step, StepPayload, Trace } from '../../engine/types'
import { bm25Scores, buildBm25Index, idf } from '../../retrieval/bm25'
import { cosine } from '../../retrieval/cosine'
import { rankByScore, type Ranked } from '../../retrieval/rank'
import { DEFAULT_RRF_K, rrf } from '../../retrieval/rrf'
import { buildPrompt, CONTEXT_CHUNKS, docTitle, generate } from '../generate'
import { promptItems, triadNode, triadStep } from '../triad'

export type HybridParams = { perRetriever: number; rrfK: number; rerank: boolean }

export const PER_RETRIEVER_RANGE = { min: 3, max: 10 } as const
export const RRF_K_RANGE = { min: 1, max: 100 } as const
export const CHUNK_SIZE = 'M' // every pipeline but Naive is locked to M

export const HYBRID_STEP_IDS = ['tokenize', 'embed', 'bm25', 'dense', 'fuse-rrf', 'rerank', 'top-k', 'prompt', 'generate', 'triad'] as const
export type HybridStepId = (typeof HYBRID_STEP_IDS)[number]

const INDEXING = 'Indexing'
const QUERY = 'Query'

const flow: FlowGraph = {
  nodes: [
    { id: 'tokenize', label: 'BM25 index', group: INDEXING },
    { id: 'embed', label: 'Vector index', group: INDEXING },
    { id: 'bm25', label: 'BM25', group: QUERY },
    { id: 'dense', label: 'Dense', group: QUERY },
    { id: 'fuse-rrf', label: 'RRF', group: QUERY },
    { id: 'rerank', label: 'Rerank', group: QUERY },
    { id: 'top-k', label: 'Top-k', group: QUERY },
    { id: 'prompt', label: 'Prompt', group: QUERY },
    { id: 'generate', label: 'Generate', group: QUERY },
    triadNode(QUERY),
  ],
  edges: [
    { from: 'tokenize', to: 'bm25' },
    { from: 'embed', to: 'dense' },
    { from: 'bm25', to: 'fuse-rrf' },
    { from: 'dense', to: 'fuse-rrf' },
    { from: 'fuse-rrf', to: 'rerank' },
    { from: 'rerank', to: 'top-k' },
    { from: 'top-k', to: 'prompt' },
    { from: 'prompt', to: 'generate' },
    { from: 'generate', to: 'triad' },
  ],
}

const TOKENIZER = 'PyThaiNLP newmm'
const STORE_DIMS = 4
// Codes that tools/thai_tokens.py keeps whole before segmenting (its CODE_PATTERN); marked so the learner sees them.
const CODE = /^[A-Za-z]+-\d+$/

const inRange = (n: number, r: { min: number; max: number }) => Number.isInteger(n) && n >= r.min && n <= r.max
export const isPerRetriever = (n: number) => inRange(n, PER_RETRIEVER_RANGE)
export const isRrfK = (n: number) => inRange(n, RRF_K_RANGE)

function run(queryId: string, params: HybridParams, data: Fixtures): Trace {
  if (!isPerRetriever(params.perRetriever)) {
    throw new Error(`results per retriever must be an integer from ${PER_RETRIEVER_RANGE.min} to ${PER_RETRIEVER_RANGE.max}`)
  }
  if (!isRrfK(params.rrfK)) throw new Error(`RRF k must be an integer from ${RRF_K_RANGE.min} to ${RRF_K_RANGE.max}`)
  const query = getQuery(data, queryId) // throws for a query without a fixture
  const question = data.questions.get(queryId as QueryId)
  const chunks = data.chunks[CHUNK_SIZE]
  const byId = new Map(chunks.map((c) => [c.id, c]))
  const chunk = (id: ChunkId) => byId.get(id) as Chunk
  const title = (c: Chunk) => docTitle(data, c.docId)
  const n = params.perRetriever

  // Sparse: BM25 over the tokens tools/ produced. A chunk with none of the query's terms scores 0 and is not a hit.
  const index = buildBm25Index(chunks.map((c) => c.tokens))
  const bm25 = new Map(bm25Scores(index, query.tokens).map((s, i) => [(chunks[i] as Chunk).id, s]))
  const sparse = rankByScore(chunks, (c) => bm25.get(c.id) as number).filter((r) => r.score > 0)
  const terms = [...new Set(query.tokens)]

  // Dense: cosine of the e5 query vector against every chunk vector, as in Naive.
  const dense = rankByScore(chunks, (c) => cosine(query.vector, c.vector))

  const lists = [sparse.slice(0, n), dense.slice(0, n)]
  const fused = rrf(
    lists.map((list) => list.map((r) => r.item.id)),
    params.rrfK,
  )
  const fusedRank = new Map(fused.map((f) => [f.id, f.rank]))

  const rerankScores = getRerankScores(data, queryId)
  const final: Ranked<Chunk>[] = params.rerank
    ? rankByScore(
        fused.map((f) => chunk(f.id)),
        (c) => rerankScores.get(c.id) as number,
      )
    : fused.map((f) => ({ item: chunk(f.id), score: f.score, rank: f.rank }))
  const context = final.slice(0, CONTEXT_CHUNKS).map((r) => r.item)
  const finalMetric = params.rerank ? data.rerankerModel : 'RRF score'
  const finalBasis = params.rerank ? 'cross-encoder' : 'ranks'

  const row = (r: Ranked<Chunk>): RankRow => ({ id: r.item.id, docTitle: title(r.item), text: r.item.text, score: r.score, rank: r.rank })

  // The tokenizing scene shows one chunk: where the evidence lives, or else the best BM25 hit.
  const gold = question?.gold[0]
  const sample = chunks.find((c) => gold && c.docId === gold.docId && c.start <= gold.start && gold.end <= c.end) ?? (sparse[0] ?? dense[0])?.item
  if (!sample) throw new Error('the corpus has no chunks')

  const answer = generate('hybrid', queryId, context, data, 1)
  const prompt = buildPrompt(query.text, context, data)
  const step = (id: HybridStepId, provenance: Step['provenance'], durationMs: number, payload: StepPayload): Step => ({
    id,
    nodeId: id,
    provenance,
    durationMs,
    payload,
  })
  const cutAtN = { k: n, param: 'top-n', to: 'fusion' } as const

  const steps: Step[] = [
    step('tokenize', 'precomputed', 4000, {
      kind: 'tokens',
      tokenizer: TOKENIZER,
      chunk: {
        id: sample.id,
        docTitle: title(sample),
        text: sample.text,
        terms: sample.tokens.map((t) => ({ text: t, df: index.docFreq.get(t) ?? 0, code: CODE.test(t) })),
      },
      totalChunks: chunks.length,
      vocabulary: index.docFreq.size,
    }),
    step('embed', 'precomputed', 2500, {
      kind: 'vector-store',
      model: data.embeddingModel,
      dims: sample.vector.length,
      rows: chunks.map((c) => ({ id: c.id, docTitle: title(c), head: c.vector.slice(0, STORE_DIMS) })),
    }),
    step('bm25', 'live', 4000, {
      kind: 'ranking',
      metric: 'BM25',
      basis: 'terms',
      rows: sparse.map((r) => {
        const own = new Set(r.item.tokens)
        return { ...row(r), matched: terms.filter((t) => own.has(t)) }
      }),
      cut: cutAtN,
      lexical: {
        tokenizer: TOKENIZER,
        terms: terms.map((t) => ({ text: t, df: index.docFreq.get(t) ?? 0, idf: idf(index, t), code: CODE.test(t) })),
        unmatched: chunks.length - sparse.length,
      },
    }),
    step('dense', 'live', 3500, { kind: 'ranking', metric: 'cosine similarity', basis: 'vectors', rows: dense.map(row), cut: cutAtN }),
    step('fuse-rrf', 'live', 2500 + fused.length * 250, {
      kind: 'fusion',
      k: params.rrfK,
      lists: [
        { name: 'BM25', metric: 'BM25', rows: lists[0]?.map((r) => ({ id: r.item.id, docTitle: title(r.item), score: r.score, rank: r.rank })) ?? [] },
        { name: 'Dense', metric: 'cosine', rows: lists[1]?.map((r) => ({ id: r.item.id, docTitle: title(r.item), score: r.score, rank: r.rank })) ?? [] },
      ],
      rows: fused.map((f) => {
        const c = chunk(f.id)
        return { id: c.id, docTitle: title(c), text: c.text, ranks: f.ranks, score: f.score, rank: f.rank }
      }),
    }),
    // Always a step, so the toggle can be flipped while looking at it. Off, it passes the RRF order through.
    step('rerank', params.rerank ? 'precomputed' : 'live', 3500, {
      kind: 'ranking',
      metric: finalMetric,
      basis: finalBasis,
      rows: params.rerank ? final.map((r) => ({ ...row(r), before: fusedRank.get(r.item.id) as number })) : final.map(row),
      cut: null,
      reorder: { by: data.rerankerModel, from: 'RRF', on: params.rerank },
    }),
    step('top-k', 'live', 3000, {
      kind: 'ranking',
      metric: finalMetric,
      basis: finalBasis,
      rows: final.map(row),
      cut: { k: CONTEXT_CHUNKS, param: 'top-k', to: 'llm' },
    }),
    step('prompt', 'live', 3500, prompt),
    step('generate', 'scripted', 1500 + answer.tokens.length * REVEAL_MS_PER_TOKEN, answer),
    triadStep(queryId, promptItems(prompt.parts), context, data),
  ]
  return { pipeline: 'hybrid', queryId, steps }
}

export const hybrid: Pipeline<HybridParams> = {
  id: 'hybrid',
  flow,
  defaultParams: { perRetriever: 5, rrfK: DEFAULT_RRF_K, rerank: false },
  run,
}
