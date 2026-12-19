// Corrective RAG (Yan et al. 2024, https://arxiv.org/abs/2401.15884). Retrieve as Naive does, then let an evaluator
// score every retrieved chunk and pick one of three actions before anything reaches the LLM:
//   Correct   (some score > upper):   refine the retrieved chunks: split into strips, score, filter, recombine
//   Incorrect (every score < lower):  discard them, rewrite the question for a web search, refine the web results
//   Ambiguous (anything else):        do both and put the internal and the external knowledge in one prompt
// The paper's evaluator is a fine-tuned T5-large; this site uses the reranker (bge-reranker-v2-m3) and says so.

import { getQuery, getRerankScores, getSearchResults, getStripScore, getStrips } from '../../data/fixtures'
import type { Chunk, Fixtures, GeneratedQuery, Strip } from '../../data/types'
import { REVEAL_MS_PER_TOKEN } from '../../engine/timing'
import type { Cut, FlowGraph, Pipeline, RankRow, Step, StepPayload, Thresholds, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { isThresholds, stripFate, triggerAction, zoneOf } from '../../retrieval/crag'
import { rankByScore, type Ranked } from '../../retrieval/rank'
import { buildPrompt, docTitle, generate } from '../generate'
import { promptItems, triadNode, triadStep } from '../triad'

export type CorrectiveParams = Thresholds

export const CHUNK_SIZE = 'M' // every pipeline but Naive is locked to M
export const RETRIEVE_K = 5 // chunks retrieved for the evaluator; the paper retrieves about 10 from a far larger corpus
// The strip filter of the knowledge refinement: the paper keeps the top 5 strips above a filter threshold. 0.20 is
// read off this corpus's real strip scores: the strips that answer a question score 0.23 and up, the E-24 FAQ strip
// that misleads the E-42 question scores 0.13.
export const STRIP_FILTER = { min: 0.2, topK: 5 } as const
// Read off the real chunk scores (lessons.test.ts checks them): every chunk that holds a question's answer scores
// above 0.15 and the best not-in-corpus chunk below it; the best chunk the evaluator wrongly favours (a ticket, for
// E-42) scores below 0.60 and the answer chunks of battery and multi-hop above it.
export const DEFAULT_THRESHOLDS: Thresholds = { lower: 0.15, upper: 0.6 }
export const THRESHOLD_STEP = 0.01 // the controls move in hundredths

export const CORRECTIVE_STEP_IDS = [
  'embed',
  'retrieve',
  'evaluate',
  'decide',
  'split',
  'score-strips',
  'filter-strips',
  'rewrite',
  'web-search',
  'score-web',
  'filter-web',
  'prompt',
  'generate',
  'triad',
] as const
export type CorrectiveStepId = (typeof CORRECTIVE_STEP_IDS)[number]

const INDEXING = 'Indexing'
const QUERY = 'Query'

const flow: FlowGraph = {
  note: 'Trigger เลือกทาง: Correct ทำทาง refine, Incorrect ทำทางค้นเว็บ, Ambiguous ทำทั้งสองทาง แล้วรวมกันที่ Prompt',
  nodes: [
    { id: 'embed', label: 'Vector index', group: INDEXING },
    { id: 'retrieve', label: 'Retrieve', group: QUERY },
    { id: 'evaluate', label: 'Evaluator', group: QUERY },
    { id: 'decide', label: 'Trigger', group: QUERY },
    { id: 'split', label: 'Split strips', group: QUERY },
    { id: 'score-strips', label: 'Score strips', group: QUERY },
    { id: 'filter-strips', label: 'Filter strips', group: QUERY },
    { id: 'rewrite', label: 'Rewrite', group: QUERY },
    { id: 'web-search', label: 'Web search', group: QUERY },
    { id: 'score-web', label: 'Score web', group: QUERY },
    { id: 'filter-web', label: 'Filter web', group: QUERY },
    { id: 'prompt', label: 'Prompt', group: QUERY },
    { id: 'generate', label: 'Generate', group: QUERY },
    triadNode(QUERY),
  ],
  edges: [
    { from: 'embed', to: 'retrieve' },
    { from: 'retrieve', to: 'evaluate' },
    { from: 'evaluate', to: 'decide' },
    { from: 'decide', to: 'split', label: 'Correct' },
    { from: 'split', to: 'score-strips' },
    { from: 'score-strips', to: 'filter-strips' },
    { from: 'filter-strips', to: 'prompt' },
    { from: 'decide', to: 'rewrite', label: 'Incorrect' },
    { from: 'rewrite', to: 'web-search' },
    { from: 'web-search', to: 'score-web' },
    { from: 'score-web', to: 'filter-web' },
    { from: 'filter-web', to: 'prompt' },
    { from: 'prompt', to: 'generate' },
    { from: 'generate', to: 'triad' },
  ],
}

const STORE_DIMS = 4
const EVALUATOR = 'evaluator'

// A threshold the controls can hold: a hundredth from 0 to 1.
export const isThreshold = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1 && Number(n.toFixed(2)) === n

// The rewrite a question was given for web search, registered in data/source/queries.json.
function rewriteOf(data: Fixtures, queryId: string): GeneratedQuery {
  const rewrite = [...data.generated.values()].find((g) => g.from === queryId && g.kind === 'rewrite')
  if (!rewrite) throw new Error(`no rewrite registered for "${queryId}"; add one to src/data/source/queries.json`)
  return rewrite
}

type Refined = { scored: Ranked<Strip>[]; kept: Strip[] }

// Knowledge refinement (section 4.4): score each strip with the evaluator, keep the top strips above the filter, and
// recompose the kept ones in their original order.
function refine(data: Fixtures, queryId: string, strips: readonly Strip[]): Refined {
  const scored = rankByScore(strips, (s) => getStripScore(data, queryId, s.id))
  const kept = new Set(scored.filter((r) => stripFate(r.score, r.rank, STRIP_FILTER) === 'kept').map((r) => r.item.id))
  return { scored, kept: strips.filter((s) => kept.has(s.id)) }
}

function run(queryId: string, params: CorrectiveParams, data: Fixtures): Trace {
  if (!isThreshold(params.lower) || !isThreshold(params.upper) || !isThresholds(params)) {
    throw new Error(`thresholds must be hundredths from 0 to 1 with lower < upper, got ${params.lower} and ${params.upper}`)
  }
  const query = getQuery(data, queryId) // throws for a query without a fixture
  const chunks = data.chunks[CHUNK_SIZE]
  const title = (c: Chunk) => docTitle(data, c.docId)

  const dense = rankByScore(chunks, (c) => cosine(query.vector, c.vector))
  const retrieved = dense.slice(0, RETRIEVE_K)
  const evaluatorScores = getRerankScores(data, queryId)
  const evaluated = rankByScore(
    retrieved.map((r) => r.item),
    (c) => evaluatorScores.get(c.id) as number,
  )
  const action = triggerAction(
    evaluated.map((r) => r.score),
    params,
  )
  const internal = action === 'incorrect' ? null : refine(data, queryId, retrieved.flatMap((r) => getStrips(data, r.item.id)))
  const rewrite = action === 'correct' ? null : rewriteOf(data, queryId)
  const pages = rewrite ? getSearchResults(data, rewrite.id) : []
  const external = rewrite ? refine(data, queryId, pages.flatMap((p) => getStrips(data, p.id))) : null
  // Algorithm 1: internal knowledge, external knowledge, or the two concatenated
  const knowledge = [...(internal?.kept ?? []), ...(external?.kept ?? [])]
  const answer = generate('corrective', queryId, knowledge, data, rewrite ? 2 : 1) // the rewrite is an LLM call

  const row = (r: Ranked<Chunk>): RankRow => ({ id: r.item.id, docTitle: title(r.item), text: r.item.text, score: r.score, rank: r.rank })
  const stripRow = (r: Ranked<Strip>): RankRow => {
    const page = data.web.get(r.item.docId)
    return { id: r.item.id, docTitle: docTitle(data, r.item.docId), text: r.item.text, score: r.score, rank: r.rank, ...(page && { site: page.site }) }
  }
  const filterCut: Cut = { k: STRIP_FILTER.topK, param: 'top-k', to: 'llm', min: { value: STRIP_FILTER.min, param: 'เกณฑ์กรอง' } }
  const step = (id: CorrectiveStepId, provenance: Step['provenance'], durationMs: number, payload: StepPayload): Step => ({
    id,
    nodeId: id,
    provenance,
    durationMs,
    payload,
  })
  const evaluatorRanking = (rows: RankRow[], cut: Cut | null): StepPayload => ({
    kind: 'ranking',
    metric: `${EVALUATOR}: ${data.rerankerModel}`,
    basis: 'evaluator',
    rows,
    cut,
    unit: 'strip',
  })
  const denseRank = new Map(retrieved.map((r) => [r.item.id, r.rank]))
  const sample = chunks[0]
  if (!sample) throw new Error('the corpus has no chunks')

  const steps: Step[] = [
    step('embed', 'precomputed', 2500, {
      kind: 'vector-store',
      model: data.embeddingModel,
      dims: sample.vector.length,
      rows: chunks.map((c) => ({ id: c.id, docTitle: title(c), head: c.vector.slice(0, STORE_DIMS) })),
    }),
    step('retrieve', 'live', 3500, {
      kind: 'ranking',
      metric: 'cosine similarity',
      basis: 'vectors',
      rows: dense.map(row),
      cut: { k: RETRIEVE_K, param: 'top-k', to: 'evaluator' },
    }),
    step('evaluate', 'precomputed', 3500, {
      kind: 'ranking',
      metric: `${EVALUATOR}: ${data.rerankerModel}`,
      basis: 'evaluator',
      rows: evaluated.map((r) => ({ ...row(r), before: denseRank.get(r.item.id) as number })),
      cut: null,
      reorder: { by: `${EVALUATOR} (${data.rerankerModel})`, from: 'cosine', on: true },
    }),
    step('decide', 'live', 4500, {
      kind: 'trigger',
      metric: `${EVALUATOR}: ${data.rerankerModel}`,
      thresholds: { lower: params.lower, upper: params.upper },
      rows: evaluated.map((r) => ({ id: r.item.id, docTitle: title(r.item), score: r.score, zone: zoneOf(r.score, params) })),
      action,
    }),
  ]
  if (internal) {
    steps.push(
      step('split', 'precomputed', 3500, {
        kind: 'strips',
        chunks: retrieved.map(({ item: c }) => ({
          id: c.id,
          docTitle: title(c),
          text: c.text,
          strips: getStrips(data, c.id).map((s) => ({ id: s.id, start: s.start - c.start, end: s.end - c.start })),
        })),
      }),
      step('score-strips', 'precomputed', 3500, evaluatorRanking(internal.scored.map(stripRow), null)),
      step('filter-strips', 'live', 3000, evaluatorRanking(internal.scored.map(stripRow), filterCut)),
    )
  }
  if (rewrite && external) {
    getQuery(data, rewrite.id) // registered with fixtures like any query: a rewrite without them throws
    steps.push(
      step('rewrite', 'scripted', 3000, { kind: 'rewrite', question: query.text, query: { id: rewrite.id, text: rewrite.text } }),
      step('web-search', 'scripted', 3500, {
        kind: 'web-search',
        query: rewrite.text,
        split: true,
        pages: pages.map((p) => ({ id: p.id, title: p.title, site: p.site, paragraphs: getStrips(data, p.id).map((s) => ({ id: s.id, text: s.text })) })),
      }),
      step('score-web', 'precomputed', 3500, evaluatorRanking(external.scored.map(stripRow), null)),
      step('filter-web', 'live', 3000, evaluatorRanking(external.scored.map(stripRow), filterCut)),
    )
  }
  const prompt = buildPrompt(query.text, knowledge, data, 'strip')
  steps.push(
    step('prompt', 'live', 3500, prompt),
    step('generate', 'scripted', 1500 + answer.tokens.length * REVEAL_MS_PER_TOKEN, answer),
    triadStep(queryId, promptItems(prompt.parts), knowledge, data),
  )
  return { pipeline: 'corrective', queryId, steps }
}

export const corrective: Pipeline<CorrectiveParams> = {
  id: 'corrective',
  flow,
  defaultParams: DEFAULT_THRESHOLDS,
  run,
}
