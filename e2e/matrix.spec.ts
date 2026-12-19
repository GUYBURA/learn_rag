// Every pipeline x every question x desktop and phone width: step from the first step to the last with the arrow key
// and check each step renders cleanly. The step ids come from the URL, so a change to a trace needs no edit here.

import { expect, test } from '@playwright/test'

const PIPELINES: [name: string, path: string][] = [
  ['naive', '/rag/naive?'],
  ['hybrid', '/rag/hybrid?'],
  ['corrective', '/rag/corrective?'],
  ['agentic', '/rag/agentic?'],
  ['graph local', '/rag/graph?mode=local&level=0&'],
  ['graph global', '/rag/graph?mode=global&level=0&'],
]
const QUESTIONS = ['battery', 'error-code', 'not-in-corpus', 'multi-hop', 'themes']
const WIDTHS = [1440, 360]

for (const width of WIDTHS) {
  for (const [name, path] of PIPELINES) {
    for (const q of QUESTIONS) {
      test(`${name} / ${q} at ${width}px: every step renders, and the answer has a verdict, and the Triad scores it last`, async ({ page }) => {
        const errors: string[] = []
        // Same filter as thai-wrap.spec.ts: the site has no favicon; any other console error fails.
        page.on('console', (m) => void (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text())))
        page.on('pageerror', (e) => void errors.push(e.message))
        await page.setViewportSize({ width, height: 900 })
        await page.goto(`${path}q=${q}`)

        const seen: string[] = []
        for (;;) {
          await expect.poll(() => new URL(page.url()).searchParams.get('step')).not.toBe(seen.at(-1) ?? null)
          const step = new URL(page.url()).searchParams.get('step') as string
          seen.push(step)
          await expect(page.locator('#scene-heading'), step).toHaveText(new RegExp(`^${seen.length}\\. `))
          await expect(page.getByTestId('explain'), step).toBeVisible()
          // Polled: a chunk travelling between scenes (shared layoutId) may stick out for the moment it moves.
          await expect
            .poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), { message: `horizontal overflow on ${step}` })
            .toBe(0)
          if (step === 'generate') {
            await expect(page.getByTestId('answer')).toBeVisible()
            await expect(page.getByTestId('verdict')).toHaveText(/ตอบถูก|ตอบไม่ครบ|ตอบผิด|ไม่ได้คำตอบ/)
          }
          if (await page.getByRole('button', { name: 'ขั้นถัดไป' }).isDisabled()) break
          await page.keyboard.press('ArrowRight')
        }
        expect(seen.length, 'every step id is distinct').toBe(new Set(seen).size)
        expect(seen.at(-2), 'the answer comes just before the Triad').toBe('generate')
        await expect(page.getByTestId('triad')).toBeVisible()
        await expect(page.getByTestId('leg-context-score')).toBeVisible()
        expect(errors).toEqual([])
      })
    }
  }
}
