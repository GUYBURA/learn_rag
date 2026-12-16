import { describe, expect, it } from 'vitest'
import { bm25Scores, buildBm25Index, idf } from './bm25'
import { cosine } from './cosine'
import { isThresholds, stripFate, triggerAction, zoneOf } from './crag'
import { rankByScore } from './rank'
import { rrf } from './rrf'

describe('cosine', () => {
  it('matches hand-computed values', () => {
    // 32 / sqrt(14 * 77)
    expect(cosine([1, 2, 3], [4, 5, 6])).toBeCloseTo(0.974632, 6)
    expect(cosine([1, 0], [0, 1])).toBe(0)
    expect(cosine([1, 2], [-2, -4])).toBeCloseTo(-1, 12)
  })

  it('ignores vector length (scale)', () => {
    expect(cosine([3, 4], [6, 8])).toBeCloseTo(1, 12)
  })

  it('rejects mismatched dimensions and zero vectors', () => {
    expect(() => cosine([1, 2], [1, 2, 3])).toThrow()
    expect(() => cosine([0, 0], [1, 1])).toThrow()
  })
})

describe('bm25', () => {
  // N = 3, lengths 2, 3, 1, avgdl = 2, df(a) = 2, df(b) = 1, df(c) = 2
  const index = buildBm25Index([['a', 'b'], ['a', 'a', 'c'], ['c']])

  it('computes idf = ln(1 + (N - df + 0.5) / (df + 0.5))', () => {
    expect(idf(index, 'a')).toBeCloseTo(Math.log(1.6), 12) // 0.470004
    expect(idf(index, 'b')).toBeCloseTo(Math.log(8 / 3), 12) // 0.980829
    expect(idf(index, 'zzz')).toBeCloseTo(Math.log(1 + 3.5 / 0.5), 12)
  })

  it('matches hand-computed scores with k1 = 1.2, b = 0.75', () => {
    const [d0, d1, d2] = bm25Scores(index, ['a', 'b'])
    // d0: norm = 1.2; a: 0.470004 * 2.2 / 2.2, b: 0.980829 * 2.2 / 2.2
    expect(d0).toBeCloseTo(1.450833, 6)
    // d1: norm = 1.2 * (0.25 + 0.75 * 1.5) = 1.65; a: 0.470004 * 2 * 2.2 / 3.65
    expect(d1).toBeCloseTo(0.56658, 5)
    expect(d2).toBe(0)
  })

  it('counts a repeated query term once', () => {
    expect(bm25Scores(index, ['a', 'a', 'b'])).toEqual(bm25Scores(index, ['a', 'b']))
  })

  it('honours custom k1 and b', () => {
    // b = 0 removes length normalisation: d1 a-term = idf * 2 * 2.2 / (2 + 1.2)
    const [, d1] = bm25Scores(index, ['a'], { k1: 1.2, b: 0 })
    expect(d1).toBeCloseTo((Math.log(1.6) * 4.4) / 3.2, 12)
  })
})

describe('rrf', () => {
  it('sums 1 / (k + rank) over the lists that contain each item', () => {
    const fused = rrf([['x', 'y', 'z'], ['y', 'w']], 60)
    expect(fused.map((e) => e.id)).toEqual(['y', 'x', 'w', 'z'])
    const byId = Object.fromEntries(fused.map((e) => [e.id, e]))
    expect(byId.y?.score).toBeCloseTo(1 / 62 + 1 / 61, 12) // 0.032522
    expect(byId.x?.score).toBeCloseTo(1 / 61, 12)
    expect(byId.w?.score).toBeCloseTo(1 / 62, 12)
    expect(byId.z?.score).toBeCloseTo(1 / 63, 12)
    expect(byId.y?.ranks).toEqual([2, 1])
    expect(byId.w?.ranks).toEqual([null, 2])
    expect(fused.map((e) => e.rank)).toEqual([1, 2, 3, 4])
  })

  it('uses k: smaller k rewards top ranks more', () => {
    const [top] = rrf([['x', 'y'], ['y', 'x']], 0)
    expect(top?.score).toBeCloseTo(1 / 1 + 1 / 2, 12)
  })

  it('breaks ties by best rank, then by first appearance', () => {
    expect(rrf([['p', 'q'], ['q', 'p']]).map((e) => e.id)).toEqual(['p', 'q'])
  })
})

describe('rankByScore', () => {
  it('sorts high to low, ranks from 1, and keeps input order on ties', () => {
    const ranked = rankByScore(['a', 'b', 'c', 'd'], (x) => ({ a: 0.2, b: 0.9, c: 0.2, d: 0.5 })[x] as number)
    expect(ranked.map((r) => [r.item, r.rank])).toEqual([
      ['b', 1],
      ['d', 2],
      ['a', 3],
      ['c', 4],
    ])
  })
})

describe('crag action trigger', () => {
  const t = { lower: 0.2, upper: 0.6 }

  it('is Correct when at least one score is above upper', () => {
    expect(triggerAction([0.61, 0.01, 0.0], t)).toBe('correct')
    expect(triggerAction([0.05, 0.9], t)).toBe('correct') // order does not matter
  })

  it('is Incorrect when every score is below lower', () => {
    expect(triggerAction([0.19, 0.0, 0.1], t)).toBe('incorrect')
  })

  it('is Ambiguous otherwise', () => {
    expect(triggerAction([0.3, 0.1], t)).toBe('ambiguous')
    expect(triggerAction([0.5], t)).toBe('ambiguous')
  })

  it('counts a score exactly equal to a threshold as between the two: the rules are strict', () => {
    expect(zoneOf(0.6, t)).toBe('between')
    expect(zoneOf(0.2, t)).toBe('between')
    expect(triggerAction([0.6, 0.1], t)).toBe('ambiguous') // not above upper, so not Correct
    expect(triggerAction([0.2, 0.1], t)).toBe('ambiguous') // not below lower, so not Incorrect
    expect(triggerAction([0.6000001], t)).toBe('correct')
    expect(triggerAction([0.1999999], t)).toBe('incorrect')
  })

  it('rejects thresholds that are not lower < upper, and an empty retrieval', () => {
    expect(isThresholds({ lower: 0.5, upper: 0.5 })).toBe(false)
    expect(isThresholds({ lower: Number.NaN, upper: 0.5 })).toBe(false)
    expect(() => triggerAction([0.5], { lower: 0.6, upper: 0.2 })).toThrow()
    expect(() => triggerAction([0.5], { lower: 0.4, upper: 0.4 })).toThrow()
    expect(() => triggerAction([], t)).toThrow()
  })

  it('keeps at most top-k strips and none below the filter, equal to the filter is kept', () => {
    const filter = { min: 0.2, topK: 2 }
    expect(stripFate(0.9, 1, filter)).toBe('kept')
    expect(stripFate(0.2, 2, filter)).toBe('kept')
    expect(stripFate(0.19, 1, filter)).toBe('below-min')
    expect(stripFate(0.9, 3, filter)).toBe('past-top-k')
    expect(stripFate(0.1, 3, filter)).toBe('below-min') // a low score is the reason given, whatever the rank
  })
})
