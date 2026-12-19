// Naive RAG (Lewis et al. 2020, without fine-tuning): chunk, embed and store the corpus once; per question, embed
// it, score every chunk by cosine, keep the top k, put them in a prompt and generate.

import { getQuery } from '../../data/fixtures'
import { CHUNK_SIZES, type Chunk, type ChunkSize, type Fixtures, type QueryId } from '../../data/types'
import { REVEAL_MS_PER_TOKEN } from '../../engine/timing'
import type { FlowGraph, Pipeline, Step, StepPayload, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { rankByScore } from '../../retrieval/rank'
import { buildPrompt, CONTEXT_CHUNKS, docTitle, generate } from '../generate'
import { promptItems, triadNode, triadStep } from '../triad'

export type NaiveParams = { chunkSize: ChunkSize; topK: number }

export const TOP_K_RANGE = { min: 1, max: 8 } as const
export const LLM_CALLS = 1 // Naive calls the LLM once, to write the answer

export const NAIVE_STEP_IDS = ['load', 'chunk', 'embed', 'store', 'embed-query', 'score', 'top-k', 'prompt', 'generate', 'triad'] as const
export type NaiveStepId = (typeof NAIVE_STEP_IDS)[number]

const INDEXING = 'Indexing'
const QUERY = 'Query'

const flow: FlowGraph = {
  nodes: [
    { id: 'load', label: 'Load', group: INDEXING },
    { id: 'chunk', label: 'Chunk', group: INDEXING },
    { id: 'embed', label: 'Embed', group: INDEXING },
    { id: 'store', label: 'Store', group: INDEXING },
    { id: 'embed-query', label: 'Embed query', group: QUERY },
    { id: 'score', label: 'Cosine', group: QUERY },
    { id: 'top-k', label: 'Top-k', group: QUERY },
    { id: 'prompt', label: 'Prompt', group: QUERY },
    { id: 'generate', label: 'Generate', group: QUERY },
    triadNode(QUERY),
  ],
  edges: [
    { from: 'load', to: 'chunk' },
    { from: 'chunk', to: 'embed' },
    { from: 'embed', to: 'store' },
    { from: 'store', to: 'score' },
    { from: 'embed-query', to: 'score' },
    { from: 'score', to: 'top-k' },
    { from: 'top-k', to: 'prompt' },
    { from: 'prompt', to: 'generate' },
    { from: 'generate', to: 'triad' },
  ],
}

const SAMPLE_DIMS = 8 // vector values shown in full; the rest are counted, not hidden
const STORE_DIMS = 4

export function isTopK(n: number): boolean {
  return Number.isInteger(n) && n >= TOP_K_RANGE.min && n <= TOP_K_RANGE.max
}

const title = (data: Fixtures, chunk: Chunk) => docTitle(data, chunk.docId)

function run(queryId: string, params: NaiveParams, data: Fixtures): Trace {
  if (!CHUNK_SIZES.includes(params.chunkSize)) throw new Error(`unknown chunk size ${params.chunkSize}`)
  if (!isTopK(params.topK)) throw new Error(`top-k must be an integer from ${TOP_K_RANGE.min} to ${TOP_K_RANGE.max}`)
  const query = getQuery(data, queryId) // throws for a query without a fixture
  const question = data.questions.get(queryId as QueryId)
  const chunks = data.chunks[params.chunkSize]
  const settings = data.chunkParams[params.chunkSize]

  const ranked = rankByScore(chunks, (c) => cosine(query.vector, c.vector))
  const context = ranked.slice(0, params.topK).map((r) => r.item)

  // The chunking scene shows one document: where the evidence lives, or else where the best match came from.
  const firstHit = ranked[0]?.item
  if (!firstHit) throw new Error('the corpus has no chunks')
  const exampleDocId = question?.gold[0]?.docId ?? firstHit.docId
  const exampleDoc = data.documents.get(exampleDocId)
  if (!exampleDoc) throw new Error(`unknown document ${exampleDocId}`)
  const exampleChunks = chunks.filter((c) => c.docId === exampleDocId)
  const sampled = exampleChunks[0] ?? firstHit
  const points = chunks.map((c) => ({ id: c.id, docTitle: title(data, c), xy: c.xy }))

  const rows = ranked.map((r) => ({ id: r.item.id, docTitle: title(data, r.item), text: r.item.text, score: r.score, rank: r.rank }))
  const answer = generate('naive', queryId, context, data, LLM_CALLS)
  const prompt = buildPrompt(query.text, context, data)
  const step = (id: NaiveStepId, provenance: Step['provenance'], durationMs: number, payload: StepPayload): Step => ({
    id,
    nodeId: id,
    provenance,
    durationMs,
    payload,
  })

  const steps: Step[] = [
    step('load', 'scripted', 2500, {
      kind: 'documents',
      docs: [...data.documents.values()].map((d) => ({ id: d.id, title: d.title, chars: d.text.length })),
    }),
    step('chunk', 'precomputed', 4000, {
      kind: 'chunking',
      chunkSize: params.chunkSize,
      target: settings.size,
      overlap: settings.overlap,
      doc: { id: exampleDoc.id, title: exampleDoc.title, text: exampleDoc.text },
      chunks: exampleChunks.map((c) => ({ id: c.id, start: c.start, end: c.end })),
      totalDocs: data.documents.size,
      totalChunks: chunks.length,
    }),
    step('embed', 'precomputed', 3500, {
      kind: 'vector-map',
      model: data.embeddingModel,
      dims: sampled.vector.length,
      points,
      highlight: sampled.id,
      query: null,
      sample: { label: sampled.id, values: sampled.vector.slice(0, SAMPLE_DIMS) },
    }),
    step('store', 'precomputed', 2500, {
      kind: 'vector-store',
      model: data.embeddingModel,
      dims: sampled.vector.length,
      rows: chunks.map((c) => ({ id: c.id, docTitle: title(data, c), head: c.vector.slice(0, STORE_DIMS) })),
    }),
    step('embed-query', 'precomputed', 3000, {
      kind: 'vector-map',
      model: data.embeddingModel,
      dims: query.vector.length,
      points,
      highlight: null,
      query: { text: query.text, xy: query.xy[params.chunkSize] },
      sample: { label: 'query', values: query.vector.slice(0, SAMPLE_DIMS) },
    }),
    step('score', 'live', 3500, { kind: 'ranking', metric: 'cosine similarity', basis: 'vectors', rows, cut: null }),
    step('top-k', 'live', 3000, {
      kind: 'ranking',
      metric: 'cosine similarity',
      basis: 'vectors',
      rows,
      cut: { k: params.topK, param: 'top-k', to: 'llm' },
    }),
    step('prompt', 'live', 3500, prompt),
    step('generate', 'scripted', 1500 + answer.tokens.length * REVEAL_MS_PER_TOKEN, answer),
    triadStep(queryId, promptItems(prompt.parts), context, data),
  ]
  return { pipeline: 'naive', queryId, steps }
}

export const naive: Pipeline<NaiveParams> = {
  id: 'naive',
  flow,
  defaultParams: { chunkSize: 'M', topK: CONTEXT_CHUNKS },
  run,
}
