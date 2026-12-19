// Graph RAG (Edge et al. 2024). Indexing: an LLM reads every M chunk and writes the entities and relations it finds;
// the same entity across chunks merges into one node; Leiden groups the graph into communities; an LLM writes a
// report for each. Local search starts from the entities nearest the question and gathers the relations, community
// reports and source chunks around them. Global search asks every report of a level for a partial answer with an
// importance score, keeps the most important, and reduces them into one answer.
//
// Scripted: the extraction and the reports (graph.json), the partial answers and the answers. Precomputed:
// communities, layout, entity vectors, and the reranker's importance scores, standing in for the LLM's own rating.
// Live: entity matching, expansion, context fit, the filter, and which answer the context supports.

import { getQuery, getReportScore } from '../../data/fixtures'
import type { Chunk, CommunityReport, EntityId, ExtractedRelation, Fixtures, ReportId } from '../../data/types'
import { REVEAL_MS_PER_TOKEN } from '../../engine/timing'
import type { FlowGraph, GraphEdge, GraphNode, GraphRelation, Pipeline, PromptPart, Step, StepPayload, Trace } from '../../engine/types'
import { cosine } from '../../retrieval/cosine'
import { expandRelations, fitCount, rankCommunities, rankSources } from '../../retrieval/graph'
import { rankByScore } from '../../retrieval/rank'
import { docTitle, generate, PROMPT_INSTRUCTION, promptText, type Passage } from '../generate'
import { promptItems, triadNode, triadStep } from '../triad'
import { LLM_CALLS as NAIVE_LLM_CALLS } from '../naive'

export const MODES = ['local', 'global'] as const
export type Mode = (typeof MODES)[number]
export const LEVELS = [0, 1] as const // Leiden resolutions in tools/, coarse then fine
export type Level = (typeof LEVELS)[number]
export type GraphParams = { mode: Mode; level: Level }

export const CHUNK_SIZE = 'M' // every pipeline but Naive is locked to M
export const MATCH_K = 5 // entities local search starts from
// Local search's context in characters, shared between its parts as GraphRAG shares its token budget.
export const CONTEXT_CHARS = 2400
export const CONTEXT_SHARES = { report: 0.25, relation: 0.25, source: 0.5 } as const
// Partial answers that reach the reduce. The reranker's scores differ by orders of magnitude between questions
// (themes tops out near 0.005), so the filter keeps the best few rather than cutting at a fixed score.
export const REDUCE_REPORTS = 3
// A report's partial answer when it holds nothing toward the question, as GraphRAG's map step says.
export const NO_PARTIAL = 'รายงานนี้ไม่มีข้อมูลที่ตอบคำถามนี้'
// Why the filter drops such a report before ranking: GraphRAG's LLM scores it 0.
const NO_DATA_REASON = 'คำตอบย่อยบอกว่าไม่มีข้อมูล จึงตัดก่อนเรียง'
const NAIVE_INDEXING_CALLS = 0 // Naive embeds chunks; no LLM reads them

export const INDEXING_STEP_IDS = ['chunks', 'extract', 'merge', 'communities', 'reports'] as const
export const GRAPH_STEP_IDS = {
  local: [...INDEXING_STEP_IDS, 'match', 'expand', 'context', 'prompt', 'generate', 'triad'],
  global: [...INDEXING_STEP_IDS, 'map', 'filter', 'reduce', 'generate', 'triad'],
} as const
export type GraphStepId = (typeof GRAPH_STEP_IDS)[Mode][number]

const INDEXING = 'Indexing'
const QUERY = 'Query'

const flow: FlowGraph = {
  nodes: [
    { id: 'chunks', label: 'Chunk', group: INDEXING },
    { id: 'extract', label: 'Extract', group: INDEXING },
    { id: 'merge', label: 'Merge', group: INDEXING },
    { id: 'communities', label: 'Communities', group: INDEXING },
    { id: 'reports', label: 'Reports', group: INDEXING },
    { id: 'match', label: 'Match entities', group: QUERY },
    { id: 'expand', label: 'Expand', group: QUERY },
    { id: 'context', label: 'Context', group: QUERY },
    { id: 'prompt', label: 'Prompt', group: QUERY },
    { id: 'map', label: 'Map', group: QUERY },
    { id: 'filter', label: 'Filter', group: QUERY },
    { id: 'reduce', label: 'Reduce', group: QUERY },
    { id: 'generate', label: 'Generate', group: QUERY },
    triadNode(QUERY),
  ],
  edges: [
    { from: 'chunks', to: 'extract' },
    { from: 'extract', to: 'merge' },
    { from: 'merge', to: 'communities' },
    { from: 'communities', to: 'reports' },
    { from: 'reports', to: 'match', label: 'local' },
    { from: 'reports', to: 'map', label: 'global' },
    { from: 'match', to: 'expand' },
    { from: 'expand', to: 'context' },
    { from: 'context', to: 'prompt' },
    { from: 'prompt', to: 'generate' },
    { from: 'map', to: 'filter' },
    { from: 'filter', to: 'reduce' },
    { from: 'reduce', to: 'generate' },
    { from: 'generate', to: 'triad' },
  ],
  note: 'local และ global ใช้ดัชนีเดียวกัน แต่ละครั้งเดินได้ทางเดียว เลือกทางที่ปุ่ม search ด้านบน',
}

export const isGraphParams = (p: GraphParams) => MODES.includes(p.mode) && LEVELS.includes(p.level)

const relationId = (i: number) => `relation:${i}`

// What a context item rests on, for the evidence check: a relation, the words it was extracted from; a report, the
// words of every relation inside its community, which it was written from.
function relationPassage(r: ExtractedRelation, i: number): Passage {
  return { id: relationId(i), docId: r.evidence.docId, start: r.evidence.start, end: r.evidence.end, text: r.evidence.quote }
}
function reportPassages(data: Fixtures, report: CommunityReport): Passage[] {
  const members = new Set<string>(report.members)
  return data.graph.relations.flatMap((r, i) => (members.has(r.source) && members.has(r.target) ? [relationPassage(r, i)] : []))
}

function getReport(data: Fixtures, id: ReportId): CommunityReport {
  const report = data.graph.reports.get(id)
  if (!report) throw new Error(`no report ${id}; run build-fixtures`)
  return report
}

function run(queryId: string, params: GraphParams, data: Fixtures): Trace {
  if (!isGraphParams(params)) throw new Error(`graph params must be a mode of ${MODES.join('/')} and a level of ${LEVELS.join('/')}`)
  const query = getQuery(data, queryId) // throws for a query without a fixture
  const level = data.graph.levels[params.level]
  if (!level) throw new Error(`no community level ${params.level}; run build-fixtures`)
  const chunks = data.chunks[CHUNK_SIZE]
  const chunkById = new Map<string, Chunk>(chunks.map((c) => [c.id, c]))
  const name = (id: EntityId) => data.graph.entities.get(id)?.name ?? id
  const nodes: GraphNode[] = [...data.graph.entities.values()].map((e) => ({ id: e.id, name: e.name, type: e.type, xy: e.xy, degree: e.degree }))
  const edges: readonly GraphEdge[] = data.graph.edges
  const relations: GraphRelation[] = data.graph.relations.map((r, i) => ({
    id: relationId(i),
    source: r.source,
    target: r.target,
    label: r.label,
    chunkId: r.chunkId,
    quote: r.evidence.quote,
  }))
  const extractCalls = chunks.length // the LLM reads every chunk, whether or not it finds anything
  const reportCalls = level.communities.length
  const baseline = { label: 'Naive', llmCalls: NAIVE_INDEXING_CALLS }
  const communities = (withReports: boolean) =>
    level.communities.map((c) => {
      const report = getReport(data, c.reportId)
      return { id: c.id, members: c.members, report: withReports ? { id: report.id, title: report.title, text: report.text } : null }
    })

  // The chunking scene shows one document: where the evidence lives, or else the first one.
  const exampleDocId = data.questions.get(query.id)?.gold[0]?.docId ?? chunks[0]?.docId
  const exampleDoc = exampleDocId && data.documents.get(exampleDocId)
  if (!exampleDoc) throw new Error('the corpus has no chunks')
  const settings = data.chunkParams[CHUNK_SIZE]
  const step = (id: GraphStepId, provenance: Step['provenance'], durationMs: number, payload: StepPayload): Step => ({ id, nodeId: id, provenance, durationMs, payload })

  const steps: Step[] = [
    step('chunks', 'precomputed', 3500, {
      kind: 'chunking',
      chunkSize: CHUNK_SIZE,
      target: settings.size,
      overlap: settings.overlap,
      doc: { id: exampleDoc.id, title: exampleDoc.title, text: exampleDoc.text },
      chunks: chunks.filter((c) => c.docId === exampleDoc.id).map((c) => ({ id: c.id, start: c.start, end: c.end })),
      totalDocs: data.documents.size,
      totalChunks: chunks.length,
    }),
    ...(['extract', 'merge'] as const).map((stage) =>
      step(stage, stage === 'extract' ? 'scripted' : 'precomputed', stage === 'extract' ? 6000 : 3500, {
        kind: 'graph-build',
        stage,
        chunks: chunks.map((c) => ({ id: c.id, docTitle: docTitle(data, c.docId) })),
        nodes,
        relations,
        edges,
        llmCalls: extractCalls,
      }),
    ),
    step('communities', 'precomputed', 3500, {
      kind: 'graph-communities',
      stage: 'detect',
      level: params.level,
      resolution: level.resolution,
      nodes,
      edges,
      communities: communities(false),
      llmCalls: { extract: extractCalls, reports: 0 },
      baseline,
    }),
    step('reports', 'scripted', 4500, {
      kind: 'graph-communities',
      stage: 'report',
      level: params.level,
      resolution: level.resolution,
      nodes,
      edges,
      communities: communities(true),
      llmCalls: { extract: extractCalls, reports: reportCalls },
      baseline,
    }),
  ]

  if (params.mode === 'local') {
    const matched = rankByScore([...data.graph.entities.values()], (e) => cosine(query.vector, e.vector))
    const seeds = matched.slice(0, MATCH_K).map((r) => r.item.id as string)
    const expanded = expandRelations(
      seeds,
      data.graph.relations.map((r, i) => ({ ...r, i })),
    )
    const around = expanded.map((x) => x.item)
    const ranked = rankCommunities(level.communities, seeds).map((r) => ({ community: r.item, seeds: r.score, report: getReport(data, r.item.reportId) }))
    const sources = rankSources(seeds, data.graph.relations).map((id) => chunkById.get(id) as Chunk)

    // Each part fills up to its share; what does not fit is shown as dropped.
    const reportItems = ranked.map(({ report }) => ({ id: report.id as string, title: report.title, text: report.text }))
    const relationItems = around.map((r) => ({ id: relationId(r.i), title: `${name(r.source)} → ${name(r.target)}`, text: r.label }))
    const sourceItems = sources.map((c) => ({ id: c.id, title: docTitle(data, c.docId), text: c.text }))
    const fill = <T extends { title: string; text: string }>(items: T[], share: number) => {
      const budget = Math.floor(CONTEXT_CHARS * share)
      const kept = fitCount(items, (x) => x.title.length + x.text.length, budget)
      return { budget, kept, items: items.map((x, i) => ({ ...x, chars: x.title.length + x.text.length, kept: i < kept })) }
    }
    const parts = {
      report: fill(reportItems, CONTEXT_SHARES.report),
      relation: fill(relationItems, CONTEXT_SHARES.relation),
      source: fill(sourceItems, CONTEXT_SHARES.source),
    }

    const keptReports = ranked.slice(0, parts.report.kept)
    const keptRelations = around.slice(0, parts.relation.kept)
    const keptSources = sources.slice(0, parts.source.kept)
    const context: Passage[] = [
      ...keptReports.flatMap(({ report }) => reportPassages(data, report)),
      ...keptRelations.map((r) => relationPassage(r, r.i)),
      ...keptSources.map((c) => ({ id: c.id, docId: c.docId, start: c.start, end: c.end, text: c.text })),
    ]
    let n = 0
    const promptParts: PromptPart[] = [
      { kind: 'instruction', text: PROMPT_INSTRUCTION },
      ...keptReports.map(({ report }): PromptPart => ({ kind: 'report', id: report.id, number: ++n, title: report.title, text: report.text })),
      ...keptRelations.map((r): PromptPart => ({ kind: 'relation', id: relationId(r.i), number: ++n, source: name(r.source), target: name(r.target), label: r.label })),
      ...keptSources.map((c): PromptPart => ({ kind: 'chunk', id: c.id, number: ++n, docTitle: docTitle(data, c.docId), text: c.text })),
      { kind: 'question', text: query.text },
    ]
    const answer = generate('graph', queryId, context, data, NAIVE_LLM_CALLS)

    steps.push(
      step('match', 'live', 3500, {
        kind: 'ranking',
        metric: 'cosine similarity',
        basis: 'vectors',
        unit: 'entity',
        rows: matched.map((r) => ({ id: r.item.id, docTitle: r.item.type, text: r.item.name, score: r.score, rank: r.rank })),
        cut: { k: MATCH_K, param: 'entities', to: 'context' },
      }),
      step('expand', 'live', 4500, {
        kind: 'graph-walk',
        nodes,
        edges,
        seeds,
        relations: expanded.map(({ item, seedLinks }) => ({ ...(relations[item.i] as GraphRelation), seedLinks })),
        communities: ranked.map(({ community, report, seeds: s }) => ({ id: community.id, reportId: report.id, title: report.title, members: community.members, seeds: s })),
        sources: sources.map((c) => ({ id: c.id, docTitle: docTitle(data, c.docId), text: c.text })),
      }),
      step('context', 'live', 4000, {
        kind: 'graph-context',
        budget: CONTEXT_CHARS,
        parts: (['report', 'relation', 'source'] as const).map((part) => ({ part, budget: parts[part].budget, items: parts[part].items })),
      }),
      step('prompt', 'live', 3500, { kind: 'prompt', parts: promptParts, chars: promptText(promptParts).length }),
      step('generate', 'scripted', 1500 + answer.tokens.length * REVEAL_MS_PER_TOKEN, { ...answer, baseline: { label: 'Naive', llmCalls: NAIVE_LLM_CALLS } }),
      triadStep(queryId, promptItems(promptParts), context, data),
    )
    return { pipeline: 'graph', queryId, steps }
  }

  // Global: map every report of the level, filter by importance, reduce.
  const rows = level.communities.map((c) => {
    const report = getReport(data, c.reportId)
    const partial = data.graph.partials.find((p) => p.queryId === query.id && p.reportId === report.id)
    return { report, partial, score: getReportScore(data, query.id, report.id) }
  })
  // GraphRAG drops map answers scored 0, those with nothing toward the question, before it sorts and cuts. Here that
  // is a report with no partial answer. If none is left, GraphRAG skips the reduce call and says it has no data.
  const answered = rankByScore(
    rows.filter((r) => r.partial),
    (r) => r.score,
  )
  const empty = rankByScore(
    rows.filter((r) => !r.partial),
    (r) => r.score,
  )
  const kept = answered.slice(0, REDUCE_REPORTS)
  const partialText = (r: (typeof rows)[number]) => r.partial?.text ?? NO_PARTIAL
  const context: Passage[] = kept.flatMap(({ item }) =>
    (item.partial?.requiresEvidence ?? []).map((s, i) => ({ id: `${item.report.id}:${i}`, docId: s.docId, start: s.start, end: s.end, text: s.quote })),
  )
  const llmCalls = rows.length + (kept.length > 0 ? 1 : 0) // one map call per report, then the reduce
  const answer = generate('graph', queryId, context, data, llmCalls)
  const partials = kept.map(({ item }) => ({ id: item.report.id, title: item.report.title, text: partialText(item), score: item.score }))
  const metric = 'reranker relevance'

  steps.push(
    step('map', 'scripted', 5000, {
      kind: 'report-map',
      level: params.level,
      metric,
      rows: rows.map((r) => ({ id: r.report.id, title: r.report.title, text: r.report.text, partial: partialText(r), score: r.score })),
      llmCalls: rows.length,
    }),
    step('filter', 'live', 3500, {
      kind: 'ranking',
      metric,
      basis: 'cross-encoder',
      unit: 'report',
      rows: [
        ...answered.map((r) => ({ id: r.item.report.id, docTitle: r.item.report.title, text: partialText(r.item), score: r.score, rank: r.rank })),
        ...empty.map((r) => ({
          id: r.item.report.id,
          docTitle: r.item.report.title,
          text: NO_PARTIAL,
          score: r.score,
          rank: answered.length + r.rank,
          dropped: NO_DATA_REASON,
        })),
      ],
      cut: { k: REDUCE_REPORTS, param: 'reports', to: 'context' },
    }),
    step('reduce', 'live', 3500, {
      kind: 'report-reduce',
      partials,
      question: query.text,
      chars: partials.reduce((sum, p) => sum + p.text.length, 0) + query.text.length,
    }),
    step('generate', 'scripted', 1500 + answer.tokens.length * REVEAL_MS_PER_TOKEN, { ...answer, baseline: { label: 'Naive', llmCalls: NAIVE_LLM_CALLS } }),
    // Global search's LLM reads the reports, through the partial answers mapped from them
    triadStep(
      queryId,
      kept.map(({ item }) => ({ id: item.report.id, title: item.report.title, text: item.report.text })),
      context,
      data,
    ),
  )
  return { pipeline: 'graph', queryId, steps }
}

export const DEFAULT_PARAMS: GraphParams = { mode: 'local', level: 0 }

export const graph: Pipeline<GraphParams> = { id: 'graph', flow, defaultParams: DEFAULT_PARAMS, run }
