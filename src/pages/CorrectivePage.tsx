import { useMemo } from 'react'
import { RangeControl } from '../components/ParamControls'
import { correctiveContent } from '../content/th/corrective'
import { fixtures } from '../data/fixtures'
import { CHUNK_SIZE, corrective, isThreshold, RETRIEVE_K, THRESHOLD_STEP } from '../pipelines/corrective'
import { PipelinePage, readQuestion, useUrlState } from './PipelinePage'

const STEPS = Math.round(1 / THRESHOLD_STEP) // the sliders move in whole steps: hundredths
const toStep = (t: number) => Math.round(t * STEPS)
const fromStep = (n: number) => n / STEPS
const show = (n: number) => fromStep(n).toFixed(2)

// ?q=&step=&lower=&upper=. Anything missing or invalid, including lower >= upper, falls back to the defaults.
function readState(params: URLSearchParams): { q: string; lower: number; upper: number } {
  const lower = Number(params.get('lower') || NaN)
  const upper = Number(params.get('upper') || NaN)
  const ok = isThreshold(lower) && isThreshold(upper) && lower < upper
  const d = corrective.defaultParams
  return { q: readQuestion(params), lower: ok ? lower : d.lower, upper: ok ? upper : d.upper }
}

export function CorrectivePage() {
  const [{ q, lower, upper }, update] = useUrlState(readState)
  const trace = useMemo(() => corrective.run(q, { lower, upper }, fixtures), [q, lower, upper])
  const [lo, hi] = [toStep(lower), toStep(upper)]

  return (
    <PipelinePage
      pipeline="corrective"
      title="Corrective RAG"
      flow={corrective.flow}
      trace={trace}
      content={correctiveContent}
      q={q}
      onQuestion={(next) => update({ q: next })}
      controls={
        <>
          {/* lower < upper always: a thumb dragged past the other stops one hundredth short of it */}
          <RangeControl label="lower" value={lo} min={0} max={STEPS} format={show} onChange={(n) => update({ lower: fromStep(Math.min(n, hi - 1)) })} />
          <RangeControl label="upper" value={hi} min={0} max={STEPS} format={show} onChange={(n) => update({ upper: fromStep(Math.max(n, lo + 1)) })} />
          <p className="text-[14px] text-mute" data-testid="fixed-params">
            chunk size {CHUNK_SIZE} (ล็อกไว้) · ค้นมา {RETRIEVE_K} chunks ให้ evaluator ตัดสิน
          </p>
        </>
      }
    />
  )
}
