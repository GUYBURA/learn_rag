// Thai lines wrap only between newmm words (src/thai/), on every step of every pipeline (Corrective: one question per path).
// The sweep also measures the same page with the word spans removed, which is how it rendered before src/thai/:
// THAI_SWEEP_REPORT=1 prints both counts. Every width in WIDTHS is checked on every state; the default run uses two.

import { expect, test, type Page } from '@playwright/test'
import wordsJson from '../src/data/generated/thai-words.json' with { type: 'json' }

const WIDTHS = process.env.THAI_SWEEP_REPORT === '1' ? [360, 390, 412, 600, 768, 1024, 1280, 1440] : [360, 1280]
const RUNS: [string, string[]][] = wordsJson.runs.map((words) => [words.join(''), words])

type Measure = { words: number; split: number; examples: string[]; unknown: string[] }

// Counts the Thai words (per thai-words.json) whose characters land on more than one line, inside `within`.
// Runs in the browser; `runs` maps a run of Thai letters to its words.
function measureSplits({ runs, within }: { runs: [string, string[]][]; within: string }): Measure {
  const words = new Map(runs)
  const root = document.querySelector(within) as HTMLElement
  // Text is measured per line container: consecutive text nodes under the same element that is not display:inline.
  const blockOf = (el: Element | null): Element | null => {
    for (let e = el; e && e !== root; e = e.parentElement) if (getComputedStyle(e).display !== 'inline') return e
    return root
  }
  const groups: { block: Element | null; nodes: Text[] }[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement?.closest('svg')) continue
    const block = blockOf(n.parentElement)
    const last = groups.at(-1)
    if (last?.block === block) last.nodes.push(n as Text)
    else groups.push({ block, nodes: [n as Text] })
  }
  const result: Measure = { words: 0, split: 0, examples: [], unknown: [] }
  for (const { nodes } of groups) {
    const text = nodes.map((n) => n.data).join('')
    const at = (offset: number): [Text, number] => {
      let o = offset
      for (const n of nodes) {
        if (o <= n.data.length) return [n, o]
        o -= n.data.length
      }
      throw new Error('offset past the end')
    }
    for (const match of text.matchAll(/[\u0E00-\u0E7F]+/g)) {
      const list = words.get(match[0])
      if (!list) {
        result.unknown.push(match[0])
        continue
      }
      let start = match.index
      for (const word of list) {
        const end = start + word.length
        if (word.length > 1) {
          const range = document.createRange()
          range.setStart(...at(start))
          range.setEnd(...at(end))
          const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)))
          if (tops.size > 0) result.words++
          if (tops.size > 1) {
            result.split++
            if (result.examples.length < 5) result.examples.push(`${text.slice(Math.max(0, start - 6), start)}[${word}]${text.slice(end, end + 6)}`)
          }
        }
        start = end
      }
    }
  }
  return result
}

// Puts the page back the way it rendered before src/thai/: plain text, Chrome's own Thai breaks.
function unwrapWords(): void {
  for (const wbr of document.querySelectorAll('#root wbr')) wbr.remove()
  for (const span of document.querySelectorAll('#root .thai-word')) span.replaceWith(span.textContent ?? '')
  document.getElementById('root')?.normalize()
}

// Thai text outside a word span, which would wrap with Chrome's breaks: text rendered around the JSX runtime.
function unwrappedThai(): string[] {
  const out: string[] = []
  const walker = document.createTreeWalker(document.getElementById('root') as HTMLElement, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement
    if (/[\u0E00-\u0E7F]/.test((n as Text).data) && !el?.closest('svg, option') && !el?.classList.contains('thai-word')) {
      out.push((n as Text).data)
    }
  }
  return out
}

async function stepIds(page: Page, path: string): Promise<string[]> {
  await page.goto(path)
  const ids: string[] = []
  for (;;) {
    await expect.poll(() => new URL(page.url()).searchParams.get('step')).not.toBe(ids.at(-1) ?? null)
    ids.push(new URL(page.url()).searchParams.get('step') as string)
    if (await page.getByRole('button', { name: 'ขั้นถัดไป' }).isDisabled()) return ids
    await page.keyboard.press('ArrowRight')
  }
}

test('the reported case: the RRF explanation never wraps inside บวก at desktop width', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/rag/hybrid?q=error-code&step=fuse-rrf')
  await page.getByTestId('explain').locator('button[data-term-id="rrf"]').first().click()
  const popover = page.locator('[data-testid="term-explanation"]:popover-open')
  await expect(popover).toContainText('แล้วนำมาบวกกัน')
  // Before src/thai/ this popover wrapped as "… แล้วนำมาบ" / "วกกัน เช่น …".
  const lines = await popover.evaluate((el) => {
    const out: string[] = []
    let line = ''
    let top: number | null = null
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n as Text
      for (let i = 0; i < t.data.length; i++) {
        const range = document.createRange()
        range.setStart(t, i)
        range.setEnd(t, i + 1)
        const rect = [...range.getClientRects()].find((r) => r.width > 0)
        if (rect && top !== null && rect.top > top + 4) {
          out.push(line)
          line = ''
        }
        if (rect) top = rect.top
        line += t.data.charAt(i)
      }
    }
    return [...out, line]
  })
  expect(lines.length).toBeGreaterThan(1)
  expect(lines.join('')).toContain('แล้วนำมาบวกกัน')
  for (const line of lines) expect(line).not.toMatch(/มาบ$|^วก/)
  expect(await page.evaluate(measureSplits, { runs: RUNS, within: '#root' })).toMatchObject({ split: 0 })
  // Copying gives back the original text, with no break characters in it.
  const copied = await popover.locator('span.block').nth(1).evaluate((el) => {
    getSelection()?.selectAllChildren(el)
    return getSelection()?.toString()
  })
  expect(copied).toContain('แล้วนำมาบวกกัน เช่น อันดับ 1')
  expect(copied).not.toMatch(/[\u200B\u00AD]/)
  // The accessibility tree holds the sentence as written: the word spans add no text.
  expect(await popover.ariaSnapshot()).toContain('แล้วนำมาบวกกัน เช่น อันดับ 1')
})

// Corrective runs the three questions whose default thresholds take its three paths: every one of its scenes.
// Graph runs both search modes, whose query steps differ.
const SWEEP: [pipeline: string, questions: string[], params?: string][] = [
  ['naive', ['battery', 'error-code', 'not-in-corpus', 'multi-hop', 'themes']],
  ['hybrid', ['battery', 'error-code', 'not-in-corpus', 'multi-hop', 'themes']],
  ['corrective', ['battery', 'error-code', 'not-in-corpus']],
  ['agentic', ['multi-hop', 'not-in-corpus']],
  ['graph', ['multi-hop', 'themes'], 'mode=local&'],
  ['graph', ['multi-hop', 'themes'], 'mode=global&'],
]
for (const [pipeline, questions, params = ''] of SWEEP) {
  for (const q of questions) {
    test(`${pipeline} ${params}/ ${q}: every step wraps Thai only between words, at ${WIDTHS.join(', ')}px`, async ({ page }) => {
      test.setTimeout(WIDTHS.length > 2 ? 900_000 : 240_000)
      const errors: string[] = []
      // The site has no favicon; any other console error fails, including Thai text that has no words.
      page.on('console', (m) => void (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text())))
      page.on('pageerror', (e) => void errors.push(e.message))
      const after: Measure = { words: 0, split: 0, examples: [], unknown: [] }
      const before: Measure = { words: 0, split: 0, examples: [], unknown: [] }
      // Term explanations are closed until opened: open each term once per width.
      const termsAfter = new Set<string>()
      const termsBefore = new Set<string>()
      const measureTerms = async (total: Measure, seen: Set<string>, width: number) => {
        const visible = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('button[data-term-id]')].filter((b) => b.checkVisibility()).map((b) => b.dataset.termId),
        )
        for (const term of new Set(visible)) {
          if (seen.has(`${term}@${width}`)) continue
          seen.add(`${term}@${width}`)
          await page.locator(`button[data-term-id="${term}"]:visible`).first().click()
          add(total, await page.evaluate(measureSplits, { runs: RUNS, within: ':popover-open' }), `term ${term}@${width}`)
          await page.keyboard.press('Escape')
        }
      }
      const add = (total: Measure, m: Measure, label: string) => {
        total.words += m.words
        total.split += m.split
        total.unknown.push(...m.unknown)
        total.examples.push(...m.examples.map((e) => `${label} ${e}`))
      }

      for (const step of await stepIds(page, `/rag/${pipeline}?${params}q=${q}`)) {
        await page.goto(`/rag/${pipeline}?${params}q=${q}&step=${step}`)
        await expect(page.getByTestId('explain')).toBeVisible()
        await page.evaluate(() => document.fonts.ready)
        expect(await page.evaluate(unwrappedThai), `Thai text outside a word span on ${step}`).toEqual([])
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 })
          add(after, await page.evaluate(measureSplits, { runs: RUNS, within: '#root' }), `${step}@${width}`)
          await measureTerms(after, termsAfter, width)
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
          expect(overflow, `horizontal overflow on ${step} at ${width}px`).toBe(0)
        }
        await page.evaluate(unwrapWords)
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 })
          add(before, await page.evaluate(measureSplits, { runs: RUNS, within: '#root' }), `${step}@${width}`)
          await measureTerms(before, termsBefore, width)
        }
      }

      if (process.env.THAI_SWEEP_REPORT === '1') {
        const brief = (m: Measure) => ({ words: m.words, split: m.split, termSplits: m.examples.filter((e) => e.startsWith('term ')).length, examples: m.examples.slice(0, 3), unknown: [...new Set(m.unknown)] })
        console.log(JSON.stringify({ pipeline, q, widths: WIDTHS, before: brief(before), after: brief(after) }))
      }
      expect(errors).toEqual([])
      expect([...new Set(after.unknown)]).toEqual([])
      expect(after.examples).toEqual([])
      expect(after.words).toBeGreaterThan(0)
    })
  }
}
