// The RAG Triad, judged by a reranker instead of an LLM. Each leg is a score in [0, 1]; thresholds, counts and shares
// are computed here, live, from the judge's precomputed scores.
//   context relevance: the share of context items the judge scores at or above the threshold, for the question
//   groundedness:      the share of claims whose best score against any context item reaches the threshold
//   answer relevance:  the judge's score of the (question, answer) pair, as is
// Evidence recall is not a leg: the share of the full answer's evidence spans present in the context.

// Set from the real scores of the judge (bge-reranker-v2-m3), not copied from TruLens or Ragas.
//   context 0.15: no threshold separates gold chunks from the rest (gold tickets score under 0.01 for `themes`), so this
//     is Corrective's lower threshold, the same judge's line below which a chunk counts as irrelevant.
//   claim 0.65: the middle of the gap between the best-scoring unsupported claim (0.579) and the worst-scoring
//     supported one (0.723) across every pipeline × question at default settings.
export const TRIAD_THRESHOLDS = { context: 0.15, claim: 0.65 } as const

export type Share = { hits: number; total: number; score: number | null } // score is null when there is nothing to count

export function share(scores: readonly number[], threshold: number): Share {
  const hits = scores.filter((s) => s >= threshold).length
  return { hits, total: scores.length, score: scores.length === 0 ? null : hits / scores.length }
}

// A claim's support: its best score against any item of the context, and which item gave it.
export function bestSupport(scores: ReadonlyMap<string, number>, context: readonly string[]): { item: string; score: number } | null {
  let best: { item: string; score: number } | null = null
  for (const item of context) {
    const score = scores.get(item)
    if (score === undefined) throw new Error(`no claim score against context item ${item}; run build-fixtures`)
    if (!best || score > best.score) best = { item, score }
  }
  return best
}

// The three legs, live from the judge's scores: shares against the thresholds, and the answer's score as is.
// A claim with no context to check against counts as unsupported.
export function triadLegs(p: {
  thresholds: { context: number; claim: number }
  context: readonly { score: number }[]
  claims: readonly { best: { score: number } | null }[]
  answerScore: number
}): { context: Share; grounded: Share; answer: number } {
  return {
    context: share(
      p.context.map((c) => c.score),
      p.thresholds.context,
    ),
    grounded: share(
      p.claims.map((c) => c.best?.score ?? 0),
      p.thresholds.claim,
    ),
    answer: p.answerScore,
  }
}

// Context relevance judges each item alone, so it can be low while the context holds every span the full answer
// needs: items that carry the answer only together with others, or items that came along unused. The scene says so
// when it happens, so a low share is not read as "retrieval failed".
export function contextLowDespiteEvidence(context: Share, evidence: { found: number; total: number }): boolean {
  return context.score !== null && context.score < 0.5 && evidence.total > 0 && evidence.found === evidence.total
}
