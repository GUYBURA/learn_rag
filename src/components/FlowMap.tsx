import { useLayoutEffect, useRef } from 'react'
import type { FlowGraph, FlowNode } from '../engine/types'

type Props = {
  flow: FlowGraph
  current: string // node id of the current step
  onSelect: (nodeId: string) => void
}

// A group's nodes as columns: a node sits one column after its latest parent in the same group, so stages that run
// side by side (BM25 and Dense) share a column and stack. Nodes must be listed after their parents.
export function flowColumns(flow: FlowGraph, group: string): FlowNode[][] {
  const nodes = flow.nodes.filter((n) => n.group === group)
  const depth = new Map<string, number>()
  for (const node of nodes) {
    const parents = flow.edges.filter((e) => e.to === node.id && depth.has(e.from)).map((e) => depth.get(e.from) as number)
    depth.set(node.id, parents.length ? Math.max(...parents) + 1 : 0)
  }
  const columns: FlowNode[][] = []
  for (const node of nodes) (columns[depth.get(node.id) as number] ??= []).push(node)
  return columns
}

// The SVG brace between stacked stages and the stage they both feed.
function Merge() {
  return (
    <svg viewBox="0 0 12 40" width="12" aria-hidden="true" className="mx-0.5 h-auto shrink-0 self-stretch text-[#98a2b3]" preserveAspectRatio="none">
      <path d="M1 4 C7 4 5 20 11 20 C5 20 7 36 1 36" fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// The whole pipeline as one strip of stages, grouped (Indexing, Query). On a narrow screen the strip scrolls
// sideways and keeps the current stage in view.
export function FlowMap({ flow, current, onSelect }: Props) {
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

  return (
    <nav aria-label="ขั้นตอนของ pipeline" className="min-w-0">
      <div ref={strip} className="flex overflow-x-auto [scrollbar-width:thin]" data-testid="flowmap">
        {groups.map((group) => {
          const columns = flowColumns(flow, group)
          return (
            <div key={group} className="flex shrink-0 flex-col">
              <span className="px-3 text-[12px] font-semibold tracking-wide text-mute uppercase">{group}</span>
              <ol className="flex flex-1">
                {columns.map((column, c) => (
                  <li key={column.map((n) => n.id).join('+')} className="flex">
                    <ol className="flex flex-col justify-center" aria-label={column.length > 1 ? 'ทำงานคู่ขนาน' : undefined}>
                      {column.map((node) => {
                        const isCurrent = node.id === current
                        return (
                          <li key={node.id}>
                            <button
                              type="button"
                              onClick={() => onSelect(node.id)}
                              aria-current={isCurrent ? 'step' : undefined}
                              className={`w-full border-b-[3px] px-3 text-left text-[15px] whitespace-nowrap hover:text-ink ${
                                column.length > 1 ? 'py-0' : 'py-1'
                              } ${isCurrent ? 'border-accent font-semibold text-ink' : 'border-line text-mute'}`}
                            >
                              {node.label}
                            </button>
                          </li>
                        )
                      })}
                    </ol>
                    {column.length > 1 && c < columns.length - 1 && <Merge />}
                  </li>
                ))}
              </ol>
            </div>
          )
        })}
      </div>
    </nav>
  )
}
