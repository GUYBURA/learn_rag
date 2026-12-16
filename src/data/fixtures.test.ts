import { describe, expect, it } from 'vitest'
import fixturesJson from './generated/fixtures.json'
import { UnknownQueryError, fixtures, getQuery, getRerankScores, getSearchResults, getStripScore, getStrips, parseFixtures } from './fixtures'
import { DataError } from './parse'
import answersJson from './source/answers.json'
import { corpus, parseCorpus } from './source'
import { CHUNK_SIZES, type StripId } from './types'

describe('source boundary', () => {
  it('loads the corpus and the five questions from the AGENTS.md table', () => {
    expect(corpus.documents.size).toBeGreaterThanOrEqual(10)
    expect([...corpus.questions.keys()]).toEqual(['battery', 'error-code', 'not-in-corpus', 'multi-hop', 'themes'])
  })

  it('rejects a span whose offsets no longer match its quote', () => {
    const docs = { documents: [{ id: 'd', title: 't', kind: 'manual', text: 'abcdef' }] }
    const bad = { questions: [{ id: 'q', text: 'x', gold: [{ docId: 'd', start: 0, end: 3, quote: 'abd' }] }] }
    expect(() => parseCorpus(docs, bad, { answers: [] })).toThrow(DataError)
  })

  it('rejects characters outside the BMP, where JS and Python offsets would disagree', () => {
    const docs = { documents: [{ id: 'd', title: 't', kind: 'manual', text: 'ok \u{1f600}' }] }
    expect(() => parseCorpus(docs, { questions: [] }, { answers: [] })).toThrow(DataError)
  })
})

describe('scripted answers boundary', () => {
  const docs = { documents: [{ id: 'd', title: 't', kind: 'manual', text: 'abcdef' }] }
  const questions = { questions: [{ id: 'q', text: 'x', gold: [] }] }
  const span = { docId: 'd', start: 0, end: 3, quote: 'abc' }
  const answer = (id: string, extra: object) => ({ id, queryId: 'q', verdict: 'correct', text: id, note: '', ...extra })

  it('loads every question with its answers in file order, fallback last', () => {
    for (const [id, answers] of corpus.answers) {
      expect(corpus.questions.has(id)).toBe(true)
      expect(answers.at(-1)?.requiresEvidence).toEqual([])
      expect(answers.slice(0, -1).every((a) => a.requiresEvidence.length > 0)).toBe(true)
    }
    expect([...corpus.answers.keys()]).toEqual([...corpus.questions.keys()])
    expect(corpus.answers.get('error-code' as never)?.map((a) => a.id)).toEqual(
      answersJson.answers.filter((a) => a.queryId === 'error-code').map((a) => a.id),
    )
  })

  it('rejects a question whose answers do not end in a fallback', () => {
    const noFallback = { answers: [answer('a', { requiresEvidence: [span] })] }
    expect(() => parseCorpus(docs, questions, noFallback)).toThrow(DataError)
  })

  it('rejects evidence on the fallback and a non-fallback without evidence', () => {
    expect(() => parseCorpus(docs, questions, { answers: [answer('f', { fallback: true, requiresEvidence: [span] })] })).toThrow(DataError)
    expect(() => parseCorpus(docs, questions, { answers: [answer('a', { requiresEvidence: [] })] })).toThrow(DataError)
  })

  it('accepts evidence followed by one fallback', () => {
    const ok = { answers: [answer('a', { requiresEvidence: [span] }), answer('f', { fallback: true, requiresEvidence: [] })] }
    expect(parseCorpus(docs, questions, ok).answers.get('q' as never)?.map((a) => a.id)).toEqual(['a', 'f'])
  })
})

describe('fixtures boundary', () => {
  it('parses every chunk size with text that matches the corpus', () => {
    for (const size of CHUNK_SIZES) {
      expect(fixtures.chunks[size].length).toBeGreaterThan(0)
      for (const c of fixtures.chunks[size]) {
        expect(corpus.documents.get(c.docId)?.text.slice(c.start, c.end)).toBe(c.text)
      }
    }
    expect(fixtures.chunks.M.length).toBeGreaterThanOrEqual(35)
    expect(fixtures.chunks.M.length).toBeLessThanOrEqual(50)
  })

  it('fails loudly when a chunk no longer matches the corpus (stale fixtures)', () => {
    const stale = structuredClone(fixturesJson) as { chunks: { M: { text: string }[] } }
    const first = stale.chunks.M[0]
    if (!first) throw new Error('no chunks')
    first.text = `${first.text}x`
    expect(() => parseFixtures(stale, corpus)).toThrow(/stale/)
  })

  it('fails loudly when the display tokens of an answer no longer spell its text (stale fixtures)', () => {
    const stale = structuredClone(fixturesJson) as { answerTokens: Record<string, string[]> }
    stale.answerTokens['battery-fallback'] = ['x']
    expect(() => parseFixtures(stale, corpus)).toThrow(/stale/)
  })

  it('throws UnknownQueryError for a query without a fixture', () => {
    expect(() => getQuery(fixtures, 'what-is-the-meaning-of-life')).toThrow(UnknownQueryError)
    expect(() => getRerankScores(fixtures, 'nope')).toThrow(UnknownQueryError)
  })

  it('has a reranker score for every question and every M chunk', () => {
    for (const id of corpus.questions.keys()) {
      expect(getRerankScores(fixtures, id).size).toBe(fixtures.chunks.M.length)
      expect(getQuery(fixtures, id).vector).toHaveLength(384)
    }
  })

  it('every gold and decoy span fits inside at least one M chunk', () => {
    for (const q of corpus.questions.values()) {
      for (const s of [...q.gold, ...q.decoy]) {
        expect(fixtures.chunks.M.some((c) => c.docId === s.docId && c.start <= s.start && s.end <= c.end)).toBe(true)
      }
    }
  })

  it('has the strips of every M chunk and web page, inside their source and in order, with a score for every question', () => {
    const sources = [...fixtures.chunks.M.map((c) => c.id as string), ...[...corpus.web.keys()]]
    expect(new Set(fixtures.strips.keys())).toEqual(new Set(sources))
    for (const c of fixtures.chunks.M) {
      const strips = getStrips(fixtures, c.id)
      expect(strips.length).toBeGreaterThan(0)
      strips.forEach((s, i) => {
        expect(s.id).toBe(`${c.id}/${i}`)
        expect(c.start <= s.start && s.end <= c.end).toBe(true)
        expect(corpus.documents.get(s.docId)?.text.slice(s.start, s.end)).toBe(s.text)
        if (i > 0) expect(s.start).toBeGreaterThanOrEqual((strips[i - 1] as { end: number }).end)
      })
    }
    for (const page of corpus.web.values()) expect(getStrips(fixtures, page.id).map((s) => s.text).join('\n')).toBe(page.text)
    for (const q of corpus.questions.keys()) {
      for (const source of sources) for (const s of getStrips(fixtures, source)) expect(getStripScore(fixtures, q, s.id)).toBeGreaterThanOrEqual(0)
    }
  })

  it('fails loudly when a strip no longer fits its source (stale fixtures)', () => {
    const stale = structuredClone(fixturesJson) as { strips: Record<string, number[][]> }
    const first = Object.values(stale.strips)[0]?.[0]
    if (!first) throw new Error('no strips')
    first[1] = 1e9
    expect(() => parseFixtures(stale, corpus)).toThrow(/stale/)
  })

  it('registers a rewrite with a query fixture and web results for every question, and throws for anything unknown', () => {
    for (const q of corpus.questions.keys()) {
      const rewrites = [...corpus.generated.values()].filter((g) => g.from === q)
      expect(rewrites).toHaveLength(1)
      for (const g of rewrites) {
        expect(getQuery(fixtures, g.id).text).toBe(g.text)
        expect(getSearchResults(fixtures, g.id).length).toBeGreaterThan(0)
      }
    }
    expect(() => getStrips(fixtures, 'nope')).toThrow()
    expect(() => getStripScore(fixtures, 'nope', 'M:faq:0/0' as StripId)).toThrow(UnknownQueryError)
    expect(() => getStripScore(fixtures, 'battery', 'nope' as StripId)).toThrow()
    expect(() => getSearchResults(fixtures, 'nope')).toThrow()
  })
})
