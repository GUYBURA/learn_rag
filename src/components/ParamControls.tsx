import { useId } from 'react'

// Controls for a pipeline's params. Each change reruns the pipeline; the player keeps the step when it still exists.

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
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="float-left mr-1 text-[14px] font-semibold">{label}</legend>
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
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-2.5">
      <label htmlFor={id} className="text-[14px] font-semibold">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-32 accent-accent sm:w-40"
      />
      <output htmlFor={id} className="w-4 text-[15px] font-semibold tabular-nums">
        {value}
      </output>
    </div>
  )
}
