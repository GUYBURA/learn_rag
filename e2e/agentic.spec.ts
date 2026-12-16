import { expect, test, type Page } from '@playwright/test'
import answersJson from '../src/data/source/answers.json' with { type: 'json' }

const TITLES: Record<string, string> = {
  think: 'คิดและเลือก tool',
  act: 'เรียก tool',
  observe: 'เพิ่มผลเข้า context',
  judge: 'ตัดสินว่าพอหรือยัง',
}
// The step ids and headings of a run that plays `rounds` rounds.
function path(rounds: number): { ids: string[]; titles: string[] } {
  const loop = Array.from({ length: rounds }, (_, i) => Object.keys(TITLES).map((node) => [`i${i + 1}-${node}`, `รอบ ${i + 1}: ${TITLES[node]}`]))
  const pairs = [['embed', 'ดัชนี vector'], ...loop.flat(), ['prompt', 'ประกอบ prompt'], ['generate', 'LLM สร้างคำตอบ']]
  return { ids: pairs.map(([id]) => id as string), titles: pairs.map(([, t], i) => `${i + 1}. ${t}`) }
}
const TWO = path(2)
const title = (id: string, p = TWO) => {
  const t = p.titles[p.ids.indexOf(id)]
  if (!t) throw new Error(`no step ${id}`)
  return t
}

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
const round = (page: Page, n: number) => flowmap(page).getByRole('button', { name: new RegExp(`^รอบ ${n}`) })
const iterations = (page: Page) => page.getByRole('slider', { name: 'max iterations' })

async function openWithFrozenClock(page: Page, url: string): Promise<void> {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto(url)
  await ready(page)
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
}

test('opens paused on the first step, with the default max iterations in the URL and the loop drawn', async ({ page }) => {
  await page.goto('/rag/agentic')
  await expect(heading(page)).toHaveText('1. ดัชนี vector')
  await expect.poll(() => ['q', 'step', 'maxIter'].map((k) => param(page, k))).toEqual(['battery', 'embed', '3'])
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect(page.getByTestId('fixed-params')).toContainText('chunk size M')
  await expect(flowmap(page).getByTestId('loop')).toContainText('ยังไม่พอ')
  // battery is enough after one round: rounds 2 and 3 are allowed but unused
  await expect(page.getByTestId('rounds-used')).toHaveText('ใช้ไป 1 จากสูงสุด 3 รอบ')
  await expect(round(page, 1)).toBeEnabled()
  await expect(round(page, 3)).toBeDisabled()
})

test('multi-hop plays both rounds to the end in order, pauses there, then steps back', async ({ page }) => {
  await openWithFrozenClock(page, '/rag/agentic?q=multi-hop')
  await page.getByRole('button', { name: 'เล่น' }).click()
  for (const id of TWO.ids.slice(1)) {
    await expect
      .poll(
        async () => {
          await page.clock.runFor(500)
          return heading(page).textContent()
        },
        { intervals: [50], timeout: 20_000 },
      )
      .toBe(title(id))
  }
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect.poll(() => param(page, 'step')).toBe('generate')
  await expect(page.getByTestId('answer')).toHaveText(answerText('multi-hop-both-documents'))
  await expect(page.getByTestId('verdict')).toContainText('ตอบถูก')
  await expect(page.getByTestId('llm-calls')).toContainText('5 ครั้ง')
  await expect(page.getByTestId('llm-calls')).toContainText('Naive')

  await page.keyboard.press('ArrowLeft')
  await expect(heading(page)).toHaveText(title('prompt'))
  await expect(page.locator('[aria-live="polite"]')).toContainText('ขั้นที่ 10 จาก 11: ประกอบ prompt')
})

for (const id of ['i1-judge', 'i2-act', 'i2-observe']) {
  test(`a mid-trace URL shows the same picture as stepping there: ${id}`, async ({ page, browser }, testInfo) => {
    await page.goto('/rag/agentic?q=multi-hop')
    await ready(page)
    for (let i = 0; i < TWO.ids.indexOf(id); i++) await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(title(id))
    // Let the forward animation finish: wait, then until two screenshots half a second apart agree.
    await page.waitForTimeout(3000)
    let shot = await scene(page).screenshot({ animations: 'disabled' })
    for (let settled = false; !settled; ) {
      await page.waitForTimeout(500)
      const next = await scene(page).screenshot({ animations: 'disabled' })
      settled = next.equals(shot)
      shot = next
    }
    const url = page.url()
    const text = await scene(page).innerText()

    const fresh = await browser.newPage()
    await fresh.goto(url)
    await expect(heading(fresh)).toHaveText(title(id))
    await fresh.evaluate(() => document.fonts.ready)
    expect(await scene(fresh).innerText()).toBe(text)
    let last = shot
    await expect
      .poll(
        async () => {
          last = await scene(fresh).screenshot({ animations: 'disabled' })
          return last.equals(shot)
        },
        { timeout: 5000 },
      )
      .toBe(true)
      .catch(async (e: unknown) => {
        await testInfo.attach('stepped', { body: shot, contentType: 'image/png' })
        await testInfo.attach('opened', { body: last, contentType: 'image/png' })
        throw e
      })
    await fresh.close()
  })
}

test('the diagram opens a stage in the round being shown, and the round chips switch rounds on the same stage', async ({ page }) => {
  await page.goto('/rag/agentic?q=multi-hop&step=i2-think')
  await expect(round(page, 2)).toHaveAttribute('aria-current', 'true')
  await expect(page.getByTestId('rounds-used')).toHaveText('ใช้ไป 2 จากสูงสุด 3 รอบ')
  await flowmap(page).getByRole('button', { name: 'Observe' }).click()
  await expect.poll(() => param(page, 'step')).toBe('i2-observe')
  await expect(scene(page).getByTestId('context').locator('[data-fresh]')).toHaveCount(1)
  await expect(scene(page).getByTestId('repeated')).toContainText('M:products:2')

  await round(page, 1).click()
  await expect.poll(() => param(page, 'step')).toBe('i1-observe')
  await expect(round(page, 1)).toHaveAttribute('aria-current', 'true')
  await expect(scene(page).getByTestId('context').locator('[data-item]')).toHaveCount(2)

  // from outside the loop, a round opens on its first stage
  await flowmap(page).getByRole('button', { name: 'Prompt' }).click()
  await round(page, 2).click()
  await expect.poll(() => param(page, 'step')).toBe('i2-think')
})

test('changing max iterations reruns the agent: one round leaves multi-hop half answered and says so', async ({ page }) => {
  await page.goto('/rag/agentic?q=multi-hop&step=i1-judge')
  await expect(scene(page).locator('[data-taken]')).toHaveAttribute('data-next', 'loop')

  await iterations(page).fill('1')
  await expect.poll(() => [param(page, 'maxIter'), param(page, 'step')]).toEqual(['1', 'i1-judge'])
  await expect(scene(page).locator('[data-taken]')).toHaveAttribute('data-next', 'budget-spent')
  await expect(page.getByTestId('rounds-used')).toHaveText('ใช้ไป 1 จากสูงสุด 1 รอบ')
  await expect(page.getByText('5 / 7')).toBeVisible()
  await flowmap(page).getByRole('button', { name: 'Generate' }).click()
  await expect(page.getByTestId('answer')).toHaveText(answerText('multi-hop-agent-half'))
  await expect(page.getByTestId('answer')).toContainText('ค้นครบจำนวนรอบที่ตั้งไว้แล้ว')
  await expect(page.getByTestId('llm-calls')).toContainText('3 ครั้ง')

  // a step the new run does not have falls back to the first step
  await page.goto('/rag/agentic?q=multi-hop&step=i2-act&maxIter=2')
  await iterations(page).fill('1')
  await expect.poll(() => param(page, 'step')).toBe('embed')
})

test('every question opens and answers at every max iterations', async ({ page }) => {
  const expected: Record<string, string[]> = {
    battery: ['battery-all-modes', 'battery-all-modes', 'battery-all-modes', 'battery-all-modes'],
    'error-code': ['error-code-agent-e24', 'error-code-e42', 'error-code-e42', 'error-code-e42'],
    'not-in-corpus': ['not-in-corpus-agent-table', 'not-in-corpus-web', 'not-in-corpus-web', 'not-in-corpus-web'],
    'multi-hop': ['multi-hop-agent-half', 'multi-hop-both-documents', 'multi-hop-both-documents', 'multi-hop-both-documents'],
    themes: ['themes-agent-1', 'themes-agent-2', 'themes-agent-3', 'themes-agent-4'],
  }
  for (const [q, ids] of Object.entries(expected)) {
    for (const [i, id] of ids.entries()) {
      await page.goto(`/rag/agentic?q=${q}&step=generate&maxIter=${i + 1}`)
      await expect(page.getByTestId('answer'), `${q} at ${i + 1}`).toHaveText(answerText(id))
    }
  }
})

test('not-in-corpus: the agent reads the product table, then chooses the web', async ({ page }) => {
  await page.goto('/rag/agentic?q=not-in-corpus&step=i1-act')
  await expect(scene(page).getByTestId('tool-call')).toContainText('lookup_product')
  await expect(scene(page).locator('[data-row]')).toHaveCount(3)
  await expect(page.getByText('scripted', { exact: true })).toBeVisible()
  await page.goto('/rag/agentic?q=not-in-corpus&step=i2-think')
  await expect(scene(page).locator('[data-chosen]')).toHaveAttribute('data-tool', 'web_search')
  await page.goto('/rag/agentic?q=not-in-corpus&step=prompt')
  await expect(scene(page).locator('[data-product]')).toHaveCount(3)
})

test('the switcher keeps the question and the step: Naive gets half of multi-hop, the agent finds the rest', async ({ page }) => {
  await page.goto('/rag/naive?q=multi-hop&step=generate')
  await expect(page.getByTestId('verdict')).toContainText('ตอบไม่ครบ')
  await page.getByRole('navigation', { name: 'เลือก pipeline' }).getByRole('link', { name: 'Agentic' }).click()
  await expect(page).toHaveURL(/\/rag\/agentic\?/)
  await expect(heading(page)).toHaveText(title('generate'))
  await expect(page.getByTestId('answer')).toHaveText(answerText('multi-hop-both-documents'))
})

test('invalid params in the URL fall back to defaults', async ({ page }) => {
  for (const bad of ['maxIter=0', 'maxIter=5', 'maxIter=2.5', 'maxIter=', 'maxIter=x']) {
    await page.goto(`/rag/agentic?q=nope&step=nope&${bad}`)
    await expect(heading(page)).toHaveText('1. ดัชนี vector')
    await expect.poll(() => ['q', 'step', 'maxIter'].map((k) => param(page, k))).toEqual(['battery', 'embed', '3'])
  }
})

test('at 360px every step fits without horizontal scrolling, with the current stage in view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  for (const [q, maxIter, p] of [
    ['multi-hop', 3, TWO],
    ['not-in-corpus', 3, TWO],
    ['themes', 4, path(4)],
  ] as const) {
    for (const id of p.ids) {
      await page.goto(`/rag/agentic?q=${q}&step=${id}&maxIter=${maxIter}`)
      await expect(heading(page)).toHaveText(title(id, p))
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${q} ${id}`).toBe(0)
      await expect(page.locator('[aria-current="step"]')).toBeInViewport()
    }
  }
})

test('reduced motion keeps the content of every step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/rag/agentic?q=multi-hop')
  await ready(page)
  for (const id of TWO.ids.slice(1)) {
    await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(title(id))
  }
  await expect(page.getByTestId('answer')).toHaveText(answerText('multi-hop-both-documents'))
  await expect(page.getByTestId('answer')).toBeVisible()
})

test('on a wide screen the loop stays beside the scene, and a stage opens without scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/rag/agentic?q=multi-hop&step=i2-act')
  const map = page.getByTestId('flowmap')
  const sceneBox = await scene(page).boundingBox()
  const mapBox = await map.boundingBox()
  expect((mapBox?.x ?? 0) + (mapBox?.width ?? 0)).toBeLessThanOrEqual(sceneBox?.x ?? 0)
  await expect(flowmap(page).getByTestId('loop')).toBeInViewport()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(flowmap(page).getByRole('button', { name: 'Judge' })).toBeInViewport()
  await flowmap(page).getByRole('button', { name: 'Judge' }).click()
  await expect(page).toHaveURL(/step=i2-judge/)
  await expect(scene(page).getByRole('heading').first()).toBeInViewport()
})

test('on a phone, choosing a stage in the diagram brings its scene into view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/rag/agentic?q=multi-hop&step=i2-think')
  await flowmap(page).getByRole('button', { name: 'Judge' }).click()
  await expect(page).toHaveURL(/step=i2-judge/)
  await expect.poll(async () => (await scene(page).boundingBox())?.y ?? Infinity).toBeLessThan(120)
})
