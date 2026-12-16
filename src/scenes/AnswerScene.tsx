import { motion } from 'motion/react'
import { Fragment } from 'react'
import { TypeIcon, TypeTag } from '../components/badges'
import { glossed } from '../components/Term'
import { REVEAL_MS_PER_TOKEN } from '../engine/timing'
import { hasThai } from '../thai/words'
import type { EvidenceCheck, Verdict } from '../engine/types'
import { useTempo, type SceneProps } from './motion'

const VERDICT: Record<Verdict, { label: string; className: string; mark: string }> = {
  correct: { label: 'ตอบถูก', className: 'bg-[#e7f6ec] text-[#11602f]', mark: '✓' },
  partial: { label: 'ตอบไม่ครบ', className: 'bg-[#fdf1dc] text-[#7a4100]', mark: '◐' },
  wrong: { label: 'ตอบผิด', className: 'bg-[#fde8e8] text-[#9b1c1c]', mark: '✗' },
  none: { label: 'ไม่ได้คำตอบ', className: 'bg-[#eef0f4] text-[#3b4660]', mark: '–' },
}

function EvidenceList({ items }: { items: readonly EvidenceCheck[] }) {
  return (
    <ul className="mt-1 space-y-1.5">
      {items.map((e, i) => (
        <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-[14px]">
          <span className={e.inContext ? 'text-[#11602f]' : 'text-[#9b1c1c]'} aria-hidden="true">
            {e.inContext ? '✓' : '✗'}
          </span>
          <span>
            <span className="sr-only">{e.inContext ? 'อยู่ใน prompt: ' : 'ไม่อยู่ใน prompt: '}</span>«{e.quote}»{' '}
            <span className="text-mute">
              ({e.docTitle} · {e.inContext ? 'อยู่ใน prompt' : 'ไม่อยู่ใน prompt'})
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

// The scripted answer, revealed word by word (never per character, so Thai vowels and tone marks never float),
// with what it was written from and how it compares with the evidence a full answer needs.
export function AnswerScene({ payload, animate, speed }: SceneProps<'answer'>) {
  const { fade, secs } = useTempo(animate, speed)
  const verdict = VERDICT[payload.verdict]
  const typed = secs((payload.tokens.length * REVEAL_MS_PER_TOKEN) / 1000)
  const found = payload.gold.filter((g) => g.inContext).length

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1 flex flex-wrap items-center gap-x-4 text-[13px] text-mute">
          <TypeTag type="llm">คำตอบจาก LLM</TypeTag>
          {payload.baseline ? (
            // One mark per LLM call, against the same count for the pipeline it is compared with.
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1" data-testid="llm-calls">
              {[
                { label: 'เรียก LLM', calls: payload.llmCalls },
                { label: payload.baseline.label, calls: payload.baseline.llmCalls },
              ].map((row) => (
                <span key={row.label} className="inline-flex items-center gap-1.5">
                  {row.label}
                  <span aria-hidden="true" className="inline-flex gap-[3px]">
                    {Array.from({ length: row.calls }, (_, i) => (
                      <TypeIcon key={i} type="llm" />
                    ))}
                  </span>
                  {row.calls} ครั้ง
                </span>
              ))}
            </span>
          ) : (
            <span>เรียก LLM {payload.llmCalls} ครั้ง</span>
          )}
        </p>
        <p className="max-w-[60rem] text-[20px] leading-[1.7] font-medium" data-testid="answer">
          {payload.tokens.map((token, i) => (
            <Fragment key={i}>
              {/* Each token is one word, so a line may break between two Thai tokens (see src/thai/). */}
              {i > 0 && hasThai(payload.tokens[i - 1]?.at(-1) ?? '') && hasThai(token[0] ?? '') && <wbr />}
              <motion.span
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={{ delay: secs((i * REVEAL_MS_PER_TOKEN) / 1000), duration: secs(0.12) }}
              >
                {token}
              </motion.span>
            </Fragment>
          ))}
        </p>
      </div>
      <motion.div
        initial={fade ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ delay: typed, duration: secs(0.4) }}
        className="space-y-4"
      >
        <p className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <span className={`rounded-full px-2.5 py-0.5 text-[14px] font-semibold ${verdict.className}`} data-testid="verdict">
            <span aria-hidden="true">{verdict.mark} </span>
            {verdict.label}
          </span>
          <span className="min-w-0 flex-1 basis-64 text-[15px]">{glossed([payload.note])}</span>
        </p>
        {/* A correct answer is written from the gold, listed below, unless the corpus has none: then from the web. */}
        {(payload.verdict !== 'correct' || payload.gold.length === 0) && payload.basis.length > 0 && (
          <div>
            <h3 className="text-[14px] font-semibold">คำตอบนี้เขียนจากข้อความใน prompt</h3>
            <EvidenceList items={payload.basis} />
          </div>
        )}
        <div>
          <h3 className="text-[14px] font-semibold">
            {payload.gold.length === 0
              ? 'หลักฐานที่คำตอบเต็มต้องใช้: ไม่มี เพราะไม่มีเอกสารไหนในคลังตอบคำถามนี้ได้'
              : `หลักฐานที่คำตอบเต็มต้องใช้: อยู่ใน prompt ${found} จาก ${payload.gold.length} ชิ้น`}
          </h3>
          <EvidenceList items={payload.gold} />
        </div>
      </motion.div>
    </div>
  )
}
