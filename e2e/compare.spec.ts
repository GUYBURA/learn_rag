import { expect, test, type Page } from '@playwright/test'

const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key)
const side = (page: Page, s: 'a' | 'b') => page.getByTestId(`side-${s}`)

test('opens Naive against Graph with the defaults in the URL', async ({ page }) => {
  await page.goto('/rag/compare')
  await expect.poll(() => ['q', 'a', 'b'].map((k) => param(page, k))).toEqual(['battery', 'naive', 'graph'])
  await expect(side(page, 'a').getByTestId('answer')).toBeVisible()
  await expect(side(page, 'b').getByTestId('answer')).toBeVisible()
})

test('multi-hop: Naive gets half with 1 LLM call, the agent finds the rest with 5', async ({ page }) => {
  await page.goto('/rag/compare?q=multi-hop&a=naive&b=agentic')
  await expect(side(page, 'a').getByTestId('verdict')).toContainText('ตอบไม่ครบ')
  await expect(side(page, 'b').getByTestId('verdict')).toContainText('ตอบถูก')
  await expect(side(page, 'a').getByTestId('calls')).toHaveText('LLM 1 ครั้ง')
  await expect(side(page, 'b').getByTestId('calls')).toHaveText('LLM 5 ครั้ง')
})

test('themes: Naive at its default top-k does not answer it', async ({ page }) => {
  await page.goto('/rag/compare?q=themes&a=naive&b=graph')
  await expect(side(page, 'a').getByTestId('verdict')).not.toContainText('ตอบถูก')
})

test('picking a pipeline on one side keeps the question and the other side', async ({ page }) => {
  await page.goto('/rag/compare?q=error-code&a=naive&b=graph')
  await side(page, 'b').getByRole('button', { name: 'Hybrid' }).click()
  await expect.poll(() => ['q', 'a', 'b'].map((k) => param(page, k))).toEqual(['error-code', 'naive', 'hybrid'])
  await expect(side(page, 'a').getByRole('button', { name: 'Naive' })).toHaveAttribute('aria-pressed', 'true')
  await side(page, 'a').getByTestId('answer').waitFor()
})

test('the same pipeline can sit on both sides', async ({ page }) => {
  await page.goto('/rag/compare?q=multi-hop&a=hybrid&b=hybrid')
  await expect(page.getByTestId('answer')).toHaveCount(2)
})

test('invalid params fall back to defaults', async ({ page }) => {
  await page.goto('/rag/compare?q=nope&a=x&b=')
  await expect.poll(() => ['q', 'a', 'b'].map((k) => param(page, k))).toEqual(['battery', 'naive', 'graph'])
})

test('each pipeline page links to the comparison, keeping the question', async ({ page }) => {
  await page.goto('/rag/hybrid?q=multi-hop')
  await page.getByRole('link', { name: 'เทียบ' }).click()
  await expect(page).toHaveURL(/\/rag\/compare\?/)
  expect(param(page, 'q')).toBe('multi-hop')
  expect(param(page, 'a')).toBe('hybrid')
})

test('at 360px every pair of questions fits without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  for (const q of ['battery', 'error-code', 'not-in-corpus', 'multi-hop', 'themes']) {
    for (const [a, b] of [['naive', 'graph'], ['corrective', 'agentic']]) {
      await page.goto(`/rag/compare?q=${q}&a=${a}&b=${b}`)
      await expect(side(page, 'b').getByTestId('answer')).toBeVisible()
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${q} ${a} ${b}`).toBe(0)
    }
  }
})

test('all Thai text on the page sits in word spans, so lines break only between words', async ({ page }) => {
  for (const [q, a, b] of [['multi-hop', 'naive', 'agentic'], ['themes', 'corrective', 'graph']]) {
    await page.goto(`/rag/compare?q=${q}&a=${a}&b=${b}`)
    await expect(side(page, 'b').getByTestId('answer')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const bare = await page.evaluate(() => {
      const out: string[] = []
      const walker = document.createTreeWalker(document.getElementById('root') as HTMLElement, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement
        if (/[\u0E00-\u0E7F]/.test((n as Text).data) && !el?.closest('svg, option') && !el?.classList.contains('thai-word')) out.push((n as Text).data)
      }
      return out
    })
    expect(bare, `${q} ${a} ${b}`).toEqual([])
  }
})
