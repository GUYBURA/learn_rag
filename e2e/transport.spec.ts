import { expect, test, type Page } from '@playwright/test'

// The first steps of Naive and their 1x durations (src/pipelines/naive/index.ts).
const STEPS = [
  { title: 'โหลดเอกสาร', ms: 2500 },
  { title: 'ตัดเป็น chunk', ms: 4000 },
  { title: 'แปลงเป็น embedding', ms: 3500 },
  { title: 'เก็บ vector', ms: 2500 },
]

const heading = (page: Page) => page.locator('#scene-heading')
const stepParam = (page: Page) => new URL(page.url()).searchParams.get('step')
// The URL param is written by an effect that runs after Transport's key listener is attached.
const ready = (page: Page) => expect.poll(() => stepParam(page)).not.toBeNull()
// Fake timers that move only when the test calls runFor (install() alone lets time keep flowing).
async function openWithFrozenClock(page: Page, url: string): Promise<void> {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto(url)
  await ready(page)
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
}

test('2x speed halves the time per step', async ({ page }) => {
  await openWithFrozenClock(page, '/rag/naive')
  await expect(page.getByRole('button', { name: '1x' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '2x' }).click()
  await page.keyboard.press('Space')
  for (const [i, { ms }] of STEPS.slice(0, 3).entries()) {
    const next = `${i + 2}. ${STEPS[i + 1]!.title}`
    await page.clock.runFor(ms / 2 - 50)
    await expect(heading(page)).not.toHaveText(next)
    await page.clock.runFor(100)
    await expect(heading(page)).toHaveText(next)
  }
})

test('Space toggles play even when a transport button has focus', async ({ page }) => {
  await openWithFrozenClock(page, '/rag/naive')
  await page.getByRole('button', { name: 'ขั้นถัดไป' }).click()
  await expect(heading(page)).toHaveText(`2. ${STEPS[1]!.title}`)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'หยุดชั่วคราว' })).toBeVisible()
  await expect(heading(page)).toHaveText(`2. ${STEPS[1]!.title}`)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
})

test('the scrubber jumps to any step', async ({ page }) => {
  await page.goto('/rag/naive')
  await page.getByRole('slider', { name: 'เลื่อนไปยังขั้น' }).fill('6')
  await expect(heading(page)).toHaveText('7. เลือก top-k')
  await expect.poll(() => stepParam(page)).toBe('top-k')
})
