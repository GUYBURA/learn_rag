import { useEffect, type Dispatch } from 'react'
import { SPEEDS, type PlayerAction, type PlayerState } from '../engine/player'

type Props = {
  state: PlayerState
  dispatch: Dispatch<PlayerAction>
  label: string // human name of the current step, announced on every change
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  return target instanceof HTMLInputElement && target.type !== 'range'
}

export function Transport({ state, dispatch, label }: Props) {
  const total = state.steps.length
  const position = `ขั้นที่ ${state.index + 1} จาก ${total}`
  const playing = state.status === 'playing'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTextEntry(e.target)) return
      const onRange = e.target instanceof HTMLInputElement && e.target.type === 'range'
      if (e.key === ' ') {
        e.preventDefault() // also keeps a focused button from being clicked by the same key
        dispatch({ type: 'toggle' })
      } else if (!onRange && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault()
        dispatch({ type: e.key === 'ArrowRight' ? 'next' : 'prev' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

  const round = 'min-h-10 min-w-10 rounded-full border px-3 disabled:cursor-default disabled:opacity-40'
  const button = `${round} border-[#c3c9d4] bg-white text-ink hover:bg-faint`

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="ควบคุมการเล่น">
      <button type="button" className={button} onClick={() => dispatch({ type: 'prev' })} disabled={state.index === 0} aria-label="ขั้นก่อนหน้า">
        ←
      </button>
      <button
        type="button"
        className={`${round} min-w-16 border-accent bg-accent font-semibold text-white hover:bg-[#1c39b0]`}
        onClick={() => dispatch({ type: 'toggle' })}
        aria-label={playing ? 'หยุดชั่วคราว' : 'เล่น'}
      >
        {playing ? 'หยุด' : 'เล่น'}
      </button>
      <button type="button" className={button} onClick={() => dispatch({ type: 'next' })} disabled={state.index === total - 1} aria-label="ขั้นถัดไป">
        →
      </button>
      <input
        type="range"
        className="min-w-28 flex-1 accent-accent"
        min={0}
        max={total - 1}
        value={state.index}
        onChange={(e) => dispatch({ type: 'seek', index: Number(e.target.value) })}
        aria-label="เลื่อนไปยังขั้น"
        aria-valuetext={`${position}: ${label}`}
      />
      <span className="text-[15px] tabular-nums" aria-hidden="true">
        {state.index + 1} / {total}
      </span>
      <div className="flex gap-1" role="group" aria-label="ความเร็ว">
        {SPEEDS.map((speed) => (
          <button
            key={speed}
            type="button"
            className={`${state.speed === speed ? `${round} border-ink bg-ink text-white` : button} text-[14px]`}
            aria-pressed={state.speed === speed}
            onClick={() => dispatch({ type: 'speed', speed })}
          >
            {speed}x
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {`${position}: ${label}`}
      </p>
    </div>
  )
}
