import { describe, expect, it } from 'vitest'
import fixturesJson from './generated/fixtures.json'
import { UnknownQueryError, fixtures, getQuery, getRerankScores, parseFixtures } from './fixtures'
import { DataError } from './parse'
import { corpus, parseCorpus } from './source'
import { CHUNK_SIZES } from './types'

describe('source boundary', () => {
  it('loads the corpus and the five questions from the AGENTS.md table', () => {
    expect(corpus.documents.size).toBeGreaterThanOrEqual(10)
    expect([...corpus.questions.keys()]).toEqual(['battery', 'error-code', 'not-in-corpus', 'multi-hop', 'themes'])
  })

  it('rejects a span whose offsets no longer match its quote', () => {
    const docs = { documents: [{ id: 'd', title: 't', kind: 'manual', text: 'abcdef' }] }
    const bad = { questions: [{ id: 'q', text: 'x', gold: [{ docId: 'd', start: 0, end: 3, quote: 'abd' }] }] }
    expect(() => parseCorpus(docs, bad)).toThrow(DataError)
  })

  it('rejects characters outside the BMP, where JS and Python offsets would disagree', () => {
    const docs = { documents: [{ id: 'd', title: 't', kind: 'manual', text: 'ok \u{1f600}' }] }
    expect(() => parseCorpus(docs, { questions: [] })).toThrow(DataError)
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
})
