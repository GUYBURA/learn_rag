import { describe, expect, it } from 'vitest'
import { bestSupport, groundedness, share } from './triad'

describe('share', () => {
  it('counts scores at or above the threshold, the threshold itself included', () => {
    expect(share([0.9, 0.5, 0.49, 0.1], 0.5)).toEqual({ hits: 2, total: 4, score: 0.5 })
  })

  it('has no score when there is nothing to count', () => {
    expect(share([], 0.5)).toEqual({ hits: 0, total: 0, score: null })
  })
})

describe('groundedness', () => {
  const claimA = new Map([
    ['c1', 0.2],
    ['c2', 0.7],
    ['c3', 0.95],
  ])
  const claimB = new Map([
    ['c1', 0.4],
    ['c2', 0.1],
    ['c3', 0.3],
  ])

  it('supports a claim by its best item in the context, not in the whole corpus', () => {
    expect(bestSupport(claimA, ['c1', 'c2'])).toEqual({ item: 'c2', score: 0.7 })
    expect(groundedness([claimA, claimB], ['c1', 'c2'], 0.5)).toEqual({ hits: 1, total: 2, score: 0.5 })
    expect(groundedness([claimA, claimB], ['c1', 'c2'], 0.4)).toEqual({ hits: 2, total: 2, score: 1 })
  })

  it('throws for a context item with no score instead of counting it as 0', () => {
    expect(() => bestSupport(claimA, ['c9'])).toThrow(/c9/)
  })
})
