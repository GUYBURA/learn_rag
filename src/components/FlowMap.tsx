import { useLayoutEffect, useRef } from 'react'
import type { FlowGraph, FlowNode } from '../engine/types'

type Props = {
  flow: FlowGraph
  current: string // node id of the current step
  reached: ReadonlySet<string> // node ids the current trace has a step for; the others are on a path not taken
  onSelect: (nodeId: string) => void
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

// The SVG brace where lanes split from one stage (`open`) or join into one.
function Brace({ open = false }: { open?: boolean }) {
  return (
    <svg viewBox="0 0 12 40" width="12" aria-hidden="true" className="mx-0.5 h-auto shrink-0 self-stretch text-[#98a2b3]" preserveAspectRatio="none">
      <path
        d={open ? 'M11 4 C5 4 7 20 1 20 C7 20 5 36 11 36' : 'M1 4 C7 4 5 20 11 20 C5 20 7 36 1 36'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

// The whole pipeline as one strip of stages, grouped (Indexing, Query). On a narrow screen the strip scrolls
// sideways and keeps the current stage in view. A stage on a path the current run did not take stays on the map,
// dashed and disabled, so the branches the learner did not see are still visible.
export function FlowMap({ flow, current, reached, onSelect }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  const groups = [...new Set(flow.nodes.map((n) => n.group))]

  useLayoutEffect(() => {
    const box = strip.current
    const node = box?.querySelector<HTMLElement>('[aria-current="step"]')
    if (!box || !node) return
    const left = node.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft
    if (left < box.scrollLeft || left + node.offsetWidth > box.scrollLeft + box.clientWidth) {
      box.scrollLeft = left - (box.clientWidth - node.offsetWidth) / 2
    }
  }, [current])

  const button = (node: FlowNode, stacked: boolean) => {
    const isCurrent = node.id === current
    const skipped = !reached.has(node.id)
    return (
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        disabled={skipped}
        aria-current={isCurrent ? 'step' : undefined}
        data-skipped={skipped || undefined}
        className={`relative w-full border-b-[3px] px-3 text-left text-[15px] whitespace-nowrap ${stacked ? 'py-0' : 'py-1'} ${
          isCurrent
            ? 'border-accent font-semibold text-ink'
            : skipped
              ? 'cursor-default border-dashed border-line text-[#8a93a6]'
              : 'border-line text-mute hover:text-ink'
        }`}
      >
        {node.label}
        {skipped && <span className="sr-only"> (ไม่อยู่ในเส้นทางนี้)</span>}
      </button>
    )
  }

  return (
    <nav aria-label="ขั้นตอนของ pipeline" className="min-w-0">
      <div ref={strip} className="flex overflow-x-auto [scrollbar-width:thin]" data-testid="flowmap">
        {groups.map((group) => {
          const segments = flowSegments(flow, group)
          return (
            <div key={group} className="flex shrink-0 flex-col">
              <span className="px-3 text-[12px] font-semibold tracking-wide text-mute uppercase">{group}</span>
              <ol className="flex flex-1">
                {segments.map((segment, s) =>
                  segment.kind === 'node' ? (
                    <li key={segment.node.id} className="flex">
                      {button(segment.node, false)}
                    </li>
                  ) : (
                    <li key={segment.lanes.map((l) => l[0]?.id).join('+')} className="flex">
                      {s > 0 && <Brace open />}
                      {/* Lanes that start a group run side by side; lanes that fork from a stage are paths it chooses between. */}
                      <ol className="flex flex-col justify-center" aria-label={s > 0 ? 'ทางแยก' : 'ทำงานคู่ขนาน'}>
                        {segment.lanes.map((lane) => (
                          <li key={lane[0]?.id}>
                            <ol className="flex">
                              {lane.map((node) => (
                                <li key={node.id} className="flex-1">
                                  {button(node, true)}
                                </li>
                              ))}
                            </ol>
                          </li>
                        ))}
                      </ol>
                      {s < segments.length - 1 && <Brace />}
                    </li>
                  ),
                )}
              </ol>
            </div>
          )
        })}
      </div>
    </nav>
  )
}
