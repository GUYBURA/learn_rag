import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { TypeIcon, TypeTag } from '../components/badges'
import type { Cut, PayloadOf, ScoreBasis } from '../engine/types'
import { chunkLayoutId, formatScore, useTempo, type SceneProps } from './motion'
import { TermChip } from './TermChip'

const TICK = 0.05
const round2 = (n: number) => Math.round(n * 100) / 100

// The axis spans the real scores, widened to the nearest 0.05. It starts at 0 only when the scores reach 0, and
// the scene says so whenever it does not.
export function scoreAxis(scores: readonly number[]): { lo: number; hi: number } {
  const min = Math.min(...scores)
  const max = Math.max(...scores)
  const lo = round2(Math.floor(min / TICK) * TICK)
  const hi = round2(Math.max(Math.ceil(max / TICK) * TICK, lo + TICK))
  return { lo, hi }
}

const COLORS = { ink: '#14213d', mute: '#5b6478', score: '#2347d9', dropLine: '#c3c9d4', dropDot: '#98a2b3', white: '#ffffff' }

const BASIS: Record<ScoreBasis, string> = {
  vectors: 'ทุกคะแนนคำนวณจาก vector เต็ม ไม่ใช่จากแผนที่ 2 มิติ',
  terms: 'BM25 ให้คะแนนจากคำที่ตรงกับคำถามเท่านั้น คำที่มีในไม่กี่ chunk (idf สูง) มีน้ำหนักมาก',
  'cross-encoder': 'reranker อ่านคำถามคู่กับ chunk ทีละคู่ คะแนนเป็นค่า 0 ถึง 1 คำนวณไว้ล่วงหน้าทุกคู่',
  ranks: 'คะแนน RRF คิดจากอันดับในแต่ละลิสต์ ไม่ใช่จากคะแนนเดิม',
}

const cutBand = (cut: Cut) => (cut.to === 'llm' ? `${cut.param} = ${cut.k}: ใต้เส้นนี้ LLM ไม่เห็น` : `${cut.param} = ${cut.k}: ใต้เส้นนี้ไม่ได้ไปต่อที่ RRF`)
const kept = (cut: Cut) => (cut.to === 'llm' ? 'ส่งต่อให้ LLM' : 'ไปต่อที่ RRF')

function Lexical({ lexical }: { lexical: NonNullable<PayloadOf<'ranking'>['lexical']> }) {
  return (
    <div className="mb-3">
      <p className="flex flex-wrap items-center gap-x-3 text-[13px] text-mute">
        <TypeTag type="query">คำในคำถาม</TypeTag>
        <span>ตัดคำไว้ล่วงหน้าด้วย {lexical.tokenizer} เบราว์เซอร์ไม่ได้ตัดคำเอง · df = จำนวน chunk ที่มีคำนั้น</span>
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5" data-testid="query-terms">
        {lexical.terms.map((t) => (
          <li key={t.text}>
            <TermChip term={t} detail={`df ${t.df} · idf ${t.idf.toFixed(2)}`} />
          </li>
        ))}
      </ul>
    </div>
  )
}

// Every chunk as a mark on one score axis, best first. With a cut, a band splits the list: rows below it stay on
// screen, hollow and muted, with the reason they were dropped.
export function RankingScene({ payload, animate, speed }: SceneProps<'ranking'>) {
  const { fade, move, secs } = useTempo(animate, speed)
  const { lo, hi } = scoreAxis(payload.rows.map((r) => r.score))
  const at = (score: number) => `${((score - lo) / (hi - lo)) * 100}%`
  const { cut, reorder, lexical } = payload
  const scoring = cut === null && reorder === undefined // bars grow only when the scores themselves are the news
  // A reorder plays in place: rows land in the order they arrived in, then re-sort by the new scores. The first
  // render shows the arrival order; an effect settles it, so the resting picture depends on the payload alone.
  const reordering = animate && reorder?.on === true
  const [settled, setSettled] = useState(!reordering)
  useEffect(() => setSettled(true), [])
  const rows = settled ? payload.rows : [...payload.rows].sort((a, b) => (a.before ?? a.rank) - (b.before ?? b.rank))
  // Rows move only when this step reorders them. Any other ranking starts where it is: a parallel retriever's list did
  // not come from the list before it, and a reorder that is switched off changes no data.
  const layout = reordering && settled ? { duration: secs(0.6), delay: secs(0.4) } : { duration: 0 }

  return (
    <div>
      {lexical && <Lexical lexical={lexical} />}
      {reorder && (
        <p className="mb-2 rounded-md bg-faint px-3 py-1.5 text-[14px]" data-testid="reorder">
          {reorder.on
            ? `เรียงใหม่ด้วย ${reorder.by} · "เดิม #" คืออันดับที่ได้จาก ${reorder.from}`
            : `rerank ปิดอยู่: ลำดับจาก ${reorder.from} ส่งต่อไปตามเดิม เปิดได้ที่แผงปรับค่าด้านบน`}
        </p>
      )}
      <p className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
        <TypeTag type="score">{payload.metric}</TypeTag>
        <span>
          แกนเริ่มที่ {lo.toFixed(2)}
          {lo !== 0 ? ' ไม่ใช่ 0' : ''} และจบที่ {hi.toFixed(2)}
          {lo !== 0 ? ' ความยาวเส้นจึงไม่ได้เป็นสัดส่วนกับคะแนน ให้ดูอันดับเป็นหลัก' : ''}
        </span>
      </p>
      <div className="relative max-h-[34rem] overflow-y-auto border-t-[1.5px] border-ink" tabIndex={0} aria-label="chunks เรียงตามคะแนน">
        <div
          aria-hidden="true"
          className="sticky top-0 z-10 hidden grid-cols-[minmax(0,340px)_1fr_64px] gap-4 bg-white py-0.5 text-[12px] tabular-nums text-mute md:grid"
        >
          <span />
          <span className="flex justify-between">
            <span>{lo.toFixed(2)}</span>
            <span>{hi.toFixed(2)}</span>
          </span>
          <span />
        </div>
        <ol>
          {rows.map((row, i) => {
            const dropped = cut !== null && row.rank > cut.k
            const changing = fade && cut !== null && dropped // this step's change: a kept-looking row becomes dropped
            return (
              <li key={row.id}>
                {cut !== null && row.rank === cut.k + 1 && (
                  <motion.div
                    initial={fade ? { opacity: 0 } : false}
                    animate={{ opacity: 1 }}
                    transition={{ duration: secs(0.4) }}
                    className="flex justify-between gap-3 bg-accent-soft px-2.5 py-1 text-[13px] font-semibold text-accent"
                    data-testid="cut"
                  >
                    <span>{cutBand(cut)}</span>
                    <span className="hidden sm:inline">ตัดทิ้ง {payload.rows.length - cut.k} chunks</span>
                  </motion.div>
                )}
                <motion.div
                  layoutId={chunkLayoutId(row.id)}
                  layout="position"
                  transition={{ layout }}
                  data-chunk={row.id}
                  data-dropped={dropped || undefined}
                  initial={changing ? { color: COLORS.ink } : false}
                  animate={{ color: dropped ? COLORS.mute : COLORS.ink }}
                  className="grid grid-cols-[minmax(0,1fr)_64px] items-center gap-x-2.5 gap-y-0.5 border-b border-line py-1.5 md:grid-cols-[minmax(0,340px)_1fr_64px] md:gap-x-4"
                >
                  <div className="col-span-2 min-w-0 text-[14px] leading-[1.6] md:col-span-1">
                    <span className="block truncate">
                      {settled ? row.rank : (row.before ?? row.rank)}. {row.docTitle} <span className="text-[12px] text-mute">{row.id}</span>
                      {row.before !== undefined && (
                        <span className="ml-1.5 text-[12px] text-mute" data-testid="before">
                          {row.before === row.rank ? `เดิม #${row.before}` : `เดิม #${row.before} ${row.before > row.rank ? '↑' : '↓'}`}
                        </span>
                      )}
                    </span>
                    {dropped && cut ? (
                      <motion.span
                        className="block truncate text-mute"
                        initial={changing ? { opacity: 0 } : false}
                        animate={{ opacity: 1 }}
                        transition={{ delay: secs(0.3), duration: secs(0.3) }}
                      >
                        ตัดออก: อันดับ {row.rank} เกิน {cut.param} = {cut.k}
                      </motion.span>
                    ) : row.matched ? (
                      <span className="flex flex-wrap items-center gap-1 py-0.5 text-[12px] text-mute">
                        ตรงกับ
                        {row.matched.map((t) => (
                          <TermChip key={t} term={{ text: t, code: lexical?.terms.find((q) => q.text === t)?.code ?? false }} small />
                        ))}
                      </span>
                    ) : (
                      <span className="block truncate text-mute">{row.text}</span>
                    )}
                  </div>
                  <div className="relative h-[22px]" aria-hidden="true">
                    <motion.i
                      className="absolute top-[10px] left-0 h-[2px]"
                      initial={
                        scoring && move
                          ? { width: '0%', backgroundColor: COLORS.score }
                          : changing
                            ? { backgroundColor: COLORS.score }
                            : false
                      }
                      animate={{ width: at(row.score), backgroundColor: dropped ? COLORS.dropLine : COLORS.score }}
                      transition={{ delay: scoring ? secs(Math.min(i, 20) * 0.06) : 0, duration: secs(0.6) }}
                    >
                      <motion.span
                        className="absolute top-[-7px] right-[-8px] size-4 rounded-full border-2"
                        initial={changing ? { backgroundColor: COLORS.score, borderColor: COLORS.score } : false}
                        animate={{
                          backgroundColor: dropped ? COLORS.white : COLORS.score,
                          borderColor: dropped ? COLORS.dropDot : COLORS.score,
                        }}
                        transition={{ duration: secs(0.5) }}
                      />
                    </motion.i>
                  </div>
                  <div className={`text-right text-[15px] tabular-nums ${dropped ? '' : 'font-semibold'}`}>
                    <span className="sr-only">คะแนน </span>
                    {formatScore(row.score)}
                  </div>
                </motion.div>
              </li>
            )
          })}
        </ol>
        {lexical && lexical.unmatched > 0 && (
          <p className="border-b border-line py-1.5 text-[14px] text-mute">อีก {lexical.unmatched} chunks ไม่มีคำจากคำถามเลย BM25 = 0 จึงไม่ถูกค้นเจอ</p>
        )}
      </div>
      <p className="mt-2 text-[13px] text-mute">
        <TypeIcon type="score" className="mr-1.5 inline align-[-1px]" />
        {cut ? `จุดทึบ = ${kept(cut)} · จุดกลวง = ถูกตัดทิ้ง · ` : ''}
        {BASIS[payload.basis]}
      </p>
    </div>
  )
}
