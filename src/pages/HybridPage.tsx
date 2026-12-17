import { useMemo } from 'react'
import { ChoiceControl, RangeControl } from '../components/ParamControls'
import { hybridContent } from '../content/th/hybrid'
import { fixtures } from '../data/fixtures'
import { CONTEXT_CHUNKS } from '../pipelines/generate'
import { CHUNK_SIZE, hybrid, isPerRetriever, isRrfK, PER_RETRIEVER_RANGE, RRF_K_RANGE } from '../pipelines/hybrid'
import { PipelinePage, readQuestion, useUrlState } from './PipelinePage'

type Rerank = 'on' | 'off'
const RERANK: readonly Rerank[] = ['off', 'on']

// ?q=&step=&perRetriever=&rrfK=&rerank=. Anything missing or invalid falls back to a default.
function readState(params: URLSearchParams): { q: string; perRetriever: number; rrfK: number; rerank: Rerank } {
  const n = Number(params.get('perRetriever'))
  const k = Number(params.get('rrfK'))
  const rerank = params.get('rerank') as Rerank
  const d = hybrid.defaultParams
  return {
    q: readQuestion(params),
    perRetriever: isPerRetriever(n) ? n : d.perRetriever,
    rrfK: isRrfK(k) ? k : d.rrfK,
    rerank: RERANK.includes(rerank) ? rerank : d.rerank ? 'on' : 'off',
  }
}

export function HybridPage() {
  const [{ q, perRetriever, rrfK, rerank }, update] = useUrlState(readState)
  const trace = useMemo(() => hybrid.run(q, { perRetriever, rrfK, rerank: rerank === 'on' }, fixtures), [q, perRetriever, rrfK, rerank])

  return (
    <PipelinePage
      pipeline="hybrid"
      title="Hybrid RAG"
      flow={hybrid.flow}
      trace={trace}
      content={hybridContent}
      q={q}
      onQuestion={(next) => update({ q: next })}
      controls={
        <>
          <RangeControl
            label="top-n ต่อ retriever"
            value={perRetriever}
            min={PER_RETRIEVER_RANGE.min}
            max={PER_RETRIEVER_RANGE.max}
            onChange={(n) => update({ perRetriever: n })}
          />
          <RangeControl label="RRF k" value={rrfK} min={RRF_K_RANGE.min} max={RRF_K_RANGE.max} onChange={(k) => update({ rrfK: k })} />
          <ChoiceControl
            label="rerank"
            value={rerank}
            options={[
              { value: 'off', label: 'ปิด' },
              { value: 'on', label: 'เปิด' },
            ]}
            onChange={(value) => update({ rerank: value })}
          />
          <p className="text-[14px] text-mute" data-testid="fixed-params">
            chunk size {CHUNK_SIZE} (ล็อกไว้) · ส่งให้ LLM {CONTEXT_CHUNKS} chunks เท่ากับ top-k เริ่มต้นของ Naive
          </p>
        </>
      }
    />
  )
}
