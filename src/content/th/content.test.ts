import { describe, expect, it } from 'vitest'
import { fixtures } from '../../data/fixtures'
import { naive, NAIVE_STEP_IDS } from '../../pipelines/naive'
import { countWords } from './explain'
import { naiveContent } from './naive'
import { QUESTION_LABELS } from './questions'

describe('Thai explanations', () => {
  it('cover every Naive step', () => {
    expect(Object.keys(naiveContent).sort()).toEqual([...NAIVE_STEP_IDS].sort())
  })

  it.each(NAIVE_STEP_IDS)('%s: what and why stay within 80 words', (id) => {
    const { what, why } = naiveContent[id]
    expect(countWords(`${what} ${why}`)).toBeLessThanOrEqual(80)
  })

  it('counts Thai words, not characters or spaces', () => {
    expect(countWords('แปรงหลักติดขัด')).toBeGreaterThan(1)
    expect(countWords('top-k คือ')).toBeLessThan(5)
  })

  it('reads input and output from every real step payload', () => {
    for (const step of naive.run('themes', naive.defaultParams, fixtures).steps) {
      const io = naiveContent[step.id as keyof typeof naiveContent].io(step.payload)
      expect(io.input.length).toBeGreaterThan(0)
      expect(io.output.length).toBeGreaterThan(0)
    }
  })

  it('labels every question', () => {
    expect(Object.keys(QUESTION_LABELS).sort()).toEqual([...fixtures.questions.keys()].sort())
  })
})
