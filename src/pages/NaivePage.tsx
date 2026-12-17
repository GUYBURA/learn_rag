import { useMemo } from 'react'
import { ChoiceControl, RangeControl } from '../components/ParamControls'
import { naiveContent } from '../content/th/naive'
import { fixtures } from '../data/fixtures'
import { CHUNK_SIZES, type ChunkSize } from '../data/types'
import { isTopK, naive, TOP_K_RANGE } from '../pipelines/naive'
import { PipelinePage, readQuestion, useUrlState } from './PipelinePage'

// ?q=&step=&chunkSize=&topK=. Anything missing or invalid falls back to a default.
function readState(params: URLSearchParams): { q: string; chunkSize: ChunkSize; topK: number } {
  const size = params.get('chunkSize') as ChunkSize
  const k = Number(params.get('topK'))
  return {
    q: readQuestion(params),
    chunkSize: CHUNK_SIZES.includes(size) ? size : naive.defaultParams.chunkSize,
    topK: isTopK(k) ? k : naive.defaultParams.topK,
  }
}

export function NaivePage() {
  const [{ q, chunkSize, topK }, update] = useUrlState(readState)
  const trace = useMemo(() => naive.run(q, { chunkSize, topK }, fixtures), [q, chunkSize, topK])

  return (
    <PipelinePage
      pipeline="naive"
      title="Naive RAG"
      flow={naive.flow}
      trace={trace}
      content={naiveContent}
      q={q}
      onQuestion={(next) => update({ q: next })}
      controls={
        <>
          <ChoiceControl
            label="chunk size"
            value={chunkSize}
            options={CHUNK_SIZES.map((size) => ({ value: size, label: size, hint: `${fixtures.chunkParams[size].size}` }))}
            onChange={(size) => update({ chunkSize: size })}
          />
          <RangeControl label="top-k" value={topK} min={TOP_K_RANGE.min} max={TOP_K_RANGE.max} onChange={(k) => update({ topK: k })} />
        </>
      }
    />
  )
}
