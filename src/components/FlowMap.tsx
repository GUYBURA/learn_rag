import { useLayoutEffect, useRef } from 'react'
import type { FlowGraph } from '../engine/types'

type Props = {
  flow: FlowGraph
  current: string // node id of the current step
  onSelect: (nodeId: string) => void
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
    const left = node.offsetLeft - box.offsetLeft
    if (left < box.scrollLeft || left + node.offsetWidth > box.scrollLeft + box.clientWidth) {
      box.scrollLeft = left - (box.clientWidth - node.offsetWidth) / 2
    }
  }, [current])

  return (
    <nav aria-label="ขั้นตอนของ pipeline" className="min-w-0">
      <div ref={strip} className="flex overflow-x-auto [scrollbar-width:thin]" data-testid="flowmap">
        {groups.map((group) => (
          <div key={group} className="flex shrink-0 flex-col">
            <span className="px-3 text-[12px] font-semibold tracking-wide text-mute uppercase">{group}</span>
            <ol className="flex">
              {flow.nodes
                .filter((n) => n.group === group)
                .map((node) => {
                  const isCurrent = node.id === current
                  return (
                    <li key={node.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(node.id)}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`border-b-[3px] px-3 py-1 text-[15px] whitespace-nowrap hover:text-ink ${
                          isCurrent ? 'border-accent font-semibold text-ink' : 'border-line text-mute'
                        }`}
                      >
                        {node.label}
                      </button>
                    </li>
                  )
                })}
            </ol>
          </div>
        ))}
      </div>
    </nav>
  )
}
