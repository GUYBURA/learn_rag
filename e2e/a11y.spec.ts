// Accessibility evidence for AGENTS.md "Quality", without an extra dependency:
// keyboard-only use with a visible focus outline, aria-live step announcements, a WCAG AA contrast scan,
// Thai line-height, and a self-hosted font.

import { expect, test, type Locator, type Page } from '@playwright/test'

const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key)
const heading = (page: Page) => page.locator('#scene-heading')
const live = (page: Page) => page.locator('[aria-live="polite"]')
const flowmap = (page: Page) => page.getByRole('navigation', { name: 'ขั้นตอนของ pipeline' })

// The one param each page's keyboard test changes: a slider moves with ArrowRight, a radio group with ArrowDown.
const PIPELINES: { id: string; param: { name: string; key: string; role: 'slider' | 'radio' } }[] = [
  { id: 'naive', param: { name: 'top-k', key: 'topK', role: 'slider' } },
  { id: 'hybrid', param: { name: 'RRF k', key: 'rrfK', role: 'slider' } },
  { id: 'corrective', param: { name: 'lower', key: 'lower', role: 'slider' } },
  { id: 'agentic', param: { name: 'max iterations', key: 'maxIter', role: 'slider' } },
  { id: 'graph', param: { name: 'search', key: 'mode', role: 'radio' } },
]

// Presses Tab until `target` has focus. Fails if a full cycle of the page never reaches it.
async function tabTo(page: Page, target: Locator, max = 150): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return
    await page.keyboard.press('Tab')
  }
  throw new Error(`Tab never reached ${target}`)
}

// Tabs once round the whole page, marking every element that takes focus and whether it showed a focus outline
// (on itself, or on the label of a visually hidden radio). Returns the interactive elements Tab never reached and
// the focused ones with no visible outline.
async function tabCycle(page: Page): Promise<{ unreached: string[]; noOutline: string[] }> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  const noOutline: string[] = []
  let first: string | null = null
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press('Tab')
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const key = el.dataset.tabbed ?? String(Math.random())
      const again = el.dataset.tabbed !== undefined
      el.dataset.tabbed = key
      const shown = el.classList.contains('sr-only') ? (el.closest('label') ?? el) : el
      const s = getComputedStyle(shown)
      const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0
      return { key, again, outline, name: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"` }
    })
    if (!r) continue
    if (r.key === first) break
    first ??= r.key
    if (!r.again && !r.outline) noOutline.push(r.name)
  }
  const unreached = await page.evaluate(() => {
    const out: string[] = []
    const groups = new Set<string>()
    for (const el of document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')) {
      if ((el as HTMLButtonElement).disabled || el.tabIndex < 0 || el.closest('[popover]:not(:popover-open), [inert]')) continue
      const box = el.classList.contains('sr-only') ? el.closest('label') : el
      if (!box?.checkVisibility()) continue
      // A radio group is one Tab stop: its checked radio.
      if (el instanceof HTMLInputElement && el.type === 'radio') {
        if (groups.has(el.name)) continue
        groups.add(el.name)
        const group = [...document.querySelectorAll<HTMLInputElement>(`input[type=radio][name="${el.name}"]`)]
        if (group.some((g) => g.dataset.tabbed !== undefined)) continue
      } else if (el.dataset.tabbed !== undefined) continue
      out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`)
    }
    return out
  })
  return { unreached, noOutline }
}

for (const width of [1440, 360]) {
  for (const { id, param: p } of PIPELINES) {
    test(`${id} at ${width}px: keyboard alone picks a question, changes a param, steps, plays, and opens a stage`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/rag/${id}`)
      await expect.poll(() => param(page, 'step')).not.toBeNull()

      const cycle = await tabCycle(page)
      expect(cycle.unreached, 'interactive elements Tab never reaches').toEqual([])
      expect(cycle.noOutline, 'focused elements without a visible outline').toEqual([])

      // pick a question: the checked radio is the group's Tab stop; ArrowDown moves the choice
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await tabTo(page, page.locator('input[name="question"]:checked'))
      await page.keyboard.press('ArrowDown')
      await expect.poll(() => param(page, 'q')).toBe('error-code')

      // change a param
      const before = param(page, p.key)
      if (p.role === 'slider') {
        await tabTo(page, page.getByRole('slider', { name: p.name, exact: true }))
        await page.keyboard.press('ArrowRight')
      } else {
        await tabTo(page, page.getByRole('group', { name: p.name }).locator('input:checked'))
        await page.keyboard.press('ArrowDown')
      }
      await expect.poll(() => param(page, p.key)).not.toBe(before)

      // step forward and back with the arrow keys, away from the slider that would take them
      await tabTo(page, page.getByRole('button', { name: 'เล่น' }))
      const first = param(page, 'step')
      await page.keyboard.press('ArrowRight')
      await expect.poll(() => param(page, 'step')).not.toBe(first)
      await page.keyboard.press('ArrowLeft')
      await expect.poll(() => param(page, 'step')).toBe(first)

      // play and pause: Space anywhere, Enter on the focused button
      await page.keyboard.press('Space')
      await expect(page.getByRole('button', { name: 'หยุดชั่วคราว' })).toBeVisible()
      await page.keyboard.press('Space')
      await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('button', { name: 'หยุดชั่วคราว' })).toBeVisible()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('button', { name: 'เล่น' })).toBeVisible()

      // open the last stage of the diagram
      const stage = flowmap(page).getByRole('button', { name: 'Generate', exact: true })
      await tabTo(page, stage)
      await page.keyboard.press('Enter')
      await expect.poll(() => param(page, 'step')).toBe('generate')
      await expect(page.getByTestId('answer')).toBeVisible()
    })
  }
}

test('compare: keyboard alone picks a question and a pipeline on each side, and opens one side step by step', async ({ page }) => {
  await page.goto('/rag/compare')
  await expect.poll(() => param(page, 'q')).toBe('battery')
  const cycle = await tabCycle(page)
  expect(cycle.unreached).toEqual([])
  expect(cycle.noOutline).toEqual([])

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await tabTo(page, page.locator('input[name="question"]:checked'))
  await page.keyboard.press('ArrowDown')
  await expect.poll(() => param(page, 'q')).toBe('error-code')
  await tabTo(page, page.getByTestId('side-a').getByRole('button', { name: 'Hybrid' }))
  await page.keyboard.press('Enter')
  await expect.poll(() => param(page, 'a')).toBe('hybrid')
  await tabTo(page, page.getByTestId('side-b').getByRole('button', { name: 'Agentic' }))
  await page.keyboard.press('Space')
  await expect.poll(() => param(page, 'b')).toBe('agentic')
  await tabTo(page, page.getByTestId('side-a').getByRole('link', { name: /เปิดทีละขั้น/ }))
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/rag\/hybrid\?q=error-code&step=generate/)
})

for (const { id } of PIPELINES) {
  test(`${id}: every step change is announced through aria-live, by key, by scrub and by the diagram`, async ({ page }) => {
    await page.goto(`/rag/${id}?q=multi-hop`)
    await expect.poll(() => param(page, 'step')).not.toBeNull()
    const total = await page.getByRole('slider', { name: 'เลื่อนไปยังขั้น' }).getAttribute('max').then((m) => Number(m) + 1)
    // the live region names the step the heading shows, as "ขั้นที่ n จาก total: title"
    const announced = async () => {
      const [n, title] = ((await heading(page).textContent()) ?? '').split(/\. (.*)/s)
      await expect(live(page)).toHaveText(`ขั้นที่ ${n} จาก ${total}: ${title}`)
    }
    await announced()
    for (let i = 1; i < total; i++) {
      await page.keyboard.press('ArrowRight')
      await expect(heading(page)).toHaveText(new RegExp(`^${i + 1}\\. `))
      await announced()
    }
    await page.keyboard.press('ArrowLeft')
    await expect(heading(page)).toHaveText(new RegExp(`^${total - 1}\\. `))
    await announced()
    await page.getByRole('slider', { name: 'เลื่อนไปยังขั้น' }).fill('1')
    await expect(heading(page)).toHaveText(/^2\. /)
    await announced()
    await flowmap(page).getByRole('button', { name: 'RAG Triad', exact: true }).click()
    await expect(heading(page)).toHaveText(new RegExp(`^${total}\\. `))
    await announced()
  })
}

type Contrast = { text: string; ratio: number; need: number; fg: string; bg: string; where: string }

// For every visible text node under #root: its colour against the composited background behind it (the element's
// ancestors' backgrounds, alpha-composited over the white page, with opacity), as WCAG 2 contrast. Text over a
// background image or gradient cannot be checked this way and is listed in `skipped`. Disabled controls are exempt
// (WCAG 1.4.3), as is text hidden from sight (sr-only).
function contrastScan(): { failures: Contrast[]; checked: number; skipped: string[] } {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  // Any CSS colour (rgb, oklch, ...) as sRGB 0-255 and alpha 0-1, through the canvas.
  const rgba = (css: string): [number, number, number, number] => {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = '#000'
    ctx.fillStyle = css
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return [r as number, g as number, b as number, (a as number) / 255]
  }
  const over = (top: [number, number, number, number], under: [number, number, number]): [number, number, number] =>
    [0, 1, 2].map((i) => (top[i] as number) * top[3] + under[i]! * (1 - top[3])) as [number, number, number]
  const lum = (c: [number, number, number]) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    }) as [number, number, number]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const hex = (c: [number, number, number]) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
  const opacityOf = (el: Element) => {
    let o = 1
    for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity)
    return o
  }

  const failures: Contrast[] = []
  const skipped: string[] = []
  let checked = 0
  const root = document.getElementById('root') as HTMLElement
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n as Text).data.trim()
    const el = n.parentElement
    if (!text || !el || el.closest('svg')) continue
    if (el.closest(':disabled, [aria-disabled="true"], [popover]:not(:popover-open)')) continue
    const box = el.getBoundingClientRect()
    if (box.width <= 1 || box.height <= 1 || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const style = getComputedStyle(el)
    // the backgrounds behind the text, nearest first, down to the first opaque one
    const layers: [number, number, number, number][] = []
    let image: string | null = null
    for (let e: Element | null = el; e; e = e.parentElement) {
      const s = getComputedStyle(e)
      if (s.backgroundImage !== 'none') {
        image = `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`
        break
      }
      const c = rgba(s.backgroundColor)
      if (c[3] > 0) {
        layers.push([c[0], c[1], c[2], c[3] * opacityOf(e)])
        if (c[3] === 1 && opacityOf(e) === 1) break
      }
    }
    if (image) {
      skipped.push(`${text.slice(0, 30)} (over a background image on ${image})`)
      continue
    }
    let bg: [number, number, number] = [255, 255, 255]
    for (const layer of layers.reverse()) bg = over(layer, bg)
    const fgRaw = rgba(style.color)
    const fg = over([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * opacityOf(el)], bg)
    const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number]
    const ratio = (hi + 0.05) / (lo + 0.05)
    const size = parseFloat(style.fontSize)
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700)
    const need = large ? 3 : 4.5
    checked++
    if (ratio < need) {
      const where = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`
      failures.push({ text: text.slice(0, 40), ratio: Math.round(ratio * 100) / 100, need, fg: hex(fg), bg: hex(bg), where })
    }
  }
  return { failures, checked, skipped }
}

// Every element with Thai text of its own, and its computed line-height as a multiple of its font size. Text that
// cannot wrap (white-space: nowrap on itself or an ancestor block) has no second line to collide with and is skipped.
function thaiLineHeights(): string[] {
  const out: string[] = []
  const walker = document.createTreeWalker(document.getElementById('root') as HTMLElement, NodeFilter.SHOW_TEXT)
  const seen = new Set<Element>()
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement
    if (!el || seen.has(el) || !/[\u0E00-\u0E7F]/.test((n as Text).data) || el.closest('svg, option')) continue
    seen.add(el)
    if (!el.checkVisibility() || el.getBoundingClientRect().width <= 1) continue
    // the line box comes from the nearest block container
    let block: Element = el
    while (block.parentElement && getComputedStyle(block).display === 'inline') block = block.parentElement
    if (getComputedStyle(block).whiteSpace === 'nowrap') continue
    for (const e of new Set([el, block])) {
      const s = getComputedStyle(e)
      const ratio = s.lineHeight === 'normal' ? NaN : parseFloat(s.lineHeight) / parseFloat(s.fontSize)
      if (!(ratio >= 1.6 - 1e-6)) out.push(`${(n as Text).data.trim().slice(0, 30)}: ${s.lineHeight} / ${s.fontSize} on ${e.tagName.toLowerCase()}.${[...e.classList].join('.')}`)
    }
  }
  return [...new Set(out)]
}

// The pages scanned: every step of one question per pipeline (Corrective's error-code takes every branch), and Compare.
const SCAN: [string, string][] = [
  ['naive', '/rag/naive?q=error-code'],
  ['hybrid', '/rag/hybrid?q=error-code'],
  ['corrective', '/rag/corrective?q=error-code'],
  ['agentic', '/rag/agentic?q=multi-hop'],
  ['graph local', '/rag/graph?q=multi-hop&mode=local'],
  ['graph global', '/rag/graph?q=themes&mode=global'],
]

async function stepIds(page: Page, path: string): Promise<string[]> {
  await page.goto(path)
  const ids: string[] = []
  for (;;) {
    await expect.poll(() => param(page, 'step')).not.toBe(ids.at(-1) ?? null)
    ids.push(param(page, 'step') as string)
    if (await page.getByRole('button', { name: 'ขั้นถัดไป' }).isDisabled()) return ids
    await page.keyboard.press('ArrowRight')
  }
}

for (const [name, path] of SCAN) {
  test(`${name}: every step has WCAG AA text contrast and Thai line-height of at least 1.6`, async ({ page }, testInfo) => {
    const failures: string[] = []
    const lineHeights: string[] = []
    const skipped = new Set<string>()
    let checked = 0
    for (const step of await stepIds(page, path)) {
      // opened by URL, so every scene shows its end state, with nothing mid-fade
      await page.goto(`${path}&step=${step}`)
      await expect(page.getByTestId('explain')).toBeVisible()
      const r = await page.evaluate(contrastScan)
      checked += r.checked
      r.skipped.forEach((s) => skipped.add(s))
      failures.push(...r.failures.map((f) => `${step}: «${f.text}» ${f.ratio} < ${f.need} (${f.fg} on ${f.bg}, ${f.where})`))
      lineHeights.push(...(await page.evaluate(thaiLineHeights)).map((l) => `${step}: ${l}`))
    }
    await testInfo.attach('contrast', { body: JSON.stringify({ checked, skipped: [...skipped] }, null, 1), contentType: 'application/json' })
    expect(checked).toBeGreaterThan(0)
    expect([...new Set(failures)]).toEqual([])
    expect([...new Set(lineHeights)]).toEqual([])
  })
}

test('compare: WCAG AA text contrast and Thai line-height of at least 1.6', async ({ page }) => {
  const failures: string[] = []
  const lineHeights: string[] = []
  for (const [q, a, b] of [
    ['error-code', 'naive', 'hybrid'],
    ['not-in-corpus', 'corrective', 'agentic'],
    ['themes', 'naive', 'graph'],
  ]) {
    await page.goto(`/rag/compare?q=${q}&a=${a}&b=${b}`)
    await expect(page.getByTestId('side-b').getByTestId('answer')).toBeVisible()
    const r = await page.evaluate(contrastScan)
    expect(r.checked).toBeGreaterThan(0)
    failures.push(...r.failures.map((f) => `${q} ${a}/${b}: «${f.text}» ${f.ratio} < ${f.need} (${f.fg} on ${f.bg}, ${f.where})`))
    lineHeights.push(...(await page.evaluate(thaiLineHeights)))
  }
  expect([...new Set(failures)]).toEqual([])
  expect([...new Set(lineHeights)]).toEqual([])
})

test('the font is self-hosted: no request leaves the site, and Anuphan loads from the same origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL as string).origin
  const requests: string[] = []
  page.on('request', (r) => void requests.push(r.url()))
  await page.goto('/rag/naive?q=battery')
  await expect(heading(page)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Anuphan' && f.status === 'loaded').length)
  expect(loaded).toBeGreaterThan(0)
  expect(requests.filter((u) => !u.startsWith('data:') && new URL(u).origin !== origin)).toEqual([])
  expect(requests.filter((u) => /anuphan.*\.woff2$/.test(u)).length).toBeGreaterThan(0)
})
