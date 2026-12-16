import fixturesJson from './generated/fixtures.json'
import { fail, int, list, num, numbers, point, record, str, strings } from './parse'
import { corpus } from './source'
import { CHUNK_SIZES, type Chunk, type ChunkId, type ChunkParams, type ChunkSize, type Corpus, type DocId, type Fixtures, type QueryFixture, type QueryId } from './types'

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

export function parseFixtures(raw: unknown, src: Corpus): Fixtures {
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
  for (const question of src.questions.values()) {
    if (queries.get(question.id)?.text !== question.text) fail(`fixtures.queries.${question.id}`, STALE)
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
    answerTokens,
  }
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

export const fixtures: Fixtures = parseFixtures(fixturesJson, corpus)
