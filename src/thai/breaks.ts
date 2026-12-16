// Gives every Thai string rendered by the site its word breaks, for the JSX runtime in this folder.

import { isMotionComponent } from 'motion/react'
import { Fragment, type ComponentType, type ReactNode } from 'react'
import { jsx } from 'react/jsx-runtime'
import { hasThai, thaiPieces } from './words'

// Elements whose text is not laid out in lines of HTML, or that may hold only text: SVG text, titles, form text.
const PLAIN_TEXT = new Set(['title', 'desc', 'text', 'tspan', 'textPath', 'option', 'textarea', 'style', 'script'])

// HTML elements, fragments, and motion components (which render HTML through React's own createElement) wrap
// their text. Other components pass their children on to one of these. Thai in SVG goes in <text>, not a fragment.
const wrapsText = (type: unknown) =>
  typeof type === 'string'
    ? !PLAIN_TEXT.has(type)
    : type === Fragment || (typeof type === 'object' && type !== null && isMotionComponent(type as ComponentType))

// One Thai word per nowrap span, with a <wbr> between the words of a run: Chrome may break there and nowhere
// else inside the run. The words stay plain text, so copying and screen readers see the original string.
function broken(text: string, key: string): ReactNode[] {
  const nodes: ReactNode[] = []
  thaiPieces(text).forEach((piece, p) => {
    if (typeof piece === 'string') return void nodes.push(piece)
    piece.forEach((word, w) => {
      if (w > 0) nodes.push(jsx('wbr', {}, `${key}.${p}.${w}b`))
      nodes.push(jsx('span', { className: 'thai-word', children: word }, `${key}.${p}.${w}`))
    })
  })
  return nodes
}

type TextChild = string | number
const isText = (child: unknown): child is TextChild => typeof child === 'string' || typeof child === 'number'
const needsBreaks = (child: unknown): boolean =>
  typeof child === 'string' ? hasThai(child) : Array.isArray(child) && child.some(needsBreaks)

// Adjacent text children in one inline span, so that in a flex or grid container they stay one item, as the
// plain text was, instead of becoming one item per word.
const textRun = (texts: TextChild[], key: string): ReactNode =>
  jsx('span', { children: texts.flatMap((t, i) => (typeof t === 'string' && hasThai(t) ? broken(t, `${i}`) : [t])) }, key)

function breakChildren(children: unknown): unknown {
  if (typeof children === 'string') return hasThai(children) ? textRun([children], 'thai') : children
  if (!Array.isArray(children) || !children.some(needsBreaks)) return children
  const out: unknown[] = []
  let texts: TextChild[] = []
  const flush = () => {
    if (texts.some(needsBreaks)) out.push(textRun(texts, `thai:${out.length}`))
    else out.push(...texts)
    texts = []
  }
  for (const child of children) {
    if (isText(child)) {
      texts.push(child)
      continue
    }
    flush()
    out.push(breakChildren(child))
  }
  flush()
  return out
}

export function withThaiBreaks(type: unknown, props: unknown): unknown {
  if (!wrapsText(type) || typeof props !== 'object' || props === null) return props
  const { children } = props as { children?: unknown }
  return needsBreaks(children) ? { ...props, children: breakChildren(children) } : props
}
