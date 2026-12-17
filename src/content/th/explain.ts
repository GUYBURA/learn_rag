import type { PayloadKind, PayloadOf, StepPayload } from '../../engine/types'

export type Explanation = {
  title: string // the step's name, also announced on every step change
  what: string // what is happening
  why: string // why this stage exists
  io: (payload: StepPayload) => { input: string; output: string } // the actual input and output, from the payload
}

export const explanation = (e: Explanation): Explanation => e

export function kind<K extends PayloadKind>(payload: StepPayload, expected: K): PayloadOf<K> {
  if (payload.kind !== expected) throw new Error(`expected a ${expected} payload, got ${payload.kind}`)
  return payload as PayloadOf<K>
}

export const int = (n: number) => n.toLocaleString('en-US')

// Thai has no spaces between words, so count words the way a reader would, with the ICU word segmenter.
// Used by tests only: the browser never segments Thai.
export function countWords(text: string): number {
  return [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).length
}
