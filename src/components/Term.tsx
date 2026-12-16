import { useEffect, useId, useRef, type ReactNode } from 'react'
import { GLOSSARY, glossSegments, type TermId } from '../content/th/glossary'

const GAP = 6 // px between the term and its explanation
const EDGE = 8 // px kept free at the viewport's edges
const WIDTH = 320

// A technical term the learner can open: click, tap or Enter shows a short Thai explanation; Esc, a click outside
// or another term closes it. A native popover, so it sits above the sticky transport and needs no hover. Space
// and the arrow keys stay with the player, as they do on every other button.
export function Term({ id, children }: { id: TermId; children?: ReactNode }) {
  const entry = GLOSSARY[id]
  const popoverId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = popover.current
    if (!el) return
    // Placed in page coordinates under the term (above it if there is no room below), clamped to the viewport.
    const place = () => {
      const anchor = button.current?.getBoundingClientRect()
      if (!anchor) return
      const width = Math.min(WIDTH, window.innerWidth - 2 * EDGE)
      el.style.width = `${width}px` // before measuring the height, which depends on it
      const left = Math.min(Math.max(anchor.left, EDGE), window.innerWidth - width - EDGE)
      const below = anchor.bottom + GAP
      const above = anchor.top - GAP - el.offsetHeight
      const top = below + el.offsetHeight > window.innerHeight - EDGE && above >= EDGE ? above : below
      el.style.left = `${left + window.scrollX}px`
      el.style.top = `${top + window.scrollY}px`
    }
    const onToggle = (e: Event) => {
      if ((e as ToggleEvent).newState === 'open') place()
    }
    el.addEventListener('toggle', onToggle)
    return () => el.removeEventListener('toggle', onToggle)
  }, [])

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={popoverId}
        data-term-id={id}
        className="cursor-pointer rounded-sm underline decoration-accent decoration-dotted decoration-[1.5px] underline-offset-[5px] hover:bg-accent-soft"
      >
        {children ?? entry.term}
      </button>
      <span
        ref={popover}
        id={popoverId}
        popover="auto"
        role="note"
        data-testid="term-explanation"
        className="absolute inset-auto m-0 rounded-md border border-line bg-white px-3.5 py-2.5 text-left text-[14px] leading-[1.65] font-normal text-ink shadow-[0_6px_24px_rgba(20,33,61,0.16)]"
      >
        <span className="block font-semibold">
          {entry.term}
          {'full' in entry && <span className="font-normal text-mute"> · {entry.full}</span>}
        </span>
        <span className="block">{entry.text}</span>
      </span>
    </>
  )
}

// Running text with the first appearance of each glossary term made openable. Pass the paragraphs that are read
// together, so a term links once across all of them.
export function glossed(texts: readonly string[]): ReactNode[] {
  return glossSegments(texts).map((segments) =>
    segments.map((s, i) => (typeof s === 'string' ? s : <Term key={i} id={s.termId}>{s.text}</Term>)),
  )
}
