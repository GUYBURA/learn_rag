import fixturesJson from './generated/fixtures.json'
import claimsJson from './source/claims.json'
import { fail, int, list, num, numbers, point, record, str, strings } from './parse'
import { corpus, graphSource } from './source'
import {
  CHUNK_SIZES,
  type Chunk,
  type ChunkId,
  type ChunkParams,
  type ChunkSize,
  type Claim,
  type Community,
  type CommunityLevel,
  type Corpus,
  type DocId,
  type Document,
  type EntityId,
  type ExtractedRelation,
  type Fixtures,
  type GraphEdge,
  type GraphEntity,
  type GraphFixtures,
  type GraphSource,
  type QueryFixture,
  type QueryId,
  type ReportId,
  type Strip,
  type StripId,
  type TriadFixtures,
  type WebPage,
} from './types'

const STALE = 'fixtures are stale; run `uv run --project tools build-fixtures`'

export class UnknownQueryError extends Error {
  override name = 'UnknownQueryError'
  constructor(readonly queryId: string) {
    super(`no fixture for query "${queryId}"; register it in src/data/source/ and run build-fixtures`)
  }
}

function parseChunk(raw: unknown, path: string, size: ChunkSize, src: Corpus): Chunk {
  const r = record(raw, path)
  const docId = str(r.docId, `${path}.docId`) as DocId
  const doc = src.documents.get(docId) ?? fail(path, `unknown docId ${docId}; ${STALE}`)
  const start = int(r.start, `${path}.start`)
  const end = int(r.end, `${path}.end`)
  const text = str(r.text, `${path}.text`)
  if (doc.text.slice(start, end) !== text) fail(path, `text no longer matches the corpus; ${STALE}`)
  return {
    id: str(r.id, `${path}.id`) as ChunkId,
    docId,
    size,
    index: int(r.index, `${path}.index`),
    start,
    end,
    text,
    tokens: strings(r.tokens, `${path}.tokens`),
    vector: numbers(r.vector, `${path}.vector`),
    xy: point(r.xy, `${path}.xy`),
  }
}

function parseQuery(id: QueryId, raw: unknown, path: string): QueryFixture {
  const r = record(raw, path)
  const xy = record(r.xy, `${path}.xy`)
  return {
    id,
    text: str(r.text, `${path}.text`),
    tokens: strings(r.tokens, `${path}.tokens`),
    vector: numbers(r.vector, `${path}.vector`),
    xy: { S: point(xy.S, `${path}.xy.S`), M: point(xy.M, `${path}.xy.M`), L: point(xy.L, `${path}.xy.L`) },
  }
}

// The generated half of the graph, joined to graph.json. Order and ids must match the source, or the build is stale.
function parseGraph(raw: unknown, src: Corpus, graph: GraphSource, chunksM: readonly Chunk[], dim: number): GraphFixtures {
  const r = record(raw, 'fixtures.graph')
  const sourceEntities = [...graph.entities.values()]
  const rawEntities = list(r.entities, 'fixtures.graph.entities')
  if (rawEntities.length !== sourceEntities.length) fail('fixtures.graph.entities', STALE)
  const entities = new Map<EntityId, GraphEntity>(
    sourceEntities.map((entity, i) => {
      const path = `fixtures.graph.entities[${i}]`
      const e = record(rawEntities[i], path)
      if (e.id !== entity.id) fail(path, STALE)
      const vector = numbers(e.vector, `${path}.vector`)
      if (vector.length !== dim) fail(`${path}.vector`, `vector has ${vector.length} dims, expected ${dim}`)
      return [entity.id, { ...entity, degree: int(e.degree, `${path}.degree`), xy: point(e.xy, `${path}.xy`), vector }]
    }),
  )
  const chunks = new Map(chunksM.map((c) => [c.id as string, c]))
  const rawRelations = list(r.relations, 'fixtures.graph.relations')
  if (rawRelations.length !== graph.relations.length) fail('fixtures.graph.relations', STALE)
  const relations = graph.relations.map((relation, i): ExtractedRelation => {
    const path = `fixtures.graph.relations[${i}]`
    const g = record(rawRelations[i], path)
    const chunk = chunks.get(str(g.chunkId, `${path}.chunkId`))
    const { evidence } = relation
    const holds = chunk && chunk.docId === evidence.docId && chunk.start <= evidence.start && evidence.end <= chunk.end
    if (g.source !== relation.source || g.target !== relation.target || !holds) fail(path, STALE)
    return { ...relation, chunkId: chunk.id }
  })
  const entityId = (value: unknown, path: string) => {
    const id = str(value, path) as EntityId
    if (!entities.has(id)) fail(path, `unknown entity ${id}; ${STALE}`)
    return id
  }
  const edges = list(r.edges, 'fixtures.graph.edges').map((raw, i): GraphEdge => {
    const path = `fixtures.graph.edges[${i}]`
    const e = record(raw, path)
    return { source: entityId(e.source, `${path}.source`), target: entityId(e.target, `${path}.target`), weight: int(e.weight, `${path}.weight`) }
  })
  const levels = list(r.levels, 'fixtures.graph.levels').map((raw, l): CommunityLevel => {
    const path = `fixtures.graph.levels[${l}]`
    const level = record(raw, path)
    const communities = list(level.communities, `${path}.communities`).map((raw, i): Community => {
      const p = `${path}.communities[${i}]`
      const c = record(raw, p)
      const members = list(c.members, `${p}.members`).map((m, j) => entityId(m, `${p}.members[${j}]`))
      const reportId = str(c.reportId, `${p}.reportId`) as ReportId
      if (graph.reports.get(reportId)?.members.join() !== members.join()) fail(`${p}.reportId`, STALE)
      return { id: str(c.id, `${p}.id`), members, reportId }
    })
    return { resolution: num(level.resolution, `${path}.resolution`), communities }
  })
  const scoresRaw = record(r.reportScores, 'fixtures.graph.reportScores')
  const reportScores = new Map<QueryId, ReadonlyMap<ReportId, number>>()
  for (const id of src.questions.keys()) {
    const t = record(scoresRaw[id], `fixtures.graph.reportScores.${id}`)
    reportScores.set(id, new Map([...graph.reports.keys()].map((rid) => [rid, num(t[rid], `fixtures.graph.reportScores.${id}.${rid}`)] as const)))
  }
  return { entities, relations, edges, levels, reports: graph.reports, partials: graph.partials, reportScores }
}

// The Triad's scores, lists aligned with `items`, joined to claims.json. Claims sit in text order and match the answer.
function parseTriad(raw: unknown, claimsRaw: unknown, src: Corpus): TriadFixtures {
  const r = record(raw, 'fixtures.triad')
  const items = strings(r.items, 'fixtures.triad.items')
  const aligned = (value: unknown, path: string) => {
    const scores = numbers(value, path)
    if (scores.length !== items.length) fail(path, STALE)
    return new Map(items.map((id, i) => [id, scores[i] as number]))
  }
  const contextRaw = record(r.context, 'fixtures.triad.context')
  const context = new Map([...src.questions.keys()].map((id) => [id, aligned(contextRaw[id], `fixtures.triad.context.${id}`)] as const))
  const claimsSource = record(record(claimsRaw, 'claims').claims, 'claims.claims')
  const claimsScores = record(r.claims, 'fixtures.triad.claims')
  const answersRaw = record(r.answers, 'fixtures.triad.answers')
  const claims = new Map<string, readonly Claim[]>()
  const answers = new Map<string, number>()
  for (const answer of [...src.answers.values()].flat()) {
    const path = `claims.claims.${answer.id}`
    const scores = list(claimsScores[answer.id], `fixtures.triad.claims.${answer.id}`)
    const mine = list(claimsSource[answer.id], path)
    if (scores.length !== mine.length) fail(`fixtures.triad.claims.${answer.id}`, STALE)
    let prev = 0
    claims.set(
      answer.id,
      mine.map((c, i): Claim => {
        const claim = record(c, `${path}[${i}]`)
        const start = int(claim.start, `${path}[${i}].start`)
        const end = int(claim.end, `${path}[${i}].end`)
        const text = answer.text.slice(start, end)
        if (start < prev || end <= start || text !== str(claim.quote, `${path}[${i}].quote`)) fail(`${path}[${i}]`, 'claim does not match its answer text; run locate-evidence')
        prev = end
        return { start, end, text, scores: aligned(scores[i], `fixtures.triad.claims.${answer.id}[${i}]`) }
      }),
    )
    answers.set(answer.id, num(answersRaw[answer.id], `fixtures.triad.answers.${answer.id}`))
  }
  return { context, claims, answers }
}

export function parseFixtures(raw: unknown, src: Corpus, graph: GraphSource = graphSource, claims: unknown = claimsJson): Fixtures {
  const r = record(raw, 'fixtures')
  const manifest = record(r.manifest, 'fixtures.manifest')
  const chunksRaw = record(r.chunks, 'fixtures.chunks')
  const chunks = Object.fromEntries(
    CHUNK_SIZES.map((size) => [
      size,
      list(chunksRaw[size], `fixtures.chunks.${size}`).map((c, i) => parseChunk(c, `fixtures.chunks.${size}[${i}]`, size, src)),
    ]),
  ) as Record<ChunkSize, Chunk[]>

  const queries = new Map<QueryId, QueryFixture>()
  for (const [id, q] of Object.entries(record(r.queries, 'fixtures.queries'))) {
    queries.set(id as QueryId, parseQuery(id as QueryId, q, `fixtures.queries.${id}`))
  }
  for (const query of [...src.questions.values(), ...src.generated.values()]) {
    if (queries.get(query.id)?.text !== query.text) fail(`fixtures.queries.${query.id}`, STALE)
  }

  const dim = chunks.M[0]?.vector.length ?? fail('fixtures.chunks.M', 'empty')
  for (const v of [...CHUNK_SIZES.flatMap((s) => chunks[s]), ...queries.values()]) {
    if (v.vector.length !== dim) fail(`fixtures:${v.id}`, `vector has ${v.vector.length} dims, expected ${dim}`)
  }

  const rerank = new Map<QueryId, ReadonlyMap<ChunkId, number>>()
  for (const [id, table] of Object.entries(record(r.rerank, 'fixtures.rerank'))) {
    const t = record(table, `fixtures.rerank.${id}`)
    const scores = new Map(chunks.M.map((c) => [c.id, num(t[c.id], `fixtures.rerank.${id}.${c.id}`)] as const))
    rerank.set(id as QueryId, scores)
  }

  // Strips of every M chunk and every web page, each within its source and in order.
  const stripsRaw = record(r.strips, 'fixtures.strips')
  const sources = new Map<string, { docId: DocId; start: number; end: number; text: string }>([
    ...chunks.M.map((c) => [c.id as string, { docId: c.docId, start: c.start, end: c.end, text: (src.documents.get(c.docId) as Document).text }] as const),
    ...[...src.web.values()].map((p) => [p.id as string, { docId: p.id, start: 0, end: p.text.length, text: p.text }] as const),
  ])
  const strips = new Map<string, readonly Strip[]>()
  for (const [source, s] of sources) {
    const path = `fixtures.strips.${source}`
    let prev = s.start
    const parsed = list(stripsRaw[source], path).map((pair, i): Strip => {
      const [start, end, ...rest] = numbers(pair, `${path}[${i}]`)
      if (start === undefined || end === undefined || rest.length > 0 || start < prev || end <= start || end > s.end) fail(`${path}[${i}]`, STALE)
      prev = end
      return { id: `${source}/${i}` as StripId, source, docId: s.docId, start, end, text: s.text.slice(start, end) }
    })
    if (parsed.length === 0) fail(path, STALE)
    strips.set(source, parsed)
  }
  const stripIds = [...strips.values()].flat().map((s) => s.id)
  const stripScores = new Map<QueryId, ReadonlyMap<StripId, number>>()
  for (const id of src.questions.keys()) {
    const t = record(record(r.stripScores, 'fixtures.stripScores')[id], `fixtures.stripScores.${id}`)
    stripScores.set(id, new Map(stripIds.map((sid) => [sid, num(t[sid], `fixtures.stripScores.${id}.${sid}`)] as const)))
  }

  const tokensRaw = record(r.answerTokens, 'fixtures.answerTokens')
  const answerTokens = new Map<string, readonly string[]>()
  for (const answer of [...src.answers.values()].flat()) {
    const tokens = strings(tokensRaw[answer.id], `fixtures.answerTokens.${answer.id}`)
    if (tokens.join('') !== answer.text) fail(`fixtures.answerTokens.${answer.id}`, STALE)
    answerTokens.set(answer.id, tokens)
  }

  const paramsRaw = record(manifest.chunkParams, 'fixtures.manifest.chunkParams')
  const chunkParams = Object.fromEntries(
    CHUNK_SIZES.map((size) => {
      const p = record(paramsRaw[size], `fixtures.manifest.chunkParams.${size}`)
      return [size, { size: int(p.size, `chunkParams.${size}.size`), overlap: int(p.overlap, `chunkParams.${size}.overlap`) }]
    }),
  ) as Record<ChunkSize, ChunkParams>

  return {
    ...src,
    embeddingModel: str(manifest.embeddingModel, 'fixtures.manifest.embeddingModel'),
    rerankerModel: str(manifest.rerankerModel, 'fixtures.manifest.rerankerModel'),
    chunkParams,
    chunks,
    queries,
    rerank,
    strips,
    stripScores,
    answerTokens,
    graph: parseGraph(r.graph, src, graph, chunks.M, dim),
    triad: parseTriad(r.triad, claims, src),
  }
}

// The judge's score of one context item for one question. A pair without a fixture throws, never scores 0.
export function getContextScore(data: Fixtures, queryId: string, itemId: string): number {
  const scores = data.triad.context.get(queryId as QueryId)
  if (!scores) throw new UnknownQueryError(queryId)
  const score = scores.get(itemId)
  if (score === undefined) throw new Error(`no judge score for ${queryId} and context item ${itemId}; run build-fixtures`)
  return score
}

export function getClaims(data: Fixtures, answerId: string): readonly Claim[] {
  const claims = data.triad.claims.get(answerId)
  if (!claims) throw new Error(`no claims for answer ${answerId}; add them to src/data/source/claims.json`)
  return claims
}

export function getAnswerScore(data: Fixtures, answerId: string): number {
  const score = data.triad.answers.get(answerId)
  if (score === undefined) throw new Error(`no answer relevance for ${answerId}; run build-fixtures`)
  return score
}

// Global search's importance of one report for one question. A pair without a fixture throws, never scores 0.
export function getReportScore(data: Fixtures, queryId: string, reportId: ReportId): number {
  const scores = data.graph.reportScores.get(queryId as QueryId)
  if (!scores) throw new UnknownQueryError(queryId)
  const score = scores.get(reportId)
  if (score === undefined) throw new Error(`no report score for ${queryId} and report ${reportId}; run build-fixtures`)
  return score
}

export function getQuery(data: Fixtures, id: string): QueryFixture {
  const query = data.queries.get(id as QueryId)
  if (!query) throw new UnknownQueryError(id)
  return query
}

export function getRerankScores(data: Fixtures, id: string): ReadonlyMap<ChunkId, number> {
  const scores = data.rerank.get(id as QueryId)
  if (!scores) throw new UnknownQueryError(id)
  return scores
}

export function getStrips(data: Fixtures, source: string): readonly Strip[] {
  const strips = data.strips.get(source)
  if (!strips) throw new Error(`no strips for ${source}; run build-fixtures`)
  return strips
}

// The evaluator's score of one strip for one question. A pair without a fixture throws, never scores 0.
export function getStripScore(data: Fixtures, queryId: string, stripId: StripId): number {
  const scores = data.stripScores.get(queryId as QueryId)
  if (!scores) throw new UnknownQueryError(queryId)
  const score = scores.get(stripId)
  if (score === undefined) throw new Error(`no evaluator score for ${queryId} and strip ${stripId}; run build-fixtures`)
  return score
}

// The pages a generated query returns from the scripted web search.
export function getSearchResults(data: Fixtures, queryId: string): readonly WebPage[] {
  const ids = data.searches.get(queryId as QueryId)
  if (!ids) throw new UnknownQueryError(queryId)
  return ids.map((id) => data.web.get(id) as WebPage)
}

export const fixtures: Fixtures = parseFixtures(fixturesJson, corpus)
