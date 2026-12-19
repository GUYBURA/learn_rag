import { LayoutGroup } from 'motion/react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { QUESTION_LABELS } from '../content/th/questions'
import { shareText } from '../content/th/triad'
import { fixtures } from '../data/fixtures'
import type { PipelineId } from '../data/types'
import type { PayloadOf, Trace } from '../engine/types'
import { agentic } from '../pipelines/agentic'
import { corrective } from '../pipelines/corrective'
import { graph } from '../pipelines/graph'
import { hybrid } from '../pipelines/hybrid'
import { naive } from '../pipelines/naive'
import { triadLegs } from '../retrieval/triad'
import { formatScore } from '../scenes/motion'
import { SceneView } from '../scenes/SceneView'
import { readQuestion, useUrlState } from './PipelinePage'

// Every pipeline at its default params, so a comparison always shows what its own page opens with.
const RUNS: Record<PipelineId, { label: string; run: (q: string) => Trace }> = {
  naive: { label: 'Naive', run: (q) => naive.run(q, naive.defaultParams, fixtures) },
  hybrid: { label: 'Hybrid', run: (q) => hybrid.run(q, hybrid.defaultParams, fixtures) },
  corrective: { label: 'Corrective', run: (q) => corrective.run(q, corrective.defaultParams, fixtures) },
  agentic: { label: 'Agentic', run: (q) => agentic.run(q, agentic.defaultParams, fixtures) },
  graph: { label: 'Graph', run: (q) => graph.run(q, graph.defaultParams, fixtures) },
}
const IDS = Object.keys(RUNS) as PipelineId[]
const QUESTIONS = [...fixtures.questions.values()]
const isPipeline = (s: string | null): s is PipelineId => IDS.includes(s as PipelineId)

// ?q=&a=&b=. Anything missing or invalid falls back to a default.
function readState(params: URLSearchParams): { q: string; a: PipelineId; b: PipelineId } {
  const a = params.get('a')
  const b = params.get('b')
  return { q: readQuestion(params), a: isPipeline(a) ? a : 'naive', b: isPipeline(b) ? b : 'graph' }
}

function payload<K extends 'answer' | 'triad'>(trace: Trace, kind: K): PayloadOf<K> {
  const step = trace.steps.find((s) => s.payload.kind === kind)
  if (!step) throw new Error(`${trace.pipeline} has no ${kind} step`)
  return step.payload as PayloadOf<K>
}

// What the LLM was given: the prompt, or for Graph global search the partial answers it reduced.
function context(trace: Trace) {
  const last = trace.steps.findLast((s) => s.payload.kind === 'prompt' || s.payload.kind === 'report-reduce')
  if (!last) throw new Error(`${trace.pipeline} has no context step`)
  return last.payload
}

function Side({ id, q, onPick, side }: { id: PipelineId; q: string; onPick: (id: PipelineId) => void; side: 'a' | 'b' }) {
  const trace = useMemo(() => RUNS[id].run(q), [id, q])
  const answer = payload(trace, 'answer')
  const triad = payload(trace, 'triad')
  const legs = triadLegs(triad)
  return (
    <LayoutGroup id={`compare-${side}`}>
      <section aria-label={`ฝั่ง ${RUNS[id].label}`} data-testid={`side-${side}`} className="min-w-0 space-y-4">
        <nav aria-label={`เลือก pipeline ฝั่ง ${side.toUpperCase()}`}>
          <ul className="flex flex-wrap gap-1">
            {IDS.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => onPick(p)}
                  aria-pressed={p === id}
                  className="rounded-full border border-[#c3c9d4] px-3 py-0.5 text-[14px] text-ink hover:bg-faint aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
                >
                  {RUNS[p].label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-[15px] font-semibold" data-testid="calls">
          LLM {answer.llmCalls} ครั้ง
        </p>
        <div>
          <h2 className="mb-2 text-[17px] font-semibold">context ที่ส่งให้ LLM</h2>
          <SceneView payload={context(trace)} animate={false} />
        </div>
        <div>
          <h2 className="mb-2 text-[17px] font-semibold">คำตอบ</h2>
          <SceneView payload={answer} animate={false} />
        </div>
        <div>
          <h2 className="mb-1 text-[17px] font-semibold">คะแนน RAG Triad</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 text-[15px] tabular-nums" data-testid="triad-scores">
            <dt>1. ค้นมาตรงเรื่อง <span className="text-[13px] text-mute">context relevance</span></dt>
            <dd>{shareText(legs.context)}</dd>
            <dt>2. คำตอบมีหลักฐาน <span className="text-[13px] text-mute">groundedness</span></dt>
            <dd>{shareText(legs.grounded)}</dd>
            <dt>3. ตอบตรงคำถาม <span className="text-[13px] text-mute">answer relevance</span></dt>
            <dd>{formatScore(legs.answer)}</dd>
            <dt className="text-mute">ข้อมูลที่คำตอบที่ครบต้องใช้</dt>
            <dd className="text-mute">
              {triad.evidence.found} จาก {triad.evidence.total} ชิ้น
            </dd>
          </dl>
          <p className="mt-1 text-[13px] text-mute">คนให้คะแนนคือ reranker ไม่ใช่ LLM ดูว่าแต่ละคะแนนมาจากไหนได้ในขั้น RAG Triad</p>
          <Link to={`/rag/${id}?q=${q}&step=triad`} className="text-[14px] text-accent underline">
            <span>เปิดขั้น RAG Triad ของ {RUNS[id].label}</span>
          </Link>
        </div>
        <Link to={`/rag/${id}?q=${q}&step=generate`} className="text-[14px] text-accent underline">
          <span>เปิดทีละขั้นของ {RUNS[id].label}</span>
        </Link>
      </section>
    </LayoutGroup>
  )
}

export function ComparePage() {
  const [{ q, a, b }, update] = useUrlState(readState)
  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-5 sm:px-7">
      <header className="space-y-3">
        <h1 className="text-[19px] font-semibold">เทียบ pipeline</h1>
        <fieldset>
          <legend className="text-[13px] font-semibold text-query">คำถาม</legend>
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
        <p className="max-w-[56rem] text-[20px] leading-[1.6] font-medium" data-testid="question">
          {fixtures.questions.get(q as never)?.text}
        </p>
        <p className="text-[14px] text-mute">แต่ละฝั่งใช้ค่าเริ่มต้นของ pipeline นั้น (Naive: chunk {naive.defaultParams.chunkSize}, top-k {naive.defaultParams.topK}) ปรับค่าได้ในหน้าของแต่ละ pipeline</p>
      </header>
      <div className="grid gap-8 lg:grid-cols-2">
        <Side id={a} q={q} side="a" onPick={(id) => update({ a: id })} />
        <Side id={b} q={q} side="b" onPick={(id) => update({ b: id })} />
      </div>
    </main>
  )
}
