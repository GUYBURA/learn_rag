import type { StepPayload } from '../engine/types'
import { AnswerScene } from './AnswerScene'
import { ChunkingScene } from './ChunkingScene'
import { DocumentScene } from './DocumentScene'
import { DocumentsScene } from './DocumentsScene'
import { PromptScene } from './PromptScene'
import { RankingScene } from './RankingScene'
import { VectorMapScene } from './VectorMapScene'
import { VectorStoreScene } from './VectorStoreScene'

type Props = { payload: StepPayload; animate: boolean; speed?: number }

// One scene per payload kind. A scene sees only its payload, never the pipeline it belongs to.
export function SceneView({ payload, animate, speed = 1 }: Props) {
  switch (payload.kind) {
    case 'document':
      return <DocumentScene payload={payload} animate={animate} />
    case 'documents':
      return <DocumentsScene payload={payload} animate={animate} speed={speed} />
    case 'chunking':
      return <ChunkingScene payload={payload} animate={animate} speed={speed} />
    case 'vector-map':
      return <VectorMapScene payload={payload} animate={animate} speed={speed} />
    case 'vector-store':
      return <VectorStoreScene payload={payload} animate={animate} speed={speed} />
    case 'ranking':
      return <RankingScene payload={payload} animate={animate} speed={speed} />
    case 'prompt':
      return <PromptScene payload={payload} animate={animate} speed={speed} />
    case 'answer':
      return <AnswerScene payload={payload} animate={animate} speed={speed} />
  }
}
