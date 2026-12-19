#!/usr/bin/env node
// Drive one page of rag-teach in real Chrome on a frozen clock and save evidence.
// Usage:
//   node .claude/skills/verify-rag-teach/scripts/drive.mjs --path "/rag/hybrid?q=error-code" \
//     [--keys ArrowRight,ArrowRight] [--play] [--click "button=เทียบ"] [--width 1280] \
//     [--port 4180] [--out .verify-evidence/<run>] [--label hybrid-fuse]
// --keys   comma list of keyboard presses, applied in order (Space, ArrowLeft, ArrowRight)
// --play   press the play button and advance the fake clock until the step stops changing
// --click  role=name, clicked before keys, e.g. "button=ขั้นถัดไป" or "link=เทียบ"
// Writes <out>/<label>.{json,png,scene.txt,aria.yml}. The JSON holds the URL, step, heading, aria-live text,
// provenance, answer and verdict as the page shows them after every animation finished.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = resolve(fileURLToPath(new URL('../../../..', import.meta.url)))
const argv = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i === -1 ? fallback : argv[i + 1]
}
const flag = (name) => argv.includes(`--${name}`)

const path = opt('path')
if (!path) {
  console.error('missing --path, e.g. --path "/rag/naive?q=battery"')
  process.exit(2)
}
const port = Number(opt('port', '4180'))
const width = Number(opt('width', '1280'))
const label = opt('label', `${path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}-${width}`)
const out = resolve(root, opt('out', join('.verify-evidence', new Date().toISOString().replace(/[:.]/g, '-'))))
mkdirSync(out, { recursive: true })
// The evidence folder ignores itself, so proof never lands in a commit and the root .gitignore stays untouched.
mkdirSync(join(root, '.verify-evidence'), { recursive: true })
writeFileSync(join(root, '.verify-evidence', '.gitignore'), '*\n')

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width, height: width <= 400 ? 760 : 900 } })
  const stepParam = () => new URL(page.url()).searchParams.get('step')
  const waitFor = async (fn, ms = 20_000) => {
    const end = Date.now() + ms
    while (Date.now() < end) {
      if (await fn()) return true
      await new Promise((r) => setTimeout(r, 100))
    }
    return false
  }
  // Same approach as e2e/clock.ts: time moves only when this script runs the fake clock.
  const finishAnimations = async () => {
    for (let round = 0; round < 10; round++) {
      await page.clock.runFor(20_000)
      const left = await page.evaluate(() => {
        const finite = document.getAnimations().filter((a) => a.playState !== 'finished' && a.effect?.getComputedTiming().endTime !== Infinity)
        for (const a of finite) a.finish()
        return finite.length
      })
      if (left === 0) return
    }
    throw new Error('animations kept starting after 10 rounds')
  }

  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto(`http://localhost:${port}${path}`)
  const isCompare = path.startsWith('/rag/compare')
  if (!(await waitFor(async () => errors.length > 0 || (isCompare ? (await page.getByTestId('answer').count()) > 0 : stepParam() !== null && (await page.locator('#scene-heading').count()) > 0), 60_000)) || errors.length)
    throw new Error(`page never became ready: ${errors[0] ?? 'no scene heading / no answer after 60 s'}`)
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await page.evaluate(() => document.fonts.ready)

  const click = opt('click')
  if (click) {
    const [role, name] = click.split('=')
    await page.getByRole(role, { name, exact: true }).first().click()
  }
  for (const key of (opt('keys', '') || '').split(',').filter(Boolean)) {
    await page.keyboard.press(key)
    await finishAnimations()
  }
  if (flag('play')) {
    await page.getByRole('button', { name: 'เล่น' }).click()
    let last = stepParam()
    let still = 0
    while (still < 5) {
      await page.clock.runFor(2_000)
      const now = stepParam()
      still = now === last ? still + 1 : 0
      last = now
    }
  }
  await finishAnimations()

  const text = async (loc) => ((await loc.count()) ? (await loc.first().innerText()).trim() : null)
  const summary = {
    label,
    width,
    url: page.url(),
    step: stepParam(),
    heading: await text(page.locator('#scene-heading')),
    live: await text(page.locator('[aria-live="polite"]')),
    provenance: await text(page.getByTestId('provenance')),
    answers: await page.getByTestId('answer').allInnerTexts(),
    verdicts: await page.getByTestId('verdict').allInnerTexts(),
    horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }
  const scene = page.getByTestId('scene')
  const target = (await scene.count()) ? scene : page.locator('body')
  writeFileSync(join(out, `${label}.json`), JSON.stringify(summary, null, 2))
  writeFileSync(join(out, `${label}.scene.txt`), await target.first().innerText())
  writeFileSync(join(out, `${label}.aria.yml`), await page.locator('body').ariaSnapshot())
  await page.screenshot({ path: join(out, `${label}.png`), fullPage: true, animations: 'disabled' })
  console.log(JSON.stringify(summary, null, 2))
  console.log(`evidence: ${out}`)
} finally {
  await browser.close()
}
