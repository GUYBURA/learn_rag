#!/usr/bin/env node
// Read-only check: is the preview at --port worth driving?
// Usage: node .claude/skills/verify-rag-teach/scripts/doctor.mjs [--port 4180] [--root <checkout that built dist/>]
// Exit 0 when every check passes, 1 otherwise. Prints one PASS/FAIL line per check.
import { execSync } from 'node:child_process'
import { readdirSync, statSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const args = process.argv.slice(2)
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback)
const root = resolve(opt('root', fileURLToPath(new URL('../../../..', import.meta.url))))
const port = Number(opt('port', '4180'))
const base = `http://localhost:${port}`
let ok = true
const report = (pass, name, detail) => {
  if (!pass) ok = false
  console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
}

const newest = (dir) => {
  let t = 0
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    t = Math.max(t, e.isDirectory() ? newest(p) : statSync(p).mtimeMs)
  }
  return t
}

const dist = join(root, 'dist', 'index.html')
if (!existsSync(dist)) report(false, 'build exists', 'dist/index.html missing; run pnpm build')
else {
  const built = statSync(dist).mtimeMs
  const source = Math.max(newest(join(root, 'src')), newest(join(root, 'web')))
  report(built >= source, 'build is fresh', built >= source ? '' : 'src/ or web/ changed after the last pnpm build')
}

try {
  const res = await fetch(base)
  const html = await res.text()
  report(res.ok, 'server answers', `${base} -> ${res.status}`)
  report(html.includes('<title>เรียนรู้ RAG ทีละขั้น</title>') && html.includes('id="root"'), 'serves rag-teach')
  const deep = await fetch(`${base}/rag/hybrid?q=error-code&step=fuse-rrf`)
  report(deep.ok, 'deep link served', `${deep.status}`)

  // HTTP 200 is not enough: stale fixtures throw at startup and the page renders nothing.
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${base}/rag/naive?q=battery`)
    let step = null
    for (let i = 0; i < 300 && !step && !errors.length; i++) {
      await new Promise((r) => setTimeout(r, 100))
      step = new URL(page.url()).searchParams.get('step')
    }
    report(!errors.length && step === 'load', 'app renders', errors[0] ?? (step ? `step=${step}` : 'no step param after 30 s'))
  } finally {
    await browser.close()
  }
} catch (e) {
  report(false, 'server answers', `${base} unreachable (${e.cause?.code ?? e.message})`)
}

try {
  const cmd = process.platform === 'win32' ? 'netstat -ano' : `lsof -nP -iTCP:${port} -sTCP:LISTEN`
  const lines = execSync(cmd, { encoding: 'utf8' }).split('\n').filter((l) => l.includes(`:${port} `) && /LISTEN/i.test(l))
  const pids = [...new Set(lines.map((l) => l.trim().split(/\s+/).at(process.platform === 'win32' ? -1 : 1)))]
  console.log(`INFO port ${port} listener pid(s): ${pids.join(', ') || 'none'} (must be the preview this run started)`)
} catch {
  console.log(`INFO could not list the listener on port ${port}`)
}

process.exit(ok ? 0 : 1)
