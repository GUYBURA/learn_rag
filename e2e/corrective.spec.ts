import { expect, test, type Page } from '@playwright/test'
import answersJson from '../src/data/source/answers.json' with { type: 'json' }
import { finishAnimations, openWithFrozenClock } from './clock'

const TITLES: Record<string, string> = {
  embed: 'ดัชนี vector',
  retrieve: 'ค้นด้วย cosine',
  evaluate: 'evaluator ให้คะแนน',
  decide: 'ตัดสินด้วย threshold',
  split: 'ตัด chunk เป็น strip',
  'score-strips': 'ให้คะแนนทีละ strip',
  'filter-strips': 'กรอง strip',
  rewrite: 'เขียนคำถามใหม่เพื่อค้นเว็บ',
  'web-search': 'ค้นเว็บ',
  'score-web': 'ให้คะแนนย่อหน้าจากเว็บ',
  'filter-web': 'กรองย่อหน้าจากเว็บ',
  prompt: 'ประกอบ prompt',
  generate: 'LLM สร้างคำตอบ',
  triad: 'ตรวจคำตอบด้วย RAG Triad',
}
const ALL = Object.keys(TITLES)
const PATH = {
  correct: ALL.filter((id) => !['rewrite', 'web-search', 'score-web', 'filter-web'].includes(id)),
  incorrect: ALL.filter((id) => !['split', 'score-strips', 'filter-strips'].includes(id)),
  ambiguous: ALL,
}
const E42_STRIP = 'M:error-codes:3/0'
const E24_STRIP = 'M:faq:0/1'

const scene = (page: Page) => page.getByTestId('scene')
const heading = (page: Page) => page.locator('#scene-heading')
const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key)
const ready = (page: Page) => expect.poll(() => param(page, 'step')).not.toBeNull()
const answerText = (id: string) => {
  const answer = answersJson.answers.find((a) => a.id === id)
  if (!answer) throw new Error(`no answer ${id}`)
  return answer.text
}
const flowmap = (page: Page) => page.getByRole('navigation', { name: 'ขั้นตอนของ pipeline' })
const slider = (page: Page, name: 'lower' | 'upper') => page.getByRole('slider', { name, exact: true })
const title = (path: readonly string[], id: string) => `${path.indexOf(id) + 1}. ${TITLES[id]}`

test('opens paused on the first step, with the default thresholds in the URL and the evaluator named', async ({ page }) => {
  await page.goto('/rag/corrective')
  await expect(heading(page)).toHaveText(title(PATH.correct, 'embed'))
  await expect.poll(() => ['q', 'step', 'lower', 'upper'].map((k) => param(page, k))).toEqual(['battery', 'embed', '0.15', '0.6'])
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect(page.getByTestId('fixed-params')).toContainText('chunk size M')
  await flowmap(page).getByRole('button', { name: 'Trigger' }).click()
  await expect(scene(page)).toContainText('งานวิจัยใช้ T5-large ที่ fine-tune เป็น evaluator')
  await expect(scene(page)).toContainText('เว็บนี้ใช้ reranker')
  await expect(scene(page)).toContainText('ไม่ได้ลอกค่าจากงานวิจัย')
})

test('plays the Incorrect path to the end in order, pauses there, then steps back', async ({ page }) => {
  await openWithFrozenClock(page, '/rag/corrective?q=not-in-corpus')
  await page.getByRole('button', { name: 'เล่น' }).click()
  for (const id of PATH.incorrect.slice(1)) {
    await expect
      .poll(
        async () => {
          await page.clock.runFor(500)
          return heading(page).textContent()
        },
        { intervals: [50], timeout: 20_000 },
      )
      .toBe(title(PATH.incorrect, id))
  }
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect.poll(() => param(page, 'step')).toBe('triad')
  await expect(page.getByTestId('triad')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => param(page, 'step')).toBe('generate')
  await expect(page.getByTestId('answer')).toHaveText(answerText('not-in-corpus-web'))
  await expect(page.getByTestId('verdict')).toContainText('ตอบถูก')

  await page.keyboard.press('ArrowLeft')
  await expect(heading(page)).toHaveText(title(PATH.incorrect, 'prompt'))
  await expect(page.locator('[aria-live="polite"]')).toContainText(`ขั้นที่ 9 จาก 11: ${TITLES.prompt}`)
})

for (const id of ['decide', 'filter-strips', 'filter-web']) {
  test(`a mid-trace URL shows the same picture as stepping there: ${id}`, async ({ page, browser }) => {
    await openWithFrozenClock(page, '/rag/corrective?q=error-code')
    for (let i = 0; i < PATH.ambiguous.indexOf(id); i++) await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(title(PATH.ambiguous, id))
    await finishAnimations(page)
    const url = page.url()
    const text = await scene(page).innerText()
    const shot = await scene(page).screenshot({ animations: 'disabled' })

    const fresh = await browser.newPage()
    await fresh.goto(url)
    await expect(heading(fresh)).toHaveText(title(PATH.ambiguous, id))
    await fresh.evaluate(() => document.fonts.ready)
    expect(await scene(fresh).innerText()).toBe(text)
    await expect.poll(async () => (await scene(fresh).screenshot({ animations: 'disabled' })).equals(shot), { timeout: 5000 }).toBe(true)
    await fresh.close()
  })
}

test('dragging a threshold switches the path at once and keeps the step', async ({ page }) => {
  await page.goto('/rag/corrective?q=error-code&step=decide')
  const action = scene(page).getByTestId('action')
  const skipped = (name: string) => flowmap(page).getByRole('button', { name })
  await expect(action).toContainText('Ambiguous')
  await expect(skipped('Split strips')).toBeEnabled()
  await expect(skipped('Rewrite')).toBeEnabled()

  // lower above every score: Incorrect, the retrieved chunks are discarded
  await slider(page, 'lower').fill('50')
  await expect(action).toContainText('Incorrect')
  await expect(scene(page).locator('[data-chunk][data-dropped]')).toHaveCount(5)
  await expect(skipped('Split strips')).toBeDisabled()
  await expect.poll(() => [param(page, 'lower'), param(page, 'step')]).toEqual(['0.5', 'decide'])
  await expect(page.getByText('4 / 11')).toBeVisible()

  // back to 0.15, then upper below the best score: Correct, no web search
  await slider(page, 'lower').fill('15')
  await slider(page, 'upper').fill('40')
  await expect(action).toContainText('Correct')
  await expect(scene(page).locator('[data-action="correct"][data-holds]')).toBeVisible()
  await expect(skipped('Rewrite')).toBeDisabled()
  await expect(skipped('Split strips')).toBeEnabled()
  await expect.poll(() => [param(page, 'lower'), param(page, 'upper'), param(page, 'step')]).toEqual(['0.15', '0.4', 'decide'])

  // lower cannot pass upper: it stops a hundredth short
  await slider(page, 'lower').fill('90')
  await expect.poll(() => param(page, 'lower')).toBe('0.39')
  await expect(slider(page, 'lower')).toHaveValue('39')
})

test('refine keeps the E-42 strip and filters out the E-24 FAQ strip, with the reason', async ({ page }) => {
  await page.goto('/rag/corrective?q=error-code&step=filter-strips')
  await expect(scene(page).getByTestId('cut')).toContainText('เกณฑ์กรอง 0.20 และ top-k = 5')
  await expect(scene(page).locator(`[data-chunk="${E42_STRIP}"]`)).not.toHaveAttribute('data-dropped')
  const decoy = scene(page).locator(`[data-chunk="${E24_STRIP}"]`)
  await expect(decoy).toHaveAttribute('data-dropped')
  await expect(decoy).toContainText('ตัดออก: คะแนนต่ำกว่า เกณฑ์กรอง 0.20')
  await flowmap(page).getByRole('button', { name: 'Generate' }).click()
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e42'))
})

test('a stage on the path not taken is shown but cannot be opened, and the URL falls back from it', async ({ page }) => {
  await page.goto('/rag/corrective?q=battery&step=web-search')
  await expect(heading(page)).toHaveText(title(PATH.correct, 'embed'))
  await expect(flowmap(page).getByRole('button', { name: 'Web search' })).toBeDisabled()
  await expect(flowmap(page).getByRole('button', { name: 'Web search' })).toHaveAttribute('data-skipped', 'true')
  await flowmap(page).getByRole('button', { name: 'Filter strips' }).click()
  await expect(heading(page)).toHaveText(title(PATH.correct, 'filter-strips'))
})

test('every question opens and answers at the default thresholds', async ({ page }) => {
  const expected: Record<string, [string, string]> = {
    battery: ['Correct', 'battery-all-modes'],
    'error-code': ['Ambiguous', 'error-code-e42'],
    'not-in-corpus': ['Incorrect', 'not-in-corpus-web'],
    'multi-hop': ['Correct', 'multi-hop-half'],
    themes: ['Incorrect', 'themes-fallback'],
  }
  for (const [q, [action, id]] of Object.entries(expected)) {
    await page.goto(`/rag/corrective?q=${q}&step=decide`)
    await expect(scene(page).getByTestId('action')).toContainText(action)
    await page.goto(`/rag/corrective?q=${q}&step=generate`)
    await expect(page.getByTestId('answer')).toHaveText(answerText(id))
  }
})

test('the switcher keeps the question and the step: Naive makes up an answer, Corrective searches the web', async ({ page }) => {
  await page.goto('/rag/naive?q=not-in-corpus&step=generate')
  await expect(page.getByTestId('verdict')).toContainText('ตอบผิด')
  await page.getByRole('navigation', { name: 'เลือก pipeline' }).getByRole('link', { name: 'Corrective' }).click()
  await expect(page).toHaveURL(/\/rag\/corrective\?/)
  await expect(heading(page)).toHaveText(title(PATH.incorrect, 'generate'))
  await expect(page.getByTestId('answer')).toHaveText(answerText('not-in-corpus-web'))
  await expect(scene(page)).toContainText('เรียก LLM 2 ครั้ง') // the rewrite is a second call
})

test('invalid params in the URL fall back to defaults', async ({ page }) => {
  for (const bad of ['lower=0.7&upper=0.3', 'lower=0.155&upper=0.6', 'lower=-1&upper=0.6', 'lower=&upper=0.6', 'lower=0.6&upper=0.6']) {
    await page.goto(`/rag/corrective?q=nope&step=nope&${bad}`)
    await expect(heading(page)).toHaveText(title(PATH.correct, 'embed'))
    await expect.poll(() => ['q', 'step', 'lower', 'upper'].map((k) => param(page, k))).toEqual(['battery', 'embed', '0.15', '0.6'])
  }
})

test('at 360px every step of every branch fits without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  for (const [q, path] of [
    ['error-code', PATH.ambiguous],
    ['not-in-corpus', PATH.incorrect],
    ['battery', PATH.correct],
  ] as const) {
    for (const id of path) {
      await page.goto(`/rag/corrective?q=${q}&step=${id}`)
      await expect(heading(page)).toHaveText(title(path, id))
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${q} ${id}`).toBe(0)
      await expect(page.locator('[aria-current="step"]')).toBeInViewport()
    }
  }
})

test('reduced motion keeps the content of every step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/rag/corrective?q=error-code')
  await ready(page)
  for (const id of PATH.ambiguous.slice(1)) {
    await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(title(PATH.ambiguous, id))
  }
  await expect(page.getByTestId('triad')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e42'))
  await expect(page.getByTestId('answer')).toBeVisible()
})

test('on a wide screen the diagram stays beside the scene while the page scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/rag/corrective?q=error-code&step=decide')
  const map = page.getByTestId('flowmap')
  const scene = page.getByTestId('scene')
  const [mapBox, sceneBox] = [await map.boundingBox(), await scene.boundingBox()]
  expect((mapBox?.x ?? 0) + (mapBox?.width ?? 0)).toBeLessThanOrEqual(sceneBox?.x ?? 0)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(flowmap(page).getByRole('button', { name: 'Prompt' })).toBeInViewport()
  await flowmap(page).getByRole('button', { name: 'Prompt' }).click()
  await expect(page).toHaveURL(/step=prompt/)
  await expect(scene.getByRole('heading').first()).toBeInViewport()
})

test('on a phone, choosing a stage in the diagram brings its scene into view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/rag/corrective?q=error-code&step=decide')
  await flowmap(page).getByRole('button', { name: 'Evaluator' }).click()
  await expect(page).toHaveURL(/step=evaluate/)
  await expect.poll(async () => (await page.getByTestId('scene').boundingBox())?.y ?? Infinity).toBeLessThan(120)
})
