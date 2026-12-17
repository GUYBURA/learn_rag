import { LayoutGroup } from 'motion/react'
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ProvenanceBadge, TypeIcon } from '../components/badges'
import { ExplainPanel } from '../components/ExplainPanel'
import { FlowMap } from '../components/FlowMap'
import { Transport } from '../components/Transport'
import { usePlayer } from '../components/usePlayer'
import type { Explanation } from '../content/th/explain'
import { QUESTION_LABELS } from '../content/th/questions'
import { fixtures } from '../data/fixtures'
import { stepForNode, stepForRound } from '../engine/player'
import type { FlowGraph, PipelineId, Step, Trace } from '../engine/types'
import { SceneView } from '../scenes/SceneView'

const QUESTIONS = [...fixtures.questions.values()]
export const DEFAULT_QUESTION = QUESTIONS[0]?.id ?? 'battery'
export const readQuestion = (params: URLSearchParams) => {
  const q = params.get('q') ?? ''
  return fixtures.questions.has(q as never) ? q : DEFAULT_QUESTION
}

// The pipelines built so far, in course order. The switcher keeps the question and, where it exists, the step.
const PAGES: readonly { id: PipelineId; label: string }[] = [
  { id: 'naive', label: 'Naive' },
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'corrective', label: 'Corrective' },
  { id: 'agentic', label: 'Agentic' },
  { id: 'graph', label: 'Graph' },
]

// Wide enough for the diagram to stand beside the scene. Narrower, it lies above the scene as a strip.
const WIDE = window.matchMedia('(min-width: 1100px)')
const useWide = () =>
  useSyncExternalStore(
    (onChange) => {
      WIDE.addEventListener('change', onChange)
      return () => WIDE.removeEventListener('change', onChange)
    },
    () => WIDE.matches,
  )

type UrlValue = string | number

// The URL holds the whole state. `read` turns the params into valid state, falling back to defaults; the defaults
// are written back so a copied link always reproduces the exact picture.
// Both read the live URL, not this render's params: a control changed before the write-back effect runs has already
// replaced the URL, and a write-back from the older render would put the old value back.
export function useUrlState<S extends Record<string, UrlValue>>(read: (params: URLSearchParams) => S) {
  const [params, setParams] = useSearchParams()
  const state = read(params)
  const update = (patch: Partial<S>) =>
    setParams(
      () => {
        const next = new URLSearchParams(window.location.search)
        for (const [key, value] of Object.entries(patch)) next.set(key, String(value))
        return next
      },
      { replace: true },
    )
  const stale = Object.entries(state).some(([key, value]) => params.get(key) !== String(value))
  useEffect(() => {
    if (stale) update(read(new URLSearchParams(window.location.search)))
  })
  return [state, update] as const
}

type Props = {
  pipeline: PipelineId
  title: string
  flow: FlowGraph
  trace: Trace
  content: Readonly<Record<string, Explanation>>
  q: string
  onQuestion: (q: string) => void
  controls: ReactNode
  rounds?: number // the most rounds a looping pipeline may run (its max iterations)
}

export function PipelinePage({ pipeline, title, flow, trace, content: byStep, q, onQuestion, controls, rounds }: Props) {
  const { state, dispatch, step } = usePlayer(trace.steps)
  const content = byStep[step.id]
  if (!content) throw new Error(`no explanation for step ${step.id}`)
  const question = fixtures.questions.get(q as never)
  const wide = useWide()
  const scene = useRef<HTMLElement>(null)
  // Bring the scene to the learner when it starts off screen or too low to read.
  const showScene = () => {
    const top = scene.current?.getBoundingClientRect().top
    if (top !== undefined && (top < 0 || top > window.innerHeight * 0.55)) scene.current?.scrollIntoView()
  }
  const open = (target: Step | undefined) => {
    if (!target) return
    dispatch({ type: 'jump', stepId: target.id })
    showScene()
  }
  const ran = Math.max(0, ...trace.steps.map((s) => s.iteration ?? 0))
  const flowMap = (
    <FlowMap
      flow={flow}
      vertical={wide}
      current={step.nodeId}
      reached={new Set(trace.steps.map((s) => s.nodeId))}
      onSelect={(nodeId) => open(stepForNode(trace.steps, state.index, nodeId))}
      rounds={
        rounds === undefined
          ? undefined
          : {
              ran,
              budget: rounds,
              current: step.iteration ?? null,
              onSelect: (n) => open(stepForRound(trace.steps, state.index, n)),
            }
      }
    />
  )

  return (
    <LayoutGroup id={pipeline}>
      <div className="flex min-h-screen flex-col">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line px-4 pt-3 sm:px-7">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 pb-2">
            <h1 className="text-[19px] font-semibold">{title}</h1>
            <nav aria-label="เลือก pipeline">
              <ul className="flex flex-wrap gap-1">
                {PAGES.map((page) => (
                  <li key={page.id}>
                    <Link
                      to={{ pathname: `/rag/${page.id}`, search: `?q=${q}&step=${step.id}` }}
                      aria-current={page.id === pipeline ? 'page' : undefined}
                      className="rounded-full border border-[#c3c9d4] px-3 py-0.5 text-[14px] text-ink hover:bg-faint aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-white"
                    >
                      {page.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    to={{ pathname: '/rag/compare', search: `?q=${q}&a=${pipeline}` }}
                    className="rounded-full border border-dashed border-[#c3c9d4] px-3 py-0.5 text-[14px] text-ink hover:bg-faint"
                  >
                    <span>เทียบ</span>
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
          {!wide && flowMap}
        </header>

        <div className="flex flex-1">
        {wide && <aside className="sticky top-0 flex h-[calc(100dvh-4.25rem)] w-[304px] shrink-0 flex-col border-r border-line">{flowMap}</aside>}
        <main className="mx-auto w-full min-w-0 max-w-[1240px] flex-1 space-y-5 px-4 py-5 sm:px-7">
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
                    <input type="radio" name="question" value={item.id} checked={item.id === q} onChange={() => onQuestion(item.id)} className="sr-only" />
                    {QUESTION_LABELS[item.id] ?? item.id}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="max-w-[56rem] text-[20px] leading-[1.6] font-medium sm:text-[22px]" data-testid="question">
              {question?.text}
            </p>
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-md bg-faint px-3 py-2" role="group" aria-label="ปรับค่า">
              {controls}
            </div>
          </section>

          {/* clip, not hidden: a chunk travelling in by layoutId must not widen the page, and clip keeps no scroll box */}
          <section ref={scene} aria-labelledby="scene-heading" data-testid="scene" className="min-w-0 scroll-mt-3 overflow-x-clip">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="scene-heading" className="text-[17px] font-semibold">
                {state.index + 1}. {content.title}
              </h2>
              <ProvenanceBadge provenance={step.provenance} />
            </div>
            <SceneView key={step.id} payload={step.payload} animate={state.animate} speed={state.speed} />
          </section>

          <ExplainPanel key={step.id} what={content.what} why={content.why} {...content.io(step.payload)} />
        </main>
        </div>

        <footer className="sticky bottom-0 z-20 border-t border-line bg-white px-4 py-3 sm:px-7">
          <Transport state={state} dispatch={dispatch} label={content.title} />
        </footer>
      </div>
    </LayoutGroup>
  )
}
