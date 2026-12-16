import type { ReactNode } from 'react'
import type { Provenance } from '../engine/types'

// Every data type has one color (index.css), one icon and one label, the same in every pipeline and every scene.
export type DataType = 'query' | 'chunk' | 'vector' | 'score' | 'llm' | 'external'

const ICON_PATHS: Record<DataType, ReactNode> = {
  query: <path d="M6 1 11 6 6 11 1 6Z" />,
  chunk: (
    <>
      <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M3.5 4.5h5M3.5 7.5h3.5" stroke="currentColor" strokeWidth="1.2" />
    </>
  ),
  vector: <path d="M1.5 10.5 9 3M9 3H4.5M9 3v4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />,
  score: <circle cx="6" cy="6" r="4.5" />,
  llm: <path d="M6 0.5 7.4 4.6 11.5 6 7.4 7.4 6 11.5 4.6 7.4 0.5 6 4.6 4.6Z" />,
  external: (
    <>
      <circle cx="6" cy="6" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M1.5 6h9M6 1.3c2.4 2.6 2.4 6.8 0 9.4M6 1.3c-2.4 2.6-2.4 6.8 0 9.4" fill="none" stroke="currentColor" strokeWidth="1.1" />
    </>
  ),
}

const TYPE_TEXT: Record<DataType, string> = {
  query: 'text-query',
  chunk: 'text-chunk',
  vector: 'text-vector',
  score: 'text-score',
  llm: 'text-llm',
  external: 'text-external',
}

const TYPE_LABEL: Record<DataType, string> = {
  query: 'query',
  chunk: 'chunk',
  vector: 'vector',
  score: 'score',
  llm: 'LLM',
  external: 'external',
}

export function TypeIcon({ type, className = '' }: { type: DataType; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" width="12" height="12" fill="currentColor" aria-hidden="true" className={`${TYPE_TEXT[type]} shrink-0 ${className}`}>
      {ICON_PATHS[type]}
    </svg>
  )
}

export function TypeTag({ type, children }: { type: DataType; children?: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] font-semibold ${TYPE_TEXT[type]}`}>
      <TypeIcon type={type} />
      {children ?? TYPE_LABEL[type]}
    </span>
  )
}

const PROVENANCE: Record<Provenance, { label: string; detail: string; className: string; icon: ReactNode }> = {
  live: {
    label: 'live',
    detail: 'คำนวณสดในเบราว์เซอร์',
    className: 'bg-[#e7f6ec] text-[#11602f]',
    icon: <path d="M7 0.5 2 7h3.5L4.5 11.5 10 5H6.5Z" />,
  },
  precomputed: {
    label: 'precomputed',
    detail: 'คำนวณจริงไว้ล่วงหน้าด้วย tools/',
    className: 'bg-[#fdf1dc] text-[#7a4100]',
    icon: <path d="M6 0.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Zm-.75 2.5h1.5v3.2l2.2 1.3-.75 1.3-2.95-1.75Z" />,
  },
  scripted: {
    label: 'scripted',
    detail: 'เขียนขึ้นเอง ไม่ได้คำนวณ',
    className: 'bg-[#eef0f4] text-[#3b4660]',
    icon: <path d="M8.6 0.9 11.1 3.4 4.1 10.4 1 11 1.6 7.9Z" />,
  },
}

export function ProvenanceBadge({ provenance }: { provenance: Provenance }) {
  const p = PROVENANCE[provenance]
  return (
    <span data-testid="provenance" className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] ${p.className}`}>
      <svg viewBox="0 0 12 12" width="12" height="12" fill="currentColor" aria-hidden="true">
        {p.icon}
      </svg>
      <span className="font-semibold">{p.label}</span>
      <span>· {p.detail}</span>
    </span>
  )
}
