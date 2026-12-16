import { expect, test, type Page } from '@playwright/test'
import corpusJson from '../src/data/source/corpus.json' with { type: 'json' }

const docs = corpusJson.documents
const first = docs[0]!
const last = docs[docs.length - 1]!

const scene = (page: Page) => page.getByTestId('scene')
const heading = (page: Page) => scene(page).getByRole('heading', { level: 2 })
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
const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState === 'finished'))

test('opens paused on the first step and writes it to the URL', async ({ page }) => {
  await page.goto('/dev/player')
  await expect(heading(page)).toHaveText(first.title)
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect.poll(() => stepParam(page)).toBe(`doc-${first.id}`)
  await expect(page.getByRole('button', { name: '1x' })).toHaveAttribute('aria-pressed', 'true')
})

test('plays to the end, pauses there, then steps back', async ({ page }) => {
  await openWithFrozenClock(page, '/dev/player')
  await page.getByRole('button', { name: 'เล่น' }).click()
  await expect(page.getByRole('button', { name: 'หยุดชั่วคราว' })).toBeVisible()
  for (const doc of docs.slice(1)) {
    await page.clock.runFor(1500)
    await expect(heading(page)).toHaveText(doc.title)
  }

  await expect(heading(page)).toHaveText(last.title)
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
  await expect.poll(() => stepParam(page)).toBe(`doc-${last.id}`)

  await page.keyboard.press('ArrowLeft')
  await expect(heading(page)).toHaveText(docs[docs.length - 2]!.title)
  await expect(page.locator('[aria-live="polite"]')).toContainText(
    `ขั้นที่ ${docs.length - 1} จาก ${docs.length}`,
  )
})

test('2x speed halves the time per step', async ({ page }) => {
  await openWithFrozenClock(page, '/dev/player')
  await page.getByRole('button', { name: '2x' }).click()
  await page.keyboard.press('Space')
  for (const doc of docs.slice(1, 4)) {
    await page.clock.runFor(700)
    await expect(heading(page)).not.toHaveText(doc.title)
    await page.clock.runFor(100)
    await expect(heading(page)).toHaveText(doc.title)
  }
})

test('a mid-trace URL shows the same picture as stepping there', async ({ page, browser }) => {
  await page.goto('/dev/player')
  await ready(page)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(heading(page)).toHaveText(docs[4]!.title)
  await settled(page)
  const stepped = { url: page.url(), html: await scene(page).innerHTML(), shot: await scene(page).screenshot() }

  const fresh = await browser.newPage()
  await fresh.goto(stepped.url)
  await expect(heading(fresh)).toHaveText(docs[4]!.title)
  await settled(fresh)
  expect(await scene(fresh).innerHTML()).toBe(stepped.html)
  expect(await scene(fresh).screenshot()).toEqual(stepped.shot)
  await fresh.close()
})

test('unknown step id in the URL falls back to the first step', async ({ page }) => {
  await page.goto('/dev/player?step=nope')
  await expect(heading(page)).toHaveText(first.title)
  await expect.poll(() => stepParam(page)).toBe(`doc-${first.id}`)
})

test('Space toggles play even when a transport button has focus', async ({ page }) => {
  await openWithFrozenClock(page, '/dev/player')
  await page.getByRole('button', { name: 'ขั้นถัดไป' }).click()
  await expect(heading(page)).toHaveText(docs[1]!.title)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'หยุดชั่วคราว' })).toBeVisible()
  await expect(heading(page)).toHaveText(docs[1]!.title)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
})

test('the scrubber jumps to any step', async ({ page }) => {
  await page.goto('/dev/player')
  await page.getByRole('slider', { name: 'เลื่อนไปยังขั้น' }).fill('6')
  await expect(heading(page)).toHaveText(docs[6]!.title)
  await expect.poll(() => stepParam(page)).toBe(`doc-${docs[6]!.id}`)
})

test('reduced motion keeps every step content', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/dev/player')
  await ready(page)
  await page.keyboard.press('ArrowRight')
  await expect(heading(page)).toHaveText(docs[1]!.title)
  await expect(scene(page).getByText(docs[1]!.text.slice(0, 20))).toBeVisible()
})
