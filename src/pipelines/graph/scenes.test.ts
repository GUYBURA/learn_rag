import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { fixtures } from '../../data/fixtures'
import type { PayloadKind, PayloadOf, Trace } from '../../engine/types'
import { graph, LEVELS, MODES } from '.'
import { scoreAxis } from '../../scenes/RankingScene'
import { SceneView } from '../../scenes/SceneView'

const traces: Trace[] = [...fixtures.questions.keys()].flatMap((q) => MODES.flatMap((mode) => LEVELS.map((level) => graph.run(q, { mode, level }, fixtures))))
// The markup, and its text without the tags the Thai word breaks add
const render = (payload: Trace['steps'][number]['payload'], animate = false) => renderToStaticMarkup(createElement(SceneView, { payload, animate }))
const text = (html: string) => html.replace(/<[^>]+>/g, '')
const count = (html: string, attr: string) => html.split(attr).length - 1
function payload<K extends PayloadKind>(t: Trace, id: string): PayloadOf<K> {
  return t.steps.find((s) => s.id === id)?.payload as PayloadOf<K>
}

describe('graph scenes', () => {
  // About 2s of rendering on its own, so the 5s default fails when the whole suite runs files in parallel.
  it('render every step of every graph trace, at rest and animating', { timeout: 30_000 }, () => {
    for (const t of traces) for (const s of t.steps) for (const animate of [false, true]) expect(render(s.payload, animate)).not.toBe('')
  })

  it('draw every entity once, at the position tools/ gave it', () => {
    const t = traces[0] as Trace
    for (const id of ['extract', 'merge', 'communities', 'reports', 'expand']) {
      const p = t.steps.find((s) => s.id === id)?.payload as PayloadOf<'graph-build'>
      if (!p) continue
      expect(count(render(p), 'data-entity=')).toBe(p.nodes.length)
    }
  })

  it('show context items that did not fit, with the sum that ruled them out', () => {
    for (const t of traces.filter((x) => x.steps.some((s) => s.id === 'context'))) {
      const p = payload<'graph-context'>(t, 'context')
      const html = render(p)
      const dropped = p.parts.flatMap((part) => part.items.filter((i) => !i.kept))
      expect(count(html, 'data-dropped=')).toBe(dropped.length)
      for (const part of p.parts) if (part.items.some((i) => !i.kept)) expect(text(html)).toContain(`เกินงบ ${part.budget.toLocaleString('en-US')}`)
    }
  })

  it('keep reports with nothing toward the question on screen in the filter, dropped with the reason', () => {
    // error-code: only the LiDAR report answers, though others score higher than some kept reports would
    const p = payload<'ranking'>(graph.run('error-code', { mode: 'global', level: 0 }, fixtures), 'filter')
    const html = render(p)
    const empty = p.rows.filter((r) => r.dropped !== undefined)
    expect(empty.length).toBe(p.rows.length - 1)
    expect(count(html, 'data-dropped=')).toBe(empty.length)
    expect(text(html).split(`ตัดออก: ${empty[0]?.dropped}`).length - 1).toBe(empty.length)
  })

  it('give the tiny report scores of themes a finer axis than the 0.05 grid, and say so', () => {
    const t = graph.run('themes', { mode: 'global', level: 0 }, fixtures)
    const p = payload<'ranking'>(t, 'filter')
    const axis = scoreAxis(p.rows.map((r) => r.score))
    expect(axis).toEqual({ lo: 0, hi: 0.002, decimals: 3, fine: true })
    expect(text(render(p))).toContain('แกนนี้ขยายช่วงเล็ก')
    // ordinary scores keep the 0.05 grid
    expect(scoreAxis([0.79, 0.842])).toEqual({ lo: 0.75, hi: 0.85, decimals: 2, fine: false })
  })
})
