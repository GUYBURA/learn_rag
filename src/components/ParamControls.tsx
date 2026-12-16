import { useId } from 'react'
import { glossed } from './Term'

// Controls for a pipeline's params. Each change reruns the pipeline; the player keeps the step when it still exists.
// A technical term in a label (top-k, RRF, rerank, chunk) opens its explanation. The control is named with
// aria-label, because the visible label also holds that explanation while it is open.

type Option<V extends string> = { value: V; label: string; hint?: string }

export function ChoiceControl<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: V
  options: readonly Option<V>[]
  onChange: (value: V) => void
}) {
  const name = useId()
  return (
    <fieldset className="flex flex-wrap items-center gap-2" aria-label={label}>
      <legend className="float-left mr-1 text-[14px] font-semibold">{glossed([label])}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label
            key={o.value}
            className="cursor-pointer rounded-full border border-[#c3c9d4] px-3 py-0.5 text-[14px] has-checked:border-accent has-checked:bg-accent has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
            {o.hint && <span className="ml-1 opacity-80">{o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function RangeControl({
  label,
  value,
  min,
  max,
  onChange,
  format = String,
}: {
  label: string
  value: number // an integer step; `format` shows it, e.g. hundredths as 0.15
  min: number
  max: number
  onChange: (value: number) => void
  format?: (value: number) => string
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-2.5">
      <span className="text-[14px] font-semibold">{glossed([label])}</span>
      <input
        id={id}
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-32 accent-accent sm:w-40"
      />
      <output htmlFor={id} className="text-[15px] font-semibold tabular-nums" style={{ minWidth: `${format(max).length}ch` }}>
        {format(value)}
      </output>
    </div>
  )
}
