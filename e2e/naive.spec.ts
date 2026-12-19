import { expect, test, type Page } from '@playwright/test'
import answersJson from '../src/data/source/answers.json' with { type: 'json' }
import { finishAnimations, openWithFrozenClock } from './clock'

const TITLES = [
  'โหลดเอกสาร',
  'ตัดเป็น chunk',
  'แปลงเป็น embedding',
  'เก็บ vector',
  'แปลงคำถามเป็น embedding',
  'วัด cosine similarity',
  'เลือก top-k',
  'ประกอบ prompt',
  'LLM สร้างคำตอบ',
  'ตรวจคำตอบด้วย RAG Triad',
]
const STEP_IDS = ['load', 'chunk', 'embed', 'store', 'embed-query', 'score', 'top-k', 'prompt', 'generate', 'triad']

const scene = (page: Page) => page.getByTestId('scene')
const heading = (page: Page) => page.locator('#scene-heading')
const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key)
const ready = (page: Page) => expect.poll(() => param(page, 'step')).not.toBeNull()
const answerText = (id: string) => {
  const answer = answersJson.answers.find((a) => a.id === id)
  if (!answer) throw new Error(`no answer ${id}`)
  return answer.text
}
const choose = (page: Page, label: string) => page.locator('label', { hasText: label }).click()

test('the home page opens Naive, paused on the first step, with the full state in the URL', async ({ page }) => {
  await page.goto('/')
  await expect(heading(page)).toHaveText(`1. ${TITLES[0]}`)
  await expect(page).toHaveURL(/\/rag\/naive\?/)
  await expect.poll(() => [param(page, 'q'), param(page, 'step'), param(page, 'chunkSize'), param(page, 'topK')]).toEqual([
    'battery',
    'load',
    'M',
    '2',
  ])
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect(page.getByTestId('provenance')).toContainText('scripted')
})

test('plays to the end in order, pauses there, then steps back', async ({ page }) => {
  await openWithFrozenClock(page, '/rag/naive?q=error-code')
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
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e24-confusion')) // top-2 holds the E-24 FAQ, not E-42

  await page.keyboard.press('ArrowLeft')
  await expect(heading(page)).toHaveText(`8. ${TITLES[7]}`)
  await expect(page.locator('[aria-live="polite"]')).toContainText(`ขั้นที่ 8 จาก 10: ${TITLES[7]}`)
})

test('a mid-trace URL shows the same picture as stepping there', async ({ page, browser }) => {
  await openWithFrozenClock(page, '/rag/naive?q=multi-hop&chunkSize=M&topK=3')
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await expect(heading(page)).toHaveText(`7. ${TITLES[6]}`)
  await finishAnimations(page)
  const url = page.url()
  const text = await scene(page).innerText()
  const shot = await scene(page).screenshot({ animations: 'disabled' })

  const fresh = await browser.newPage()
  await fresh.goto(url)
  await expect(heading(fresh)).toHaveText(`7. ${TITLES[6]}`)
  await fresh.evaluate(() => document.fonts.ready)
  expect(await scene(fresh).innerText()).toBe(text)
  await expect.poll(async () => (await scene(fresh).screenshot({ animations: 'disabled' })).equals(shot), { timeout: 5000 }).toBe(true)
  await fresh.close()
})

test('the FlowMap jumps to a stage, and the top-k step cuts with a visible band and kept-but-dropped rows', async ({ page }) => {
  await page.goto('/rag/naive?q=error-code&topK=2')
  await page.getByRole('navigation', { name: 'ขั้นตอนของ pipeline' }).getByRole('button', { name: 'Top-k' }).click()
  await expect(heading(page)).toHaveText(`7. ${TITLES[6]}`)
  await expect.poll(() => param(page, 'step')).toBe('top-k')
  await expect(scene(page).getByTestId('cut')).toContainText('top-k = 2')
  await expect(scene(page).locator('[data-dropped]')).toHaveCount(43)
  await expect(scene(page).getByText('ตัดออก: อันดับ 3 เกิน top-k = 2')).toBeVisible()
  await expect(page.getByTestId('provenance')).toContainText('live')
})

test('changing top-k reruns the pipeline, keeps the step, and lowers the answer when evidence drops out', async ({ page }) => {
  await page.goto('/rag/naive?q=error-code&step=generate&topK=3')
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e42'))
  const slider = page.getByRole('slider', { name: 'top-k' })
  await slider.fill('2')
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-e24-confusion'))
  await expect(page.getByTestId('verdict')).toContainText('ตอบผิด')
  await slider.fill('1')
  await expect(page.getByTestId('answer')).toHaveText(answerText('error-code-fallback'))
  await expect.poll(() => [param(page, 'topK'), param(page, 'step')]).toEqual(['1', 'generate'])
})

test('chunk size and question are controls too, and both keep the step', async ({ page }) => {
  await page.goto('/rag/naive?q=battery&step=generate')
  await expect(page.getByTestId('answer')).toHaveText(answerText('battery-all-modes'))
  await choose(page, 'S160')
  await expect(page.getByTestId('answer')).toHaveText(answerText('battery-fallback'))
  await expect.poll(() => param(page, 'chunkSize')).toBe('S')

  await choose(page, 'คำตอบอยู่ในสองเอกสาร')
  await expect(page.getByTestId('question')).toContainText('FJ-700')
  await expect(page.getByTestId('answer')).toHaveText(answerText('multi-hop-half'))
  await expect.poll(() => [param(page, 'q'), param(page, 'step')]).toEqual(['multi-hop', 'generate'])
})

test('the prompt step shows every top-k chunk in full', async ({ page }) => {
  await page.goto('/rag/naive?q=battery&step=prompt&topK=4')
  const chunks = page.getByTestId('prompt').locator('[data-chunk]')
  await expect(chunks).toHaveCount(4)
  await expect(chunks.first()).toContainText('เมื่อชาร์จเต็ม เครื่องทำงานต่อเนื่องได้ประมาณ 150 นาทีในโหมดเงียบ')
})

test('invalid params in the URL fall back to defaults', async ({ page }) => {
  await page.goto('/rag/naive?q=nope&step=nope&chunkSize=XL&topK=99')
  await expect(heading(page)).toHaveText(`1. ${TITLES[0]}`)
  await expect.poll(() => [param(page, 'q'), param(page, 'step'), param(page, 'chunkSize'), param(page, 'topK')]).toEqual([
    'battery',
    'load',
    'M',
    '2',
  ])
})

test('at 360px every step fits without horizontal scrolling, and the FlowMap scrolls instead', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  for (const id of STEP_IDS) {
    await page.goto(`/rag/naive?q=themes&step=${id}`)
    await expect(heading(page)).toContainText(TITLES[STEP_IDS.indexOf(id)] as string)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, `step ${id}`).toBe(0)
  }
  const strip = page.getByTestId('flowmap')
  expect(await strip.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await expect(page.locator('[aria-current="step"]')).toBeInViewport()
})

test('reduced motion keeps the content of every step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/rag/naive?q=multi-hop')
  await ready(page)
  for (let i = 1; i < STEP_IDS.length; i++) {
    await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(`${i + 1}. ${TITLES[i]}`)
  }
  await expect(page.getByTestId('triad')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('answer')).toHaveText(answerText('multi-hop-half'))
  await expect(page.getByTestId('answer')).toBeVisible()
})
