import type { StepPayload } from '../engine/types'
import { AgentJudgeScene, AgentThinkScene, ContextScene, ProductTableScene, ToolCallScene } from './AgentScenes'
import { AnswerScene } from './AnswerScene'
import { ChunkingScene } from './ChunkingScene'
import { DocumentScene } from './DocumentScene'
import { DocumentsScene } from './DocumentsScene'
import { FusionScene } from './FusionScene'
import { GraphBuildScene, GraphCommunitiesScene, GraphContextScene, GraphWalkScene, ReportMapScene, ReportReduceScene } from './GraphScenes'
import { PromptScene } from './PromptScene'
import { RankingScene } from './RankingScene'
import { RewriteScene } from './RewriteScene'
import { StripsScene } from './StripsScene'
import { TokensScene } from './TokensScene'
import { TriadScene } from './TriadScene'
import { TriggerScene } from './TriggerScene'
import { WebSearchScene } from './WebSearchScene'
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
    case 'tokens':
      return <TokensScene payload={payload} animate={animate} speed={speed} />
    case 'ranking':
      return <RankingScene payload={payload} animate={animate} speed={speed} />
    case 'fusion':
      return <FusionScene payload={payload} animate={animate} speed={speed} />
    case 'prompt':
      return <PromptScene payload={payload} animate={animate} speed={speed} />
    case 'answer':
      return <AnswerScene payload={payload} animate={animate} speed={speed} />
    case 'trigger':
      return <TriggerScene payload={payload} animate={animate} speed={speed} />
    case 'strips':
      return <StripsScene payload={payload} animate={animate} speed={speed} />
    case 'rewrite':
      return <RewriteScene payload={payload} animate={animate} speed={speed} />
    case 'web-search':
      return <WebSearchScene payload={payload} animate={animate} speed={speed} />
    case 'product-table':
      return <ProductTableScene payload={payload} animate={animate} speed={speed} />
    case 'agent-think':
      return <AgentThinkScene payload={payload} animate={animate} speed={speed} />
    case 'tool-call':
      return <ToolCallScene payload={payload} animate={animate} speed={speed} />
    case 'context':
      return <ContextScene payload={payload} animate={animate} speed={speed} />
    case 'agent-judge':
      return <AgentJudgeScene payload={payload} animate={animate} speed={speed} />
    case 'graph-build':
      return <GraphBuildScene payload={payload} animate={animate} speed={speed} />
    case 'graph-communities':
      return <GraphCommunitiesScene payload={payload} animate={animate} speed={speed} />
    case 'graph-walk':
      return <GraphWalkScene payload={payload} animate={animate} speed={speed} />
    case 'graph-context':
      return <GraphContextScene payload={payload} animate={animate} speed={speed} />
    case 'report-map':
      return <ReportMapScene payload={payload} animate={animate} speed={speed} />
    case 'report-reduce':
      return <ReportReduceScene payload={payload} animate={animate} speed={speed} />
    case 'triad':
      return <TriadScene payload={payload} animate={animate} speed={speed} />
  }
}
