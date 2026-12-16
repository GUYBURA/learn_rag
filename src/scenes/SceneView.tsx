import type { StepPayload } from '../engine/types'
import { DocumentScene } from './DocumentScene'

// One scene per payload kind. A scene sees only its payload, never the pipeline it belongs to.
export function SceneView({ payload, animate }: { payload: StepPayload; animate: boolean }) {
  switch (payload.kind) {
    case 'document':
      return <DocumentScene payload={payload} animate={animate} />
  }
}
