// Okapi BM25 over tokens produced offline by PyThaiNLP. Each distinct query term counts once.
//   idf(t)      = ln(1 + (N - df(t) + 0.5) / (df(t) + 0.5))
//   score(d, q) = Σ_t idf(t) · tf(t,d) · (k1 + 1) / (tf(t,d) + k1 · (1 - b + b · |d| / avgdl))

export type Bm25Params = { k1: number; b: number }
export const DEFAULT_BM25: Bm25Params = { k1: 1.2, b: 0.75 }

export type Bm25Index = {
  docCount: number
  avgLength: number
  lengths: readonly number[]
  termFreqs: readonly ReadonlyMap<string, number>[]
  docFreq: ReadonlyMap<string, number>
}

export function buildBm25Index(docs: readonly (readonly string[])[]): Bm25Index {
  const termFreqs = docs.map((tokens) => {
    const tf = new Map<string, number>()
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1)
    return tf
  })
  const docFreq = new Map<string, number>()
  for (const tf of termFreqs) for (const t of tf.keys()) docFreq.set(t, (docFreq.get(t) ?? 0) + 1)
  const lengths = docs.map((d) => d.length)
  const total = lengths.reduce((a, b) => a + b, 0)
  return { docCount: docs.length, avgLength: docs.length ? total / docs.length : 0, lengths, termFreqs, docFreq }
}

export function idf(index: Bm25Index, term: string): number {
  const df = index.docFreq.get(term) ?? 0
  return Math.log(1 + (index.docCount - df + 0.5) / (df + 0.5))
}

export function bm25Scores(index: Bm25Index, query: readonly string[], params: Bm25Params = DEFAULT_BM25): number[] {
  const terms = [...new Set(query)]
  return index.termFreqs.map((tf, d) => {
    const norm = params.k1 * (1 - params.b + (params.b * (index.lengths[d] as number)) / index.avgLength)
    let score = 0
    for (const t of terms) {
      const f = tf.get(t) ?? 0
      if (f > 0) score += (idf(index, t) * f * (params.k1 + 1)) / (f + norm)
    }
    return score
  })
}
