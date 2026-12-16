// Corrective RAG (Yan et al. 2024, https://arxiv.org/abs/2401.15884): the action trigger of section 4.3 and the
// strip filter of the knowledge refinement in section 4.4.

export type Thresholds = { lower: number; upper: number }

// Correct: refine what was retrieved. Incorrect: discard it and search the web. Ambiguous: do both and combine.
export type Action = 'correct' | 'incorrect' | 'ambiguous'

// Where one score sits against the thresholds. Exactly equal to a threshold counts as between: the paper's rules are
// strict ("higher than the upper threshold", "below the lower threshold").
export type Zone = 'above' | 'between' | 'below'

export function isThresholds(t: Thresholds): boolean {
  return Number.isFinite(t.lower) && Number.isFinite(t.upper) && t.lower < t.upper
}

export function zoneOf(score: number, t: Thresholds): Zone {
  return score > t.upper ? 'above' : score < t.lower ? 'below' : 'between'
}

// Correct if at least one score is above the upper threshold; Incorrect if every score is below the lower one;
// Ambiguous otherwise. With lower < upper the first two cannot both hold.
export function triggerAction(scores: readonly number[], t: Thresholds): Action {
  if (!isThresholds(t)) throw new Error(`thresholds need lower < upper, got lower ${t.lower} and upper ${t.upper}`)
  if (scores.length === 0) throw new Error('the action trigger needs at least one retrieved score')
  if (scores.some((s) => zoneOf(s, t) === 'above')) return 'correct'
  if (scores.every((s) => zoneOf(s, t) === 'below')) return 'incorrect'
  return 'ambiguous'
}

// Why a scored strip is kept or dropped: CRAG keeps at most `topK` strips, and none below `min`.
export type StripFate = 'kept' | 'below-min' | 'past-top-k'

export function stripFate(score: number, rank: number, filter: { min: number; topK: number }): StripFate {
  if (score < filter.min) return 'below-min'
  if (rank > filter.topK) return 'past-top-k'
  return 'kept'
}
