import { Transport } from '../components/Transport'
import { usePlayer } from '../components/usePlayer'
import { corpus } from '../data/source'
import type { Step } from '../engine/types'
import { SceneView } from '../scenes/SceneView'

// A placeholder trace that walks the hand-written corpus, one document per step. It carries no scores,
// so nothing here can be a fake number; it exists only to exercise the player until Phase 1.
const steps: readonly Step[] = [...corpus.documents.values()].map((doc) => ({
  id: `doc-${doc.id}`,
  nodeId: 'corpus',
  provenance: 'scripted',
  durationMs: 1500,
  payload: { kind: 'document', title: doc.title, text: doc.text },
}))

export function PlayerDemoPage() {
  const { state, dispatch, step } = usePlayer(steps)
  const label = step.payload.kind === 'document' ? step.payload.title : step.id

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 p-4">
      <header>
        <h1 className="text-2xl font-bold">ทดสอบตัวเล่น (Phase 0)</h1>
        <p className="text-sm text-slate-600">ไล่ดูเอกสารในคลังข้อมูลทีละฉบับ เพื่อทดสอบตัวเล่นเท่านั้น</p>
      </header>
      <section className="flex-1 rounded border border-slate-300 p-4" data-testid="scene" aria-label="ฉาก">
        <p className="mb-2 text-xs text-slate-600" data-testid="provenance">
          ที่มา: {step.provenance}
        </p>
        <SceneView key={step.id} payload={step.payload} animate={state.animate} />
      </section>
      <Transport state={state} dispatch={dispatch} label={label} />
    </main>
  )
}
