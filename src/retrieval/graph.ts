// Graph RAG local search (Edge et al. 2024), after microsoft/graphrag's LocalSearchMixedContext: from the entities
// nearest the query (ranked by cosine like chunks, with rankByScore), gather the relations around them, the reports
// of their communities and the chunks they were extracted from, then fill each part of the context up to its share.
// Plain shapes only: entities are ids, so this stays free of the data layer.

import { rankByScore, type Ranked } from './rank'

export type Link = { source: string; target: string }

const touches = (r: Link, id: string) => r.source === id || r.target === id

// The relations around the seed entities, in GraphRAG's order: relations between two seeds first, then relations
// from a seed to an entity outside, those whose outside entity links to more seeds first. Ties keep input order.
// seedLinks: how many seeds the outside entity links to; null for a relation between two seeds.
export function expandRelations<R extends Link>(seeds: readonly string[], relations: readonly R[]): { item: R; seedLinks: number | null }[] {
  const seed = new Set(seeds)
  const inside = relations.filter((r) => seed.has(r.source) && seed.has(r.target))
  const outside = relations.filter((r) => seed.has(r.source) !== seed.has(r.target))
  const other = (r: Link) => (seed.has(r.source) ? r.target : r.source)
  const links = new Map<string, Set<string>>()
  for (const r of outside) links.set(other(r), (links.get(other(r)) ?? new Set()).add(seed.has(r.source) ? r.source : r.target))
  const seedsOf = (r: Link) => links.get(other(r))?.size ?? 0
  return [...inside.map((item) => ({ item, seedLinks: null })), ...rankByScore(outside, seedsOf).map((x) => ({ item: x.item, seedLinks: x.score }))]
}

// Communities that hold a seed, the ones holding more seeds first; score is that count. Ties keep input order.
export function rankCommunities<C extends { members: readonly string[] }>(communities: readonly C[], seeds: readonly string[]): Ranked<C>[] {
  const seed = new Set(seeds)
  return rankByScore(communities, (c) => c.members.filter((m) => seed.has(m)).length).filter((r) => r.score > 0)
}

// The chunks the seeds were extracted from, in GraphRAG's order: by the first seed (in match order) found in the
// chunk, then by how many of that seed's relations the chunk holds. Ties keep the order chunks were first met.
export function rankSources(seeds: readonly string[], relations: readonly (Link & { chunkId: string })[]): string[] {
  const rows: { chunkId: string; seed: number; count: number }[] = []
  const seen = new Set<string>()
  seeds.forEach((id, seed) => {
    const mine = relations.filter((r) => touches(r, id))
    for (const { chunkId } of mine) {
      if (seen.has(chunkId)) continue
      seen.add(chunkId)
      rows.push({ chunkId, seed, count: mine.filter((r) => r.chunkId === chunkId).length })
    }
  })
  return rows
    .map((row, i) => ({ ...row, i }))
    .sort((a, b) => a.seed - b.seed || b.count - a.count || a.i - b.i)
    .map((row) => row.chunkId)
}

// How many items, taken in order, fit in `budget`. Like GraphRAG, filling stops at the first item that would
// overflow, even if a later, shorter one would fit.
export function fitCount<T>(items: readonly T[], size: (item: T) => number, budget: number): number {
  let used = 0
  for (let i = 0; i < items.length; i++) {
    used += size(items[i] as T)
    if (used > budget) return i
  }
  return items.length
}
