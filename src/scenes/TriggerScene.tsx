import { motion } from 'motion/react'
import { TypeIcon, TypeTag } from '../components/badges'
import type { Action, Thresholds, TriggerRow, Zone } from '../engine/types'
import { chunkLayoutId, formatScore, useTempo, type SceneProps } from './motion'

const COLORS = { ink: '#14213d', mute: '#5b6478', score: '#2347d9', dropDot: '#98a2b3', white: '#ffffff' }
const t2 = (n: number) => n.toFixed(2)
const at = (score: number) => `${score * 100}%` // the evaluator scores 0 to 1, so the axis is the whole range

const ZONE: Record<Zone, string> = { above: 'เกิน upper', between: 'อยู่ระหว่างสองเส้น', below: 'ต่ำกว่า lower' }

const ACTION: Record<Action, { name: string; next: (n: number) => string }> = {
  correct: { name: 'Correct', next: (n) => `ส่งทั้ง ${n} chunks ไป refine ไม่ค้นเว็บ` },
  incorrect: { name: 'Incorrect', next: (n) => `ทิ้งทั้ง ${n} chunks แล้วเขียนคำถามใหม่เพื่อค้นเว็บ` },
  ambiguous: { name: 'Ambiguous', next: (n) => `refine ทั้ง ${n} chunks และค้นเว็บด้วย แล้วรวมสองทางไว้ใน prompt เดียว` },
}

// The three rules in the order the paper checks them, each filled in with this run's best score.
function rules(best: TriggerRow, t: Thresholds): { action: Action; rule: string; check: string; holds: boolean }[] {
  const above = best.score > t.upper
  const below = best.score < t.lower
  return [
    {
      action: 'correct',
      rule: `มีอย่างน้อย 1 chunk ที่คะแนนเกิน upper`,
      check: `สูงสุด ${formatScore(best.score)} ${above ? '>' : '≤'} ${t2(t.upper)}`,
      holds: above,
    },
    {
      action: 'incorrect',
      rule: `ทุก chunk คะแนนต่ำกว่า lower`,
      check: `สูงสุด ${formatScore(best.score)} ${below ? '<' : '≥'} ${t2(t.lower)}`,
      holds: below,
    },
    { action: 'ambiguous', rule: 'ไม่เข้าสองข้อบน', check: above || below ? 'มีข้อบนที่เข้าแล้ว' : 'สองข้อบนไม่เข้าทั้งคู่', holds: !above && !below },
  ]
}

// CRAG's action trigger. Each retrieved chunk's evaluator score sits on one 0-to-1 axis with the lower and upper
// thresholds drawn across it; the rule that holds picks the action. With Incorrect, every chunk fades out with the
// reason it was discarded.
export function TriggerScene({ payload, animate, speed }: SceneProps<'trigger'>) {
  const { fade, secs } = useTempo(animate, speed)
  const { thresholds: t, rows, action } = payload
  const best = rows[0]
  if (!best) throw new Error('the trigger needs at least one retrieved chunk')
  const discarded = action === 'incorrect'
  // Only a forward step plays; a threshold dragged or a jump shows the end state at once.
  const timing = (delay: number, duration: number) => (fade ? { delay: secs(delay), duration: secs(duration) } : { duration: 0 })
  const reveal = (delay: number) => ({ initial: fade ? { opacity: 0 } : false, animate: { opacity: 1 }, transition: timing(delay, 0.4) })
  const lines = (
    <>
      <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
      <span className="absolute inset-y-[5px] left-0 w-px bg-[#98a2b3]" />
      <span className="absolute inset-y-[5px] right-0 w-px bg-[#98a2b3]" />
      <span className="absolute inset-y-0 bg-faint" style={{ left: at(t.lower), width: `${(t.upper - t.lower) * 100}%` }} />
      <span className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-accent" style={{ left: at(t.lower) }} />
      <span className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-accent" style={{ left: at(t.upper) }} />
    </>
  )

  return (
    <div className="space-y-4">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
        <TypeTag type="score">{payload.metric}</TypeTag>
        <span>แกนเริ่มที่ 0 (ขีดซ้าย) และจบที่ 1 (ขีดขวา) ครบทั้งช่วงคะแนนของ evaluator</span>
      </p>

      <div>
        <div aria-hidden="true" className="grid grid-cols-[minmax(0,1fr)_64px] gap-x-2.5 text-[12px] text-accent md:grid-cols-[minmax(0,340px)_1fr_64px] md:gap-x-4">
          <span className="hidden md:block" />
          {/* One label per line so they never collide; each sits on the side of its line with more room. */}
          <span className="relative h-10">
            {(['lower', 'upper'] as const).map((name, i) => (
              <span
                key={name}
                className={`absolute px-1 font-semibold whitespace-nowrap ${t[name] > 0.5 ? '-translate-x-full' : ''}`}
                style={{ left: at(t[name]), top: `${i * 1.25}rem` }}
              >
                {name} {t2(t[name])}
              </span>
            ))}
          </span>
          <span />
        </div>
        <ol className="border-t-[1.5px] border-ink" aria-label="chunks ที่ค้นมา กับคะแนนจาก evaluator">
          {rows.map((row) => (
            <motion.li
              key={row.id}
              layoutId={chunkLayoutId(row.id)}
              layout="position"
              transition={{ layout: { duration: 0 }, ...timing(1.2, 0.5) }}
              data-chunk={row.id}
              data-zone={row.zone}
              data-dropped={discarded || undefined}
              initial={fade && discarded ? { color: COLORS.ink } : false}
              animate={{ color: discarded ? COLORS.mute : COLORS.ink }}
              className="grid grid-cols-[minmax(0,1fr)_64px] items-center gap-x-2.5 gap-y-0.5 border-b border-line py-1.5 md:grid-cols-[minmax(0,340px)_1fr_64px] md:gap-x-4"
            >
              <div className="col-span-2 min-w-0 text-[14px] leading-[1.6] md:col-span-1">
                <span className="block truncate">
                  {row.docTitle} <span className="text-[12px] text-mute">{row.id}</span>
                </span>
                <span className="block truncate text-mute">
                  {discarded ? (
                    <motion.span {...reveal(1.2)}>ทิ้ง: ทุก chunk ต่ำกว่า lower ไม่ส่งต่อ</motion.span>
                  ) : (
                    ZONE[row.zone]
                  )}
                </span>
              </div>
              <div className="relative h-[22px]" aria-hidden="true">
                <motion.span className="absolute inset-0" {...reveal(0)}>
                  {lines}
                </motion.span>
                <motion.span
                  className="absolute top-[3px] size-4 -translate-x-1/2 rounded-full border-2"
                  style={{ left: at(row.score) }}
                  initial={fade && discarded ? { backgroundColor: COLORS.score, borderColor: COLORS.score } : false}
                  animate={{ backgroundColor: discarded ? COLORS.white : COLORS.score, borderColor: discarded ? COLORS.dropDot : COLORS.score }}
                  transition={timing(1.2, 0.5)}
                />
              </div>
              <div className={`text-right text-[15px] tabular-nums ${discarded ? '' : 'font-semibold'}`}>
                <span className="sr-only">คะแนน </span>
                {formatScore(row.score)}
              </div>
            </motion.li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] text-mute">
          <TypeIcon type="score" className="mr-1.5 inline align-[-1px]" />
          เส้นสีน้ำเงินคือ lower และ upper พื้นเทาคือช่วงระหว่างสองเส้น ลากแถบ lower และ upper ด้านบนแล้วดูว่าทางที่เลือกเปลี่ยนไปอย่างไร
        </p>
      </div>

      <motion.section {...reveal(0.6)} aria-label="กฎของ action trigger" data-testid="rules">
        <ol className="space-y-1">
          {rules(best, t).map((r) => (
            <li
              key={r.action}
              data-action={r.action}
              data-holds={r.holds || undefined}
              className={`grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 rounded-md px-3 py-1.5 text-[14px] sm:grid-cols-[6.5rem_minmax(0,1fr)_auto] ${
                r.action === action ? 'bg-accent-soft font-semibold text-ink' : 'text-mute'
              }`}
            >
              <span>
                <span aria-hidden="true">{r.action === action ? '→ ' : ''}</span>
                {ACTION[r.action].name}
              </span>
              <span>{r.rule}</span>
              <span className="col-start-2 tabular-nums sm:col-start-auto">
                {r.check} {r.holds ? '✓' : '✗'}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[15px]" data-testid="action">
          <span className="font-semibold">{ACTION[action].name}:</span> {ACTION[action].next(rows.length)}
        </p>
      </motion.section>

      <section className="grid gap-3 rounded-md border border-line p-3 text-[14px] md:grid-cols-2" aria-label="เทียบกับการเติมคำสั่งใน prompt" data-testid="versus-prompt">
        <div>
          <h3 className="font-semibold">ถ้าแค่เติม &quot;ถ้าไม่รู้ให้ตอบว่าไม่รู้&quot; ใน prompt ของ Naive</h3>
          <p>
            LLM ยังได้รับ chunk ที่ไม่เกี่ยวไปเหมือนเดิม จะทำตามคำสั่งหรือไม่ขึ้นกับตัวมันเองตอนเขียนคำตอบ ไม่มีคะแนนให้ตรวจหรือปรับ และอย่างดีที่สุดก็ได้คำว่าไม่รู้
          </p>
        </div>
        <div>
          <h3 className="font-semibold">CRAG</h3>
          <p>ตัดสินก่อนถึง LLM ด้วยคะแนนที่วัดได้และเกณฑ์ที่ปรับได้ ทิ้งหรือคัดข้อมูลที่ไม่เกี่ยวออก แล้วไปหาแหล่งใหม่จากเว็บ</p>
        </div>
      </section>
      <p className="text-[13px] text-mute">
        งานวิจัยใช้ T5-large ที่ fine-tune เป็น evaluator ให้คะแนน -1 ถึง 1 เว็บนี้ใช้ reranker ที่ให้ 0 ถึง 1 จึงตั้งค่าเริ่มต้นของ lower และ upper จากคะแนนจริงของคลังนี้ ไม่ได้ลอกค่าจากงานวิจัย
      </p>
    </div>
  )
}
