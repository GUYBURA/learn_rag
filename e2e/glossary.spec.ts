import { expect, test, type Locator, type Page } from '@playwright/test'

const explainPanel = (page: Page) => page.getByTestId('explain')
const term = (scope: Locator, id: string) => scope.locator(`button[data-term-id="${id}"]`).first()
const openExplanation = (page: Page) => page.locator('[data-testid="term-explanation"]:popover-open')
const heading = (page: Page) => page.locator('#scene-heading')

test('a term in the explanation opens by click, closes with Esc, and keeps focus on the term', async ({ page }) => {
  await page.goto('/rag/hybrid?q=error-code&step=fuse-rrf')
  const rrf = term(explainPanel(page), 'rrf')
  await expect(rrf).toHaveText('RRF')
  await expect(openExplanation(page)).toHaveCount(0)

  await rrf.click()
  await expect(openExplanation(page)).toHaveCount(1)
  await expect(openExplanation(page)).toContainText('Reciprocal Rank Fusion')
  await expect(openExplanation(page)).toContainText('1/(k + อันดับ)')
  await expect(openExplanation(page)).toBeInViewport({ ratio: 1 })

  await page.keyboard.press('Escape')
  await expect(openExplanation(page)).toHaveCount(0)
  await expect(rrf).toBeFocused()
})

test('by keyboard: Enter opens a term, while Space and the arrows still drive the player', async ({ page }) => {
  await page.goto('/rag/naive?q=battery&step=top-k')
  const topK = term(explainPanel(page), 'topK')
  await topK.focus()
  await page.keyboard.press('Enter')
  await expect(openExplanation(page)).toContainText('จำนวน chunk อันดับต้นที่เก็บไว้ส่งให้ LLM')

  // The arrows step the player; the explanation belonged to the old step, so it closes with it.
  await page.keyboard.press('ArrowRight')
  await expect(heading(page)).toHaveText('8. ประกอบ prompt')
  await expect(openExplanation(page)).toHaveCount(0)

  await term(explainPanel(page), 'context').focus()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'หยุดชั่วคราว' })).toBeVisible()
  await expect(openExplanation(page)).toHaveCount(0)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
})

test('control labels open their term, and the slider keeps its name', async ({ page }) => {
  await page.goto('/rag/hybrid?q=battery')
  const controls = page.getByRole('group', { name: 'ปรับค่า' })
  await term(controls, 'topN').click()
  await expect(openExplanation(page)).toContainText('จำนวนอันดับที่ BM25 และ dense แต่ละทางส่งเข้าไปรวมกันใน RRF')
  await expect(controls.getByRole('slider', { name: 'top-n ต่อ retriever' })).toBeVisible()
  // Opening another term closes the first.
  await term(controls, 'rerank').click()
  await expect(openExplanation(page)).toHaveCount(1)
  await expect(openExplanation(page)).toContainText('cross-encoder')
})

test.describe('on a 360px touch screen', () => {
  test.use({ viewport: { width: 360, height: 760 }, hasTouch: true })

  test('a tap opens the explanation inside the screen, and a tap elsewhere closes it', async ({ page }) => {
    await page.goto('/rag/naive?q=battery&step=embed')
    const pca = term(page.getByTestId('scene'), 'pca')
    await pca.scrollIntoViewIfNeeded()
    await pca.tap()
    await expect(openExplanation(page)).toBeVisible()
    const box = await openExplanation(page).boundingBox()
    expect(box).not.toBeNull()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360)
    await expect(openExplanation(page)).toContainText('Principal Component Analysis')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBe(0)

    await page.getByTestId('question').tap()
    await expect(openExplanation(page)).toHaveCount(0)
  })
})
