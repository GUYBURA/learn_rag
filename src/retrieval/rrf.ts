// Reciprocal Rank Fusion (Cormack et al. 2009): score(d) = Σ 1 / (k + rank(d)), rank starting at 1.
// It reads ranks, never raw scores, because BM25 and cosine live on different scales.

export const DEFAULT_RRF_K = 60

export type RrfEntry<K> = {
  id: K
  score: number
  ranks: readonly (number | null)[] // rank in each input list, null if absent
  rank: number
}

export function rrf<K>(rankings: readonly (readonly K[])[], k: number = DEFAULT_RRF_K): RrfEntry<K>[] {
  const order: K[] = []
  const ranks = new Map<K, (number | null)[]>()
  rankings.forEach((list, l) => {
    list.forEach((id, i) => {
      let r = ranks.get(id)
      if (!r) {
        r = rankings.map(() => null)
        ranks.set(id, r)
        order.push(id)
      }
      r[l] ??= i + 1
    })
  })
  const best = (r: readonly (number | null)[]) => Math.min(...r.map((x) => x ?? Infinity))
  return order
    .map((id, i) => {
      const r = ranks.get(id) as (number | null)[]
      return { id, ranks: r, score: r.reduce<number>((s, x) => (x === null ? s : s + 1 / (k + x)), 0), i }
    })
    .sort((a, b) => b.score - a.score || best(a.ranks) - best(b.ranks) || a.i - b.i)
    .map(({ id, ranks: r, score }, i) => ({ id, ranks: r, score, rank: i + 1 }))
}
