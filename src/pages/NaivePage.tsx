import { LayoutGroup } from 'motion/react'
import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { ProvenanceBadge, TypeIcon } from '../components/badges'
import { ExplainPanel } from '../components/ExplainPanel'
import { FlowMap } from '../components/FlowMap'
import { ChoiceControl, RangeControl } from '../components/ParamControls'
import { Transport } from '../components/Transport'
import { usePlayer } from '../components/usePlayer'
import { naiveContent } from '../content/th/naive'
import { QUESTION_LABELS } from '../content/th/questions'
import { fixtures } from '../data/fixtures'
import { CHUNK_SIZES, type ChunkSize } from '../data/types'
import { isTopK, naive, TOP_K_RANGE, type NaiveParams, type NaiveStepId } from '../pipelines/naive'
import { SceneView } from '../scenes/SceneView'

const QUESTIONS = [...fixtures.questions.values()]
const DEFAULT_QUESTION = QUESTIONS[0]?.id ?? 'battery'

// The URL holds the whole state: ?q=&step=&chunkSize=&topK=. Anything missing or invalid falls back to a default.
function readState(params: URLSearchParams): { q: string; chunkSize: ChunkSize; topK: number } {
  const q = params.get('q') ?? ''
  const size = params.get('chunkSize') as ChunkSize
  const k = Number(params.get('topK'))
  return {
    q: fixtures.questions.has(q as never) ? q : DEFAULT_QUESTION,
    chunkSize: CHUNK_SIZES.includes(size) ? size : naive.defaultParams.chunkSize,
    topK: isTopK(k) ? k : naive.defaultParams.topK,
  }
}

export function NaivePage() {
  const [params, setParams] = useSearchParams()
  const { q, chunkSize, topK } = readState(params)
  const trace = useMemo(() => naive.run(q, { chunkSize, topK }, fixtures), [q, chunkSize, topK])
  const { state, dispatch, step } = usePlayer(trace.steps)
  const content = naiveContent[step.id as NaiveStepId]
  const question = fixtures.questions.get(q as never)

  const update = (patch: Partial<{ q: string } & NaiveParams>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [key, value] of Object.entries(patch)) next.set(key, String(value))
        return next
      },
      { replace: true },
    )

  // Write the defaults into the URL so a copied link always reproduces this exact picture.
  useEffect(() => {
    if (params.get('q') !== q || params.get('chunkSize') !== chunkSize || params.get('topK') !== String(topK)) {
      update({ q, chunkSize, topK })
    }
  })

  return (
    <LayoutGroup id="naive">
      <div className="flex min-h-screen flex-col">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line px-4 pt-3 sm:px-7">
          <h1 className="pb-2 text-[19px] font-semibold">Naive RAG</h1>
          <FlowMap flow={naive.flow} current={step.nodeId} onSelect={(nodeId) => dispatch({ type: 'jump', stepId: nodeId })} />
        </header>

        <main className="mx-auto w-full max-w-[1240px] flex-1 space-y-5 px-4 py-5 sm:px-7">
          <section aria-labelledby="question-heading" className="space-y-3">
            <fieldset>
              <legend id="question-heading" className="flex items-center gap-1.5 text-[13px] font-semibold text-query">
                <TypeIcon type="query" />
                คำถาม
              </legend>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {QUESTIONS.map((item) => (
                  <label
                    key={item.id}
                    className="cursor-pointer rounded-full border border-[#c3c9d4] px-3 py-0.5 text-[14px] has-checked:border-query has-checked:bg-[#fff1e8] has-checked:text-query has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
                  >
                    <input type="radio" name="question" value={item.id} checked={item.id === q} onChange={() => update({ q: item.id })} className="sr-only" />
                    {QUESTION_LABELS[item.id] ?? item.id}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="max-w-[56rem] text-[20px] leading-[1.6] font-medium sm:text-[22px]" data-testid="question">
              {question?.text}
            </p>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-md bg-faint px-3 py-2" role="group" aria-label="ปรับค่า">
              <ChoiceControl
                label="chunk size"
                value={chunkSize}
                options={CHUNK_SIZES.map((size) => ({ value: size, label: size, hint: `${fixtures.chunkParams[size].size}` }))}
                onChange={(size) => update({ chunkSize: size })}
              />
              <RangeControl label="top-k" value={topK} min={TOP_K_RANGE.min} max={TOP_K_RANGE.max} onChange={(k) => update({ topK: k })} />
            </div>
          </section>

          <section aria-labelledby="scene-heading" data-testid="scene" className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="scene-heading" className="text-[17px] font-semibold">
                {state.index + 1}. {content.title}
              </h2>
              <ProvenanceBadge provenance={step.provenance} />
            </div>
            <SceneView key={step.id} payload={step.payload} animate={state.animate} speed={state.speed} />
          </section>

          <ExplainPanel what={content.what} why={content.why} {...content.io(step.payload)} />
        </main>

        <footer className="sticky bottom-0 z-20 border-t border-line bg-white px-4 py-3 sm:px-7">
          <Transport state={state} dispatch={dispatch} label={content.title} />
        </footer>
      </div>
    </LayoutGroup>
  )
}
