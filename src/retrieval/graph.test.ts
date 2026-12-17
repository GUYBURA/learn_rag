import { describe, expect, it } from 'vitest'
import { expandRelations, fitCount, rankCommunities, rankSources } from './graph'

// a - b - x, a - y, b - y, c - z, y - z. Seeds a and b: y links to both seeds, x to one, z to none.
const rel = (source: string, target: string, chunkId: string) => ({ source, target, chunkId })
const relations = [rel('a', 'x', 'c1'), rel('a', 'b', 'c2'), rel('c', 'z', 'c3'), rel('a', 'y', 'c2'), rel('y', 'b', 'c4'), rel('y', 'z', 'c4'), rel('b', 'x', 'c1')]
const ends = (rs: { item: { source: string; target: string }; seedLinks: number | null }[]) =>
  rs.map((r) => `${r.item.source}-${r.item.target}:${r.seedLinks}`)

describe('expandRelations', () => {
  it('puts relations between seeds first, then relations out to the entities linking more seeds', () => {
    // inside: a-b. outside: a-x (x links 2 seeds: a, b), a-y (y: a, b), y-b, b-x; x and y tie at 2, so input order.
    expect(ends(expandRelations(['a', 'b'], relations))).toEqual(['a-b:null', 'a-x:2', 'a-y:2', 'y-b:2', 'b-x:2'])
  })

  it('ranks an outside entity linking two seeds above one linking a single seed', () => {
    // seeds a, z. outside: a-x (x: 1), a-b (b: 1), a-y (y: a, z = 2), c-z (c: 1), y-z (y: 2)
    expect(ends(expandRelations(['a', 'z'], relations))).toEqual(['a-y:2', 'y-z:2', 'a-x:1', 'a-b:1', 'c-z:1'])
  })

  it('leaves out relations that touch no seed', () => {
    expect(ends(expandRelations(['c'], relations))).toEqual(['c-z:1'])
  })
})

describe('rankCommunities', () => {
  const communities = [
    { id: 'k0', members: ['c', 'z'] },
    { id: 'k1', members: ['a', 'x'] },
    { id: 'k2', members: ['b', 'y', 'a'] },
  ]
  it('scores a community by the seeds it holds, drops those with none, ties in input order', () => {
    expect(rankCommunities(communities, ['a', 'b']).map((r) => [r.item.id, r.score, r.rank])).toEqual([
      ['k2', 2, 1],
      ['k1', 1, 2],
    ])
    expect(rankCommunities(communities, ['x', 'z']).map((r) => r.item.id)).toEqual(['k0', 'k1'])
  })
})

describe('rankSources', () => {
  it("orders chunks by the first seed found in them, then by how many of that seed's relations they hold", () => {
    // seed a: c1 (a-x), c2 (a-b, a-y: 2) -> c2 before c1. seed b: c2 seen, c4 (y-b), c1 seen.
    expect(rankSources(['a', 'b'], relations)).toEqual(['c2', 'c1', 'c4'])
    // seed y first: c2 (a-y), c4 (y-b, y-z: 2) -> c4, c2. then a: c1 is new.
    expect(rankSources(['y', 'a'], relations)).toEqual(['c4', 'c2', 'c1'])
  })
})

describe('fitCount', () => {
  const len = (s: string) => s.length
  it('counts the items that fit in order, stopping at the first that overflows', () => {
    expect(fitCount(['aaa', 'bb', 'c'], len, 5)).toBe(2) // 3 + 2 = 5 fits exactly
    expect(fitCount(['aaa', 'bbbb', 'c'], len, 5)).toBe(1) // 'c' would fit after, but filling has stopped
    expect(fitCount(['aaaaaa'], len, 5)).toBe(0)
    expect(fitCount([], len, 5)).toBe(0)
  })
})
