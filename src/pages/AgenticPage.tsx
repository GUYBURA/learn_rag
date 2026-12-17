import { useMemo } from 'react'
import { RangeControl } from '../components/ParamControls'
import { agenticContent } from '../content/th/agentic'
import { fixtures } from '../data/fixtures'
import { agentic, CHUNK_SIZE, isIterations, ITERATIONS_RANGE, SEARCH_K } from '../pipelines/agentic'
import { PipelinePage, readQuestion, useUrlState } from './PipelinePage'

// ?q=&step=&maxIter=. Anything missing or invalid falls back to a default.
function readState(params: URLSearchParams): { q: string; maxIter: number } {
  const n = Number(params.get('maxIter'))
  return { q: readQuestion(params), maxIter: isIterations(n) ? n : agentic.defaultParams.maxIterations }
}

export function AgenticPage() {
  const [{ q, maxIter }, update] = useUrlState(readState)
  const trace = useMemo(() => agentic.run(q, { maxIterations: maxIter }, fixtures), [q, maxIter])

  return (
    <PipelinePage
      pipeline="agentic"
      title="Agentic RAG"
      flow={agentic.flow}
      trace={trace}
      content={agenticContent}
      q={q}
      onQuestion={(next) => update({ q: next })}
      rounds={maxIter}
      controls={
        <>
          <RangeControl label="max iterations" value={maxIter} min={ITERATIONS_RANGE.min} max={ITERATIONS_RANGE.max} onChange={(n) => update({ maxIter: n })} />
          <p className="text-[14px] text-mute" data-testid="fixed-params">
            chunk size {CHUNK_SIZE} (ล็อกไว้) · search_docs ได้ครั้งละ {SEARCH_K} chunks
          </p>
        </>
      }
    />
  )
}
