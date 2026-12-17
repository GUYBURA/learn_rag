import { useMemo } from 'react'
import { ChoiceControl } from '../components/ParamControls'
import { graphContent, graphGlobalContent } from '../content/th/graph'
import { LEVEL_NAMES } from '../content/th/levels'
import { fixtures } from '../data/fixtures'
import { CHUNK_SIZE, graph, LEVELS, MODES, type Level, type Mode } from '../pipelines/graph'
import { PipelinePage, readQuestion, useUrlState } from './PipelinePage'

// ?q=&step=&mode=&level=. Anything missing or invalid falls back to a default.
function readState(params: URLSearchParams): { q: string; mode: Mode; level: Level } {
  const mode = params.get('mode') as Mode
  const level = Number(params.get('level') ?? NaN) as Level
  const d = graph.defaultParams
  return { q: readQuestion(params), mode: MODES.includes(mode) ? mode : d.mode, level: LEVELS.includes(level) ? level : d.level }
}

export function GraphPage() {
  const [{ q, mode, level }, update] = useUrlState(readState)
  const trace = useMemo(() => graph.run(q, { mode, level }, fixtures), [q, mode, level])

  return (
    <PipelinePage
      pipeline="graph"
      title="Graph RAG"
      flow={graph.flow}
      trace={trace}
      content={mode === 'global' ? graphGlobalContent : graphContent}
      q={q}
      onQuestion={(next) => update({ q: next })}
      controls={
        <>
          <ChoiceControl
            label="search"
            value={mode}
            options={MODES.map((m) => ({ value: m, label: `${m} search` }))}
            onChange={(m) => update({ mode: m })}
          />
          <ChoiceControl
            label="community level"
            value={String(level)}
            options={LEVELS.map((l) => ({ value: String(l), label: LEVEL_NAMES[l], hint: `${fixtures.graph.levels[l]?.communities.length ?? 0} communities` }))}
            onChange={(l) => update({ level: Number(l) as Level })}
          />
          <p className="text-[14px] text-mute" data-testid="fixed-params">
            chunk size {CHUNK_SIZE} (ล็อกไว้)
          </p>
        </>
      }
    />
  )
}
