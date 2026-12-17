// One BM25 term as tools/ produced it. A code such as E-42, kept whole before segmenting, is set in monospace and
// named for screen readers, so "one token" is visible without relying on color.
export function TermChip({
  term,
  detail,
  small = false,
  tone = 'query',
}: {
  term: { text: string; code: boolean }
  detail?: string
  small?: boolean
  tone?: 'query' | 'chunk'
}) {
  const color = tone === 'query' ? 'border-[#f0b48f] bg-[#fff6ef]' : 'border-[#9fd1cb] bg-[#effaf8]'
  return (
    <span
      className={`inline-flex items-baseline gap-1 rounded border px-1.5 leading-[1.6] text-ink ${color} ${small ? 'text-[12px]' : 'text-[14px]'} ${
        term.code ? 'font-mono font-semibold' : ''
      }`}
      data-term={term.text}
      data-code={term.code || undefined}
    >
      {term.text}
      {term.code && <span className="sr-only"> (รหัส เก็บเป็นคำเดียว)</span>}
      {detail && <span className="font-sans text-[11px] font-normal text-mute tabular-nums">{detail}</span>}
    </span>
  )
}
