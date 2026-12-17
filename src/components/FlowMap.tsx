import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { FlowGraph, FlowNode } from '../engine/types'

// Where an agent is in its loop, for a flow with a back edge: rounds 1 to `budget` may run, `ran` of them did, and the
// current step belongs to round `current`, or to no round.
export type LoopRounds = { ran: number; budget: number; current: number | null; onSelect: (round: number) => void }

type Props = {
  flow: FlowGraph
  current: string // node id of the current step
  reached: ReadonlySet<string> // node ids the current trace has a step for; the others are on a path not taken
  onSelect: (nodeId: string) => void
  vertical?: boolean // draw top to bottom, for the sidebar next to the scene
  rounds?: LoopRounds | undefined
}

// One stretch of a group: a single stage, stages that run side by side as lanes (BM25 and Dense; CRAG's refine and
// web search), or stages that repeat as a loop (an agent's rounds). A lane ends where its stages meet again; a loop
// runs from the stage a back edge returns to, to the stage it leaves from.
export type Segment =
  | { kind: 'node'; node: FlowNode }
  | { kind: 'lanes'; lanes: FlowNode[][] }
  | { kind: 'loop'; nodes: FlowNode[]; again?: string; exit?: string } // labels of the back edge and of the way out

// A group's nodes in order, with parallel paths as lanes and repeated stages as a loop. Walks the forward edges from
// the group's roots: one node at a time while the path is single, and lane by lane while it is split, until the lanes
// join. Then each back edge wraps the single stages it returns over into one loop.
export function flowSegments(flow: FlowGraph, group: string): Segment[] {
  const nodes = new Map(flow.nodes.filter((n) => n.group === group).map((n) => [n.id, n]))
  const forward = flow.edges.filter((e) => !e.back && nodes.has(e.from) && nodes.has(e.to))
  const parents = (id: string) => forward.filter((e) => e.to === id).map((e) => e.from)
  const children = (id: string) => forward.filter((e) => e.from === id).map((e) => e.to)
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
  for (const back of flow.edges.filter((e) => e.back && nodes.has(e.from) && nodes.has(e.to))) {
    const at = (id: string) => segments.findIndex((s) => s.kind === 'node' && s.node.id === id)
    const [start, end] = [at(back.to), at(back.from)]
    const body = segments.slice(start, end + 1).flatMap((s) => (s.kind === 'node' ? [s.node] : []))
    if (start === -1 || end < start || body.length !== end - start + 1) throw new Error(`a loop must run over single stages, from ${back.to} to ${back.from}`)
    const exit = forward.find((e) => e.from === back.from)?.label
    segments.splice(start, body.length, { kind: 'loop', nodes: body, ...(back.label && { again: back.label }), ...(exit && { exit }) })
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

function Arrow({ dashed, down, label }: { dashed: boolean; down: boolean; label?: string | undefined }) {
  if (label !== undefined) {
    // The way out of a loop, named: down, the label sits beside the line; across, above it.
    return down ? (
      <span className="relative flex w-full shrink-0 justify-center">
        <span aria-hidden="true" className="flex h-[22px] flex-col items-center">
          <span className="flex-1 border-l-[1.5px]" style={{ borderColor: LINE }} />
          <Head dashed={false} down />
        </span>
        <span className="absolute top-0 left-[calc(50%+8px)] text-[11.5px] leading-[22px] font-semibold whitespace-nowrap text-accent">{label}</span>
      </span>
    ) : (
      <span className="flex shrink-0 flex-col items-stretch self-center px-1">
        <span className="text-center text-[11.5px] leading-[16px] font-semibold whitespace-nowrap text-accent">{label}</span>
        <span aria-hidden="true" className="flex items-center">
          <span className="flex-1 border-t-[1.5px]" style={{ borderColor: LINE }} />
          <Head dashed={false} />
        </span>
        <span className="h-4" />
      </span>
    )
  }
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

// One piece of a loop's way back, drawn beside (down) or under (across) its stages: it leaves the last stage, passes the
// ones between, and enters the first with an arrowhead.
function Back({ part, down }: { part: 'enter' | 'pass' | 'leave'; down: boolean }) {
  const line = { borderColor: LINE }
  if (down) {
    return (
      <span aria-hidden="true" className="relative self-stretch">
        {part === 'enter' && (
          <>
            <span className="absolute top-1/2 bottom-0 left-0 w-3.5 rounded-tr-md border-t-[1.5px] border-r-[1.5px]" style={line} />
            <span className="absolute top-1/2 left-0 flex -translate-y-1/2 rotate-180">
              <Head dashed={false} />
            </span>
          </>
        )}
        {part === 'pass' && <span className="absolute inset-y-0 left-0 w-3.5 border-r-[1.5px]" style={line} />}
        {part === 'leave' && <span className="absolute top-0 bottom-1/2 left-0 w-3.5 rounded-br-md border-r-[1.5px] border-b-[1.5px]" style={line} />}
      </span>
    )
  }
  return (
    <span aria-hidden="true" className="relative block h-3.5 flex-1 self-stretch">
      {part === 'enter' && (
        <>
          <span className="absolute inset-y-0 right-0 left-1/2 rounded-bl-md border-b-[1.5px] border-l-[1.5px]" style={line} />
          <span className="absolute top-0 left-1/2 flex -translate-x-1/2 -rotate-90">
            <Head dashed={false} />
          </span>
        </>
      )}
      {part === 'pass' && <span className="absolute inset-0 border-b-[1.5px]" style={line} />}
      {part === 'leave' && <span className="absolute inset-y-0 right-1/2 left-0 rounded-br-md border-r-[1.5px] border-b-[1.5px]" style={line} />}
    </span>
  )
}

// What flows into each group, drawn as the diagram's starting terminal.
const SOURCES: Readonly<Record<string, string>> = { Indexing: 'เอกสาร', Query: 'คำถาม' }

// The whole pipeline as a flow diagram, one row per group (Indexing, Query): boxes are stages, arrows are where the
// data goes next. On a narrow screen the diagram scrolls sideways and keeps the current stage in view. A stage on a
// path the current run did not take stays on the diagram, dashed and disabled, as do the arrows leading to it.
export function FlowMap({ flow, current, reached, onSelect, vertical = false, rounds }: Props) {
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

  // Which round of the loop is showing, and the way to the others. Rounds the budget allowed but the agent did not
  // need stay on the strip, dashed and disabled.
  const roundPicker = (r: LoopRounds) => (
    <div className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 ${vertical ? 'justify-center' : ''}`} role="group" aria-label="รอบของ agent">
      <span className="text-[12px] text-mute">รอบ</span>
      {Array.from({ length: r.budget }, (_, i) => i + 1).map((n) => {
        const ran = n <= r.ran
        const here = n === r.current
        return (
          <button
            key={n}
            type="button"
            onClick={() => r.onSelect(n)}
            disabled={!ran}
            aria-current={here ? 'true' : undefined}
            aria-label={`รอบ ${n}${ran ? '' : ' (ไม่ได้ใช้)'}`}
            data-round={n}
            className={`size-6 rounded-full border-[1.5px] text-[12px] leading-none tabular-nums ${
              here
                ? 'border-accent bg-accent font-semibold text-white'
                : ran
                  ? 'border-[#98a2b3] bg-white text-ink hover:border-accent hover:bg-faint'
                  : 'cursor-default border-dashed border-line bg-white text-[#8a93a6]'
            }`}
          >
            {n}
          </button>
        )
      })}
      <span className="text-[12px] text-mute" data-testid="rounds-used">
        ใช้ไป {r.ran} จากสูงสุด {r.budget} รอบ
      </span>
    </div>
  )

  // A loop's stages in a dashed frame, with the way back from the last to the first drawn beside them.
  const loop = (segment: Extract<Segment, { kind: 'loop' }>, into: ReactNode) => {
    const { nodes } = segment
    const part = (j: number) => (j === 0 ? 'enter' : j === nodes.length - 1 ? 'leave' : 'pass')
    const middle = Math.ceil(nodes.length / 2) // the label goes on the arrow into this stage, halfway down the loop
    const frame = 'rounded-xl border border-dashed border-[#c3c9d4] bg-faint'
    const name = `วนซ้ำ: ${nodes.map((n) => n.label).join(' ')}`
    if (vertical) {
      return (
        <li key={nodes.map((n) => n.id).join('+')} className="flex w-full flex-col items-center">
          {into}
          <div className={`w-full px-1 py-2 ${frame}`} data-testid="loop">
            {rounds && roundPicker(rounds)}
            <ol className="mt-1" aria-label={name}>
              {nodes.map((node, j) => (
                <li key={node.id}>
                  {j > 0 && (
                    <div className="grid grid-cols-[1fr_150px_1fr]">
                      <span />
                      <span className="flex justify-center">
                        <Arrow down dashed={off(node)} />
                      </span>
                      <span className="relative">
                        <Back part="pass" down />
                        {j === middle && segment.again && (
                          <span className="absolute top-1/2 left-[18px] -translate-y-1/2 text-[11.5px] leading-none font-semibold whitespace-nowrap text-accent">
                            {segment.again}
                          </span>
                        )}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-[1fr_150px_1fr]">
                    <span />
                    {button(node)}
                    <Back part={part(j)} down />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </li>
      )
    }
    return (
      <li key={nodes.map((n) => n.id).join('+')} className="flex items-center">
        {into}
        <div className={`px-2 pt-1 pb-0.5 ${frame}`} data-testid="loop">
          {rounds && roundPicker(rounds)}
          <ol className="mt-1 flex" aria-label={name}>
            {nodes.map((node, j) => (
              <li key={node.id} className="flex flex-col">
                <span className="flex items-center">
                  {j > 0 && <Arrow down={false} dashed={off(node)} />}
                  {button(node)}
                </span>
                <span className="flex">
                  {j > 0 && <span className="flex w-[22px]"><Back part="pass" down={false} /></span>}
                  <Back part={part(j)} down={false} />
                </span>
              </li>
            ))}
          </ol>
          {segment.again && <p className="text-center text-[11.5px] leading-[18px] font-semibold text-accent">{segment.again} วนกลับไป {nodes[0]?.label}</p>}
        </div>
      </li>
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
          const prev = segments[s - 1]
          if (segment.kind === 'loop') return loop(segment, prev?.kind !== 'lanes' && <Arrow down dashed={off(segment.nodes[0])} />)
          if (segment.kind === 'node') {
            return (
              <li key={segment.node.id} className="flex w-full flex-col items-center">
                {prev?.kind === 'loop' ? <Arrow down dashed={off(segment.node)} label={prev.exit} /> : prev?.kind !== 'lanes' && <Arrow down dashed={off(segment.node)} />}
                <span className="w-[150px]">{button(segment.node)}</span>
              </li>
            )
          }
          const { lanes } = segment
          const labels = lanes.map((lane) => flow.edges.find((e) => e.to === lane[0]?.id && e.label)?.label)
          return (
            <li key={lanes.map((l) => l[0]?.id).join('+')} className="w-full">
              <Junction down open dashed={lanes.map((lane) => off(lane[0]))} />
              <ol className="grid auto-cols-fr grid-flow-col" aria-label={s > 0 || labels.some(Boolean) ? 'ทางแยก' : 'ทำงานคู่ขนาน'}>
                {lanes.map((lane, i) => (
                  <li key={lane[0]?.id} className="flex min-w-0 flex-col px-[3px]">
                    {labels[i] && (
                      <span className={`text-center text-[11.5px] leading-[19px] font-semibold ${off(lane[0]) ? 'text-[#6b7385]' : 'text-accent'}`}>{labels[i]}</span>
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
          const prev = segments[s - 1]
          if (segment.kind === 'loop') return loop(segment, prev?.kind !== 'lanes' && <Arrow down={false} dashed={off(segment.nodes[0])} />)
          if (segment.kind === 'node') {
            return (
              <li key={segment.node.id} className="flex items-center">
                {prev?.kind === 'loop' ? (
                  <Arrow down={false} dashed={off(segment.node)} label={prev.exit} />
                ) : (
                  prev?.kind !== 'lanes' && <Arrow down={false} dashed={off(segment.node)} />
                )}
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
              {/* Unlabelled lanes that start a group run side by side; lanes that fork from a stage, or whose edges name a
                  condition, are paths to choose between. */}
              <ol className="grid auto-rows-fr" aria-label={s > 0 || labelled ? 'ทางแยก' : 'ทำงานคู่ขนาน'}>
                {lanes.map((lane, i) => (
                  <li key={lane[0]?.id} className={`relative flex items-center ${labelled ? 'py-[19px]' : 'py-1'}`}>
                    {labels[i] && (
                      <span className={`absolute top-0 left-1 text-[12px] leading-[19px] font-semibold whitespace-nowrap ${off(lane[0]) ? 'text-[#6b7385]' : 'text-accent'}`}>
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
