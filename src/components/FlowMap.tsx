import { useLayoutEffect, useRef } from 'react'
import type { FlowGraph, FlowNode } from '../engine/types'

type Props = {
  flow: FlowGraph
  current: string // node id of the current step
  reached: ReadonlySet<string> // node ids the current trace has a step for; the others are on a path not taken
  onSelect: (nodeId: string) => void
  vertical?: boolean // draw top to bottom, for the sidebar next to the scene
}

// One stretch of a group: a single stage, or stages that run side by side as lanes (BM25 and Dense; CRAG's refine
// and web search). A lane ends where its stages meet again.
export type Segment = { kind: 'node'; node: FlowNode } | { kind: 'lanes'; lanes: FlowNode[][] }

// A group's nodes in order, with parallel paths as lanes. Walks from the group's roots: one node at a time while
// the path is single, and lane by lane while it is split, until the lanes join.
export function flowSegments(flow: FlowGraph, group: string): Segment[] {
  const nodes = new Map(flow.nodes.filter((n) => n.group === group).map((n) => [n.id, n]))
  const parents = (id: string) => flow.edges.filter((e) => e.to === id && nodes.has(e.from)).map((e) => e.from)
  const children = (id: string) => flow.edges.filter((e) => e.from === id && nodes.has(e.to)).map((e) => e.to)
  const node = (id: string) => nodes.get(id) as FlowNode
  const segments: Segment[] = []
  let front = [...nodes.keys()].filter((id) => parents(id).length === 0)
  while (front.length > 0) {
    const [only] = front
    if (front.length === 1 && only !== undefined) {
      segments.push({ kind: 'node', node: node(only) })
      front = children(only)
      continue
    }
    const next = new Set<string>()
    const lanes = front.map((start) => {
      const lane: FlowNode[] = []
      for (let id: string | undefined = start; id !== undefined; ) {
        lane.push(node(id))
        const after = children(id)
        const [single] = after
        if (after.length === 1 && single !== undefined && parents(single).length === 1) {
          id = single
        } else {
          after.forEach((a) => next.add(a))
          id = undefined
        }
      }
      return lane
    })
    segments.push({ kind: 'lanes', lanes })
    front = [...next]
  }
  return segments
}

const LINE = '#98a2b3'

function Head({ dashed, down = false }: { dashed: boolean; down?: boolean }) {
  return (
    <svg viewBox="0 0 7 10" width="7" height="10" aria-hidden="true" className={`shrink-0 ${down ? 'my-[-1.5px] rotate-90' : ''} ${dashed ? 'opacity-45' : ''}`}>
      <path d="M0 0 L7 5 L0 10 Z" fill={LINE} />
    </svg>
  )
}

function Arrow({ dashed, down }: { dashed: boolean; down: boolean }) {
  if (down) {
    return (
      <span aria-hidden="true" className="flex h-[17px] shrink-0 flex-col items-center self-center">
        <span className={`flex-1 border-l-[1.5px] ${dashed ? 'border-dashed opacity-45' : ''}`} style={{ borderColor: LINE }} />
        <Head dashed={dashed} down />
      </span>
    )
  }
  return (
    <span aria-hidden="true" className="flex w-[22px] shrink-0 items-center self-center">
      <span className={`flex-1 border-t-[1.5px] ${dashed ? 'border-dashed opacity-45' : ''}`} style={{ borderColor: LINE }} />
      <Head dashed={dashed} />
    </span>
  )
}

// The connector where one line splits into lanes (`open`) or lanes join into one. Lanes have equal heights, so lane i
// is centred at (i + 0.5) / n of the connector's height.
function Junction({ open, dashed, down }: { open: boolean; dashed: boolean[]; down: boolean }) {
  return (
    <svg viewBox={down ? '0 0 100 16' : '0 0 20 100'} width={down ? '100%' : 20} height={down ? 16 : undefined} aria-hidden="true" preserveAspectRatio="none" className={down ? 'block shrink-0' : 'h-auto shrink-0 self-stretch'}>
      {dashed.map((off, i) => {
        const y = ((i + 0.5) / dashed.length) * 100
        return (
          <path
            key={i}
            d={down ? (open ? `M50 0 V8 H${y} V16` : `M${y} 0 V8 H50 V16`) : open ? `M0 50 H10 V${y} H20` : `M0 ${y} H10 V50 H20`}
            fill="none"
            stroke={LINE}
            strokeWidth="1.5"
            strokeDasharray={off ? '4 3' : undefined}
            opacity={off ? 0.45 : 1}
            vectorEffect="non-scaling-stroke"
          />
        )
      })}
    </svg>
  )
}

// What flows into each group, drawn as the diagram's starting terminal.
const SOURCES: Readonly<Record<string, string>> = { Indexing: 'เอกสาร', Query: 'คำถาม' }

// The whole pipeline as a flow diagram, one row per group (Indexing, Query): boxes are stages, arrows are where the
// data goes next. On a narrow screen the diagram scrolls sideways and keeps the current stage in view. A stage on a
// path the current run did not take stays on the diagram, dashed and disabled, as do the arrows leading to it.
export function FlowMap({ flow, current, reached, onSelect, vertical = false }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  const groups = [...new Set(flow.nodes.map((n) => n.group))]
  const off = (node: FlowNode | undefined) => node !== undefined && !reached.has(node.id)

  useLayoutEffect(() => {
    const box = strip.current
    const node = box?.querySelector<HTMLElement>('[aria-current="step"]')
    if (!box || !node) return
    const [at, to] = [node.getBoundingClientRect(), box.getBoundingClientRect()]
    if (vertical) {
      if (at.top < to.top || at.bottom > to.bottom) box.scrollTop += at.top - to.top - (to.height - at.height) / 2
    } else if (at.left < to.left || at.right > to.right) {
      box.scrollLeft += at.left - to.left - (to.width - at.width) / 2
    }
  }, [current, vertical])

  const button = (node: FlowNode) => {
    const isCurrent = node.id === current
    const skipped = off(node)
    return (
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        disabled={skipped}
        aria-current={isCurrent ? 'step' : undefined}
        data-skipped={skipped || undefined}
        className={`w-full rounded-lg border-[1.5px] text-center whitespace-nowrap ${vertical ? 'px-1 py-1 text-[13px]' : 'px-2.5 py-1.5 text-[14px]'} ${
          isCurrent
            ? 'border-accent bg-accent font-semibold text-white'
            : skipped
              ? 'cursor-default border-dashed border-line bg-white text-[#8a93a6]'
              : 'border-[#98a2b3] bg-white text-ink hover:border-accent hover:bg-faint'
        }`}
      >
        {node.label}
        {skipped && <span className="sr-only"> (ไม่อยู่ในเส้นทางนี้)</span>}
      </button>
    )
  }

  const column = (group: string) => {
    const segments = flowSegments(flow, group)
    return (
      <ol className="flex flex-col items-center">
        <li>
          <span className="block rounded-full bg-faint px-3 py-1 text-[12px] text-mute">{SOURCES[group] ?? group}</span>
        </li>
        {segments.map((segment, s) => {
          if (segment.kind === 'node') {
            return (
              <li key={segment.node.id} className="flex w-full flex-col items-center">
                {segments[s - 1]?.kind !== 'lanes' && <Arrow down dashed={off(segment.node)} />}
                <span className="w-[150px]">{button(segment.node)}</span>
              </li>
            )
          }
          const { lanes } = segment
          const labels = lanes.map((lane) => flow.edges.find((e) => e.to === lane[0]?.id && e.label)?.label)
          return (
            <li key={lanes.map((l) => l[0]?.id).join('+')} className="w-full">
              <Junction down open dashed={lanes.map((lane) => off(lane[0]))} />
              <ol className="grid auto-cols-fr grid-flow-col" aria-label={s > 0 ? 'ทางแยก' : 'ทำงานคู่ขนาน'}>
                {lanes.map((lane, i) => (
                  <li key={lane[0]?.id} className="flex min-w-0 flex-col px-[3px]">
                    {labels[i] && (
                      <span className={`text-center text-[11.5px] leading-[19px] font-semibold ${off(lane[0]) ? 'text-[#8a93a6]' : 'text-accent'}`}>{labels[i]}</span>
                    )}
                    <ol className="flex flex-col">
                      {lane.map((node, j) => (
                        <li key={node.id} className="flex flex-col">
                          {j > 0 && <Arrow down dashed={off(node)} />}
                          {button(node)}
                        </li>
                      ))}
                    </ol>
                    {/* carries a shorter lane's line down to where the lanes join */}
                    <span aria-hidden="true" className={`flex-1 self-center border-l-[1.5px] ${off(lane[0]) ? 'border-dashed opacity-45' : ''}`} style={{ borderColor: LINE }} />
                  </li>
                ))}
              </ol>
              {s < segments.length - 1 && (
                <>
                  <Junction down open={false} dashed={lanes.map((lane) => off(lane[0]))} />
                  <span className="flex justify-center">
                    <Head dashed={false} down />
                  </span>
                </>
              )}
            </li>
          )
        })}
      </ol>
    )
  }

  if (vertical) {
    return (
      <nav aria-label="ขั้นตอนของ pipeline" className="flex max-h-full flex-col">
        <div ref={strip} className="min-h-0 space-y-3 overflow-y-auto px-3 py-3 [scrollbar-width:thin]" data-testid="flowmap">
          {groups.map((group) => (
            <div key={group}>
              <span className="mb-1 block text-[12px] font-semibold tracking-wide text-mute uppercase">{group}</span>
              {column(group)}
            </div>
          ))}
          {flow.note && <p className="text-[12px] text-mute">{flow.note}</p>}
        </div>
      </nav>
    )
  }

  const row = (group: string) => {
    const segments = flowSegments(flow, group)
    return (
      <ol className="flex w-max items-stretch">
        <li className="flex items-center">
          <span className="rounded-full bg-faint px-3 py-1.5 text-[13px] text-mute">{SOURCES[group] ?? group}</span>
        </li>
        {segments.map((segment, s) => {
          if (segment.kind === 'node') {
            return (
              <li key={segment.node.id} className="flex items-center">
                {segments[s - 1]?.kind !== 'lanes' && <Arrow down={false} dashed={off(segment.node)} />}
                {button(segment.node)}
              </li>
            )
          }
          const { lanes } = segment
          const labels = lanes.map((lane) => flow.edges.find((e) => e.to === lane[0]?.id && e.label)?.label)
          const labelled = labels.some(Boolean)
          return (
            <li key={lanes.map((l) => l[0]?.id).join('+')} className="flex items-stretch">
              <Junction down={false} open dashed={lanes.map((lane) => off(lane[0]))} />
              {/* Lanes that start a group run side by side; lanes that fork from a stage are paths it chooses between. */}
              <ol className="grid auto-rows-fr" aria-label={s > 0 ? 'ทางแยก' : 'ทำงานคู่ขนาน'}>
                {lanes.map((lane, i) => (
                  <li key={lane[0]?.id} className={`relative flex items-center ${labelled ? 'py-[19px]' : 'py-1'}`}>
                    {labels[i] && (
                      <span className={`absolute top-0 left-1 text-[12px] leading-[19px] font-semibold whitespace-nowrap ${off(lane[0]) ? 'text-[#8a93a6]' : 'text-accent'}`}>
                        {labels[i]}
                      </span>
                    )}
                    <ol className="flex w-full items-center">
                      {lane.map((node, j) => (
                        <li key={node.id} className="flex flex-1 items-center">
                          {j > 0 && <Arrow down={false} dashed={off(node)} />}
                          {button(node)}
                        </li>
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
              {s < segments.length - 1 && (
                <>
                  <Junction down={false} open={false} dashed={lanes.map((lane) => off(lane[0]))} />
                  <span className="flex items-center">
                    <Head dashed={false} />
                  </span>
                </>
              )}
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <nav aria-label="ขั้นตอนของ pipeline" className="w-full min-w-0 pb-3">
      <div ref={strip} className="overflow-x-auto [scrollbar-width:thin]" data-testid="flowmap">
        <div className="w-max space-y-2 pb-1">
          {groups.map((group) => (
            <div key={group}>
              <span className="text-[12px] font-semibold tracking-wide text-mute uppercase">{group}</span>
              {row(group)}
            </div>
          ))}
        </div>
      </div>
      {flow.note && <p className="mt-1 text-[13px] text-mute">{flow.note}</p>}
    </nav>
  )
}
