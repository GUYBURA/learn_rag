export type Ranked<T> = { item: T; score: number; rank: number } // rank starts at 1

// Highest score first. Ties keep input order, so a ranking is a pure function of its input.
export function rankByScore<T>(items: readonly T[], score: (item: T) => number): Ranked<T>[] {
  return items
    .map((item, i) => ({ item, score: score(item), i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ item, score: s }, i) => ({ item, score: s, rank: i + 1 }))
}
