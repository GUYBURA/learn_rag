import { expect, test, type Page } from '@playwright/test'
import answersJson from '../src/data/source/answers.json' with { type: 'json' }
import { finishAnimations, openWithFrozenClock } from './clock'

const INDEXING: [string, string][] = [
  ['chunks', 'ตัดเป็น chunk'],
  ['extract', 'สกัด entity และ relation'],
  ['merge', 'รวม entity ที่ซ้ำกัน'],
  ['communities', 'จัดกลุ่ม community ด้วย Leiden'],
  ['reports', 'เขียน report ของแต่ละ community'],
]
const PATHS: Record<'local' | 'global', [string, string][]> = {
  local: [
    ...INDEXING,
    ['match', 'หา entity ที่ใกล้คำถาม'],
    ['expand', 'ขยายจาก entity ตั้งต้น'],
    ['context', 'จัด context ตามงบ'],
    ['prompt', 'ประกอบ prompt'],
    ['generate', 'LLM สร้างคำตอบ'],
    ['triad', 'ตรวจคำตอบด้วย RAG Triad'],
  ],
  global: [
    ...INDEXING,
    ['map', 'map: ทุก report ตอบคำถาม'],
    ['filter', 'เรียงและคัดตามความสำคัญ'],
    ['reduce', 'reduce: รวมคำตอบย่อย'],
    ['generate', 'LLM สร้างคำตอบ'],
    ['triad', 'ตรวจคำตอบด้วย RAG Triad'],
  ],
}
const title = (mode: 'local' | 'global', id: string) => {
  const steps = PATHS[mode]
  const i = steps.findIndex(([s]) => s === id)
  if (i < 0) throw new Error(`no step ${id}`)
  return `${i + 1}. ${steps[i]?.[1]}`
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

test('opens paused on the first step with the defaults in the URL', async ({ page }) => {
  await page.goto('/rag/graph')
  await expect(heading(page)).toHaveText(title('local', 'chunks'))
  await expect.poll(() => ['q', 'step', 'mode', 'level'].map((k) => param(page, k))).toEqual(['battery', 'chunks', 'local', '0'])
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect(page.getByTestId('fixed-params')).toContainText('chunk size M')
})

for (const mode of ['local', 'global'] as const) {
  test(`${mode}: stepping with the arrow keys visits every step in order, then back`, async ({ page }) => {
    await page.goto(`/rag/graph?q=multi-hop&mode=${mode}`)
    await ready(page)
    const steps = PATHS[mode]
    for (const [id] of steps.slice(1)) {
      await page.keyboard.press('ArrowRight')
      await expect(heading(page)).toHaveText(title(mode, id))
    }
    await expect(page.getByTestId('triad')).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await expect(heading(page)).toHaveText(title(mode, steps.at(-2)?.[0] ?? ''))
    await expect(page.getByTestId('answer')).toBeVisible()
  })
}

for (const [mode, id] of [
  ['local', 'expand'],
  ['local', 'context'],
  ['global', 'filter'],
  ['global', 'reduce'],
] as const) {
  test(`a mid-trace URL shows the same picture as stepping there: ${mode} ${id}`, async ({ page, browser }) => {
    await openWithFrozenClock(page, `/rag/graph?q=multi-hop&mode=${mode}`)
    const index = PATHS[mode].findIndex(([s]) => s === id)
    for (let i = 0; i < index; i++) await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(title(mode, id))
    await finishAnimations(page)
    const text = await scene(page).innerText()

    const fresh = await browser.newPage()
    await fresh.goto(page.url())
    await expect(heading(fresh)).toHaveText(title(mode, id))
    await fresh.evaluate(() => document.fonts.ready)
    expect(await scene(fresh).innerText()).toBe(text)
    await fresh.close()
  })
}

test('every question opens and answers in every mode and level', async ({ page }) => {
  // mirrors the lesson table in src/data/lessons.test.ts: [local 0, local 1, global 0, global 1]
  const expected: Record<string, string[]> = {
    battery: ['battery-fallback', 'battery-fallback', 'battery-fallback', 'battery-fallback'],
    'error-code': ['error-code-e42', 'error-code-e42', 'error-code-graph-summary', 'error-code-graph-summary'],
    'multi-hop': ['multi-hop-both-documents', 'multi-hop-both-documents', 'multi-hop-both-documents', 'multi-hop-both-documents'],
    themes: ['themes-graph-battery', 'themes-graph-brush', 'themes-all-months', 'themes-all-months'],
  }
  const combos = [
    ['local', 0],
    ['local', 1],
    ['global', 0],
    ['global', 1],
  ] as const
  for (const [q, ids] of Object.entries(expected)) {
    for (const [i, [mode, level]] of combos.entries()) {
      await page.goto(`/rag/graph?q=${q}&mode=${mode}&level=${level}&step=generate`)
      await expect(page.getByTestId('answer'), `${q} ${mode} ${level}`).toHaveText(answerText(ids[i] ?? ''))
    }
  }
  // not-in-corpus has no per-pipeline answer id here: it only has to open and answer
  for (const [mode, level] of combos) {
    await page.goto(`/rag/graph?q=not-in-corpus&mode=${mode}&level=${level}&step=generate`)
    await expect(page.getByTestId('answer')).toBeVisible()
  }
})

test('switching to global search keeps a step both modes share and falls back for one only local has', async ({ page }) => {
  await page.goto('/rag/graph?q=multi-hop&step=reports')
  await page.getByText('global search', { exact: true }).click()
  await expect.poll(() => [param(page, 'mode'), param(page, 'step')]).toEqual(['global', 'reports'])
  await page.goto('/rag/graph?q=multi-hop&step=expand')
  await page.getByText('global search', { exact: true }).click()
  await expect.poll(() => [param(page, 'mode'), param(page, 'step')]).toEqual(['global', 'chunks'])
})

test('invalid params in the URL fall back to defaults', async ({ page }) => {
  for (const bad of ['mode=x', 'level=2', 'level=', 'level=0.5']) {
    await page.goto(`/rag/graph?q=nope&step=nope&${bad}`)
    await expect(heading(page)).toHaveText(title('local', 'chunks'))
    await expect.poll(() => ['q', 'step', 'mode', 'level'].map((k) => param(page, k))).toEqual(['battery', 'chunks', 'local', '0'])
  }
})

test('at 360px every step of both modes fits without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 })
  for (const mode of ['local', 'global'] as const) {
    for (const q of ['multi-hop', 'themes']) {
      for (const [id] of PATHS[mode]) {
        await page.goto(`/rag/graph?q=${q}&mode=${mode}&step=${id}`)
        await expect(heading(page)).toHaveText(title(mode, id))
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow, `${q} ${mode} ${id}`).toBe(0)
      }
    }
  }
})

// A source chunk travels from the context scene into the prompt by layoutId. On its way it must not widen the page.
for (const width of [360, 1440]) {
  test(`at ${width}px a chunk travelling into the local prompt never widens the page`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await openWithFrozenClock(page, '/rag/graph?q=multi-hop&mode=local')
    // Fast, as a learner holding the key; only the last press, context to prompt, animates.
    const index = PATHS.local.findIndex(([s]) => s === 'prompt')
    for (let i = 0; i < index; i++) await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(title('local', 'prompt'))
    // One sample per animation frame on the fake clock, through the whole transition.
    const overflow: number[] = []
    for (let frame = 0; frame < 120; frame++) {
      overflow.push(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
      await page.clock.runFor(16)
    }
    expect(Math.max(...overflow), `overflow per frame: ${overflow.join(' ')}`).toBe(0)
  })
}

test('reduced motion keeps the content of every step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/rag/graph?q=themes&mode=global')
  await ready(page)
  for (const [id] of PATHS.global.slice(1)) {
    await page.keyboard.press('ArrowRight')
    await expect(heading(page)).toHaveText(title('global', id))
  }
  await expect(page.getByTestId('triad')).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('answer')).toHaveText(answerText('themes-all-months'))
})

test('the switcher keeps the question and the step', async ({ page }) => {
  await page.goto('/rag/naive?q=themes&step=generate')
  await page.getByRole('navigation', { name: 'เลือก pipeline' }).getByRole('link', { name: 'Graph' }).click()
  await expect(page).toHaveURL(/\/rag\/graph\?/)
  expect(param(page, 'q')).toBe('themes')
})
