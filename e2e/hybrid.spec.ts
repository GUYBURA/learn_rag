import { expect, test, type Page } from '@playwright/test'
import answersJson from '../src/data/source/answers.json' with { type: 'json' }
import { finishAnimations, openWithFrozenClock } from './clock'

const TITLES = [
  'สร้างดัชนี BM25',
  'สร้างดัชนี vector',
  'ค้นด้วย BM25',
  'ค้นด้วย dense (cosine)',
  'รวมสองลิสต์ด้วย RRF',
  'Rerank',
  'เลือก top-k',
  'ประกอบ prompt',
  'LLM สร้างคำตอบ',
  'ตรวจคำตอบด้วย RAG Triad',
]
const STEP_IDS = ['tokenize', 'embed', 'bm25', 'dense', 'fuse-rrf', 'rerank', 'top-k', 'prompt', 'generate', 'triad']
const E42_CHUNK = 'M:error-codes:3'

const scene = (page: Page) => page.getByTestId('scene')
const heading = (page: Page) => page.locator('#scene-heading')
const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key)
const ready = (page: Page) => expect.poll(() => param(page, 'step')).not.toBeNull()
const answerText = (id: string) => {
  const answer = answersJson.answers.find((a) => a.id === id)
  if (!answer) throw new Error(`no answer ${id}`)
  return answer.text
}
const choose = (page: Page, label: string) => page.getByRole('group', { name: 'ปรับค่า' }).locator('label', { hasText: label }).click()
const flowmap = (page: Page) => page.getByRole('navigation', { name: 'ขั้นตอนของ pipeline' })

test('opens paused on the first step, with every param in the URL and rerank off', async ({ page }) => {
  await page.goto('/rag/hybrid')
  await expect(heading(page)).toHaveText(`1. ${TITLES[0]}`)
  await expect
    .poll(() => ['q', 'step', 'perRetriever', 'rrfK', 'rerank'].map((k) => param(page, k)))
    .toEqual(['battery', 'tokenize', '5', '60', 'off'])
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect(page.getByTestId('provenance')).toContainText('precomputed')
  await expect(page.getByTestId('fixed-params')).toContainText('ส่งให้ LLM 2 chunks เท่ากับ top-k เริ่มต้นของ Naive')
})

test('plays to the end in order, pauses there, then steps back', async ({ page }) => {
  await openWithFrozenClock(page, '/rag/hybrid?q=error-code')
  await page.getByRole('button', { name: 'เล่น' }).click()
  for (const [i, title] of TITLES.entries()) {
    if (i === 0) continue
    await expect
      .poll(
        async () => {
          await page.clock.runFor(500)
          return heading(page).textContent()
        },
        { intervals: [50], timeout: 15_000 },
      )
      .toBe(`${i + 1}. ${title}`)
  }
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect.poll(() => param(page, 'step')).toBe('triad')
  await expect(page.getByTestId('triad')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => param(page, 'step')).toBe('generate')
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e42'))

  await page.keyboard.press('ArrowLeft')
  await expect(heading(page)).toHaveText(`8. ${TITLES[7]}`)
  await expect(page.locator('[aria-live="polite"]')).toContainText(`ขั้นที่ 8 จาก 10: ${TITLES[7]}`)
})

for (const [start, steps] of [
  ['/rag/hybrid?q=multi-hop', 4], // the RRF merge
  ['/rag/hybrid?q=error-code&rerank=on', 5], // the in-place rerank
] as const) {
  test(`a mid-trace URL shows the same picture as stepping there: ${STEP_IDS[steps]}`, async ({ page, browser }) => {
    await openWithFrozenClock(page, start)
    for (let i = 0; i < steps; i++) await page.keyboard.press('ArrowRight')
    const title = `${steps + 1}. ${TITLES[steps]}`
    await expect(heading(page)).toHaveText(title)
    await finishAnimations(page)
    const url = page.url()
    const text = await scene(page).innerText()
    const shot = await scene(page).screenshot({ animations: 'disabled' })

    const fresh = await browser.newPage()
    await fresh.goto(url)
    await expect(heading(fresh)).toHaveText(title)
    await fresh.evaluate(() => document.fonts.ready)
    expect(await scene(fresh).innerText()).toBe(text)
    await expect.poll(async () => (await scene(fresh).screenshot({ animations: 'disabled' })).equals(shot), { timeout: 5000 }).toBe(true)
    await fresh.close()
  })
}

test('E-42 is one token in the index and in the query, and BM25 ranks its chunk first', async ({ page }) => {
  await page.goto('/rag/hybrid?q=error-code&step=tokenize')
  await expect(scene(page).getByTestId('chunk-terms').locator('[data-term="E-42"][data-code]').first()).toBeVisible()
  await expect(scene(page).locator('[data-term="42"]')).toHaveCount(0)

  await flowmap(page).getByRole('button', { name: 'BM25', exact: true }).click()
  await expect(heading(page)).toHaveText(`3. ${TITLES[2]}`)
  await expect(scene(page).getByTestId('query-terms').locator('[data-term="E-42"][data-code]')).toBeVisible()
  await expect(scene(page).locator('[data-chunk]').first()).toHaveAttribute('data-chunk', E42_CHUNK)
  await expect(scene(page).getByTestId('cut')).toContainText('top-n = 5')
})

test('the RRF step fills the formula with real ranks, including a chunk only one list found', async ({ page }) => {
  await page.goto('/rag/hybrid?q=error-code&step=fuse-rrf')
  await expect(scene(page).getByTestId('scales')).toContainText('RRF ใช้อันดับ ไม่ใช้คะแนน')
  const top = scene(page).getByTestId('fused').locator('[data-chunk]').first()
  await expect(top).toHaveAttribute('data-chunk', E42_CHUNK)
  await expect(top.getByTestId('formula')).toContainText('#1 1/(60+1) = 0.01639')
  await expect(top.getByTestId('formula')).toContainText('#3 1/(60+3) = 0.01587')
  await expect(top).toContainText('0.03227')
  await expect(scene(page).getByTestId('formula').filter({ hasText: 'ไม่อยู่ใน 5 อันดับ' }).first()).toBeVisible()
})

test('RRF k and top-n rerun the pipeline and keep the step', async ({ page }) => {
  await page.goto('/rag/hybrid?q=error-code&step=fuse-rrf')
  const top = () => scene(page).getByTestId('fused').locator('[data-chunk]').first()
  await page.getByRole('slider', { name: 'RRF k' }).fill('10')
  await expect(top().getByTestId('formula')).toContainText('#1 1/(10+1) = 0.09091')
  await expect.poll(() => [param(page, 'rrfK'), param(page, 'step')]).toEqual(['10', 'fuse-rrf'])

  await page.getByRole('slider', { name: 'top-n ต่อ retriever' }).fill('3')
  await expect(scene(page).getByRole('region', { name: 'ลิสต์ BM25' }).locator('li')).toHaveCount(3)
  await expect(scene(page).getByRole('region', { name: 'ลิสต์ Dense' }).locator('li')).toHaveCount(3)
  await expect.poll(() => [param(page, 'perRetriever'), param(page, 'step')]).toEqual(['3', 'fuse-rrf'])
})

test('rerank is off by default; on, the reranker moves the E-42 chunk from #1 to #3, past the cut, and the answer turns to E-24', async ({ page }) => {
  await page.goto('/rag/hybrid?q=error-code&step=rerank')
  await expect(scene(page).getByTestId('reorder')).toContainText('rerank ปิดอยู่')
  await expect(page.getByTestId('provenance')).toContainText('live')
  await expect(scene(page).locator('[data-chunk]').first()).toHaveAttribute('data-chunk', E42_CHUNK)

  await choose(page, 'เปิด')
  await expect.poll(() => [param(page, 'rerank'), param(page, 'step')]).toEqual(['on', 'rerank'])
  await expect(page.getByTestId('provenance')).toContainText('precomputed')
  const row = scene(page).locator(`[data-chunk="${E42_CHUNK}"]`)
  await expect(row).toContainText('3. ')
  await expect(row.getByTestId('before')).toContainText('เดิม #1')

  await page.getByRole('button', { name: 'ขั้นถัดไป' }).click() // arrow keys would move the focused radio
  await expect(scene(page).getByTestId('cut')).toContainText('top-k = 2')
  await expect(scene(page).locator(`[data-chunk="${E42_CHUNK}"]`)).toHaveAttribute('data-dropped')
  await flowmap(page).getByRole('button', { name: 'Generate' }).click()
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e24-confusion'))
  await expect(page.getByTestId('verdict')).toContainText('ตอบผิด')
})

test('the switcher keeps the question and the step, so two answers can be compared', async ({ page }) => {
  await page.goto('/rag/naive?q=error-code&step=generate')
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e24-confusion'))
  await page.getByRole('navigation', { name: 'เลือก pipeline' }).getByRole('link', { name: 'Hybrid' }).click()
  await expect(page).toHaveURL(/\/rag\/hybrid\?/)
  await expect(heading(page)).toHaveText(`9. ${TITLES[8]}`)
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e42'))
  await expect.poll(() => [param(page, 'q'), param(page, 'step')]).toEqual(['error-code', 'generate'])

  await flowmap(page).getByRole('button', { name: 'RRF' }).click()
  await page.getByRole('navigation', { name: 'เลือก pipeline' }).getByRole('link', { name: 'Naive' }).click()
  await expect(page).toHaveURL(/\/rag\/naive\?/)
  await expect.poll(() => [param(page, 'q'), param(page, 'step')]).toEqual(['error-code', 'load']) // Naive has no RRF step
})

test('every question opens and answers', async ({ page }) => {
  const expected: Record<string, string> = {
    battery: 'battery-all-modes',
    'error-code': 'error-code-e42',
    'not-in-corpus': 'not-in-corpus-models',
    'multi-hop': 'multi-hop-half',
    themes: 'themes-january',
  }
  for (const [q, id] of Object.entries(expected)) {
    await page.goto(`/rag/hybrid?q=${q}&step=generate`)
    await expect(page.getByTestId('answer')).toHaveText(answerText(id))
  }
})

test('invalid params in the URL fall back to defaults', async ({ page }) => {
  await page.goto('/rag/hybrid?q=nope&step=nope&perRetriever=99&rrfK=0&rerank=maybe')
  await expect(heading(page)).toHaveText(`1. ${TITLES[0]}`)
  await expect
    .poll(() => ['q', 'step', 'perRetriever', 'rrfK', 'rerank'].map((k) => param(page, k)))
    .toEqual(['battery', 'tokenize', '5', '60', 'off'])
})

test('at 360px every step fits without horizontal scrolling, and the FlowMap scrolls instead', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  for (const rerank of ['off', 'on']) {
    for (const id of STEP_IDS) {
      await page.goto(`/rag/hybrid?q=error-code&rerank=${rerank}&perRetriever=10&step=${id}`)
      await expect(heading(page)).toContainText(TITLES[STEP_IDS.indexOf(id)] as string)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `step ${id}, rerank ${rerank}`).toBe(0)
      await expect(page.locator('[aria-current="step"]')).toBeInViewport()
    }
  }
  const strip = page.getByTestId('flowmap')
  expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
})

test('reduced motion keeps the content of every step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/rag/hybrid?q=error-code&rerank=on')
  await ready(page)
  for (let i = 1; i < STEP_IDS.length; i++) {
    await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(`${i + 1}. ${TITLES[i]}`)
  }
  await expect(page.getByTestId('triad')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e24-confusion'))
  await expect(page.getByTestId('answer')).toBeVisible()
})
