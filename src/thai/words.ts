// Where Thai text may wrap. Chrome breaks Thai lines with its own dictionary, which splits words that newmm keeps
// whole (see tools/src/rag_tools/thai_lines.py). tools/ lists the newmm words of every Thai run the site shows,
// and the JSX runtime in this folder renders each word as a unit a line cannot break inside.

import wordsJson from '../data/generated/thai-words.json'
import { list, record, strings } from '../data/parse'

export const THAI_RUN = /[\u0E00-\u0E7F]+/g
export const hasThai = (text: string) => /[\u0E00-\u0E7F]/.test(text)

// A piece of display text: either text whose breaks the browser decides (spaces, Latin, digits), or the newmm
// words of one run of Thai letters, which a line may break between and never inside.
export type TextPiece = string | readonly string[]

const runs = list(record(wordsJson, 'thai-words').runs, 'thai-words.runs').map((r, i) => strings(r, `thai-words.runs[${i}]`))
const WORDS: ReadonlyMap<string, readonly string[]> = new Map(runs.map((words) => [words.join(''), words]))

const reported = new Set<string>()

export function thaiPieces(text: string): TextPiece[] {
  const pieces: TextPiece[] = []
  let last = 0
  for (const match of text.matchAll(THAI_RUN)) {
    if (match.index > last) pieces.push(text.slice(last, match.index))
    const words = WORDS.get(match[0])
    if (words) {
      pieces.push(words)
    } else {
      // Loud, not fatal: e2e/thai-wrap.spec.ts fails on console errors, and words.test.ts on Thai copy missing here.
      if (!reported.has(match[0])) console.error(`no newmm words for Thai text "${match[0]}"; run \`uv run --project tools build-thai-words\``)
      reported.add(match[0])
      pieces.push(match[0])
    }
    last = match.index + match[0].length
  }
  if (last < text.length) pieces.push(text.slice(last))
  return pieces
}

// Every run that has words, joined, for tests.
export const knownRuns = (): ReadonlySet<string> => new Set(WORDS.keys())
