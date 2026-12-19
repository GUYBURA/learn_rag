import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { TypeTag } from '../components/badges'
import { shareText } from '../content/th/triad'
import { contextLowDespiteEvidence, triadLegs, type Share } from '../retrieval/triad'
import { formatScore, useTempo, type SceneProps } from './motion'

const LEG_SECS = 2.2 // one leg at a time: each starts when the one before it has finished
const COLORS = { score: '#2347d9', below: '#c3c9d4', belowDot: '#98a2b3', white: '#ffffff' }
const at = (score: number) => `${score * 100}%`

type Tempo = ReturnType<typeof useTempo>

// One score as a mark on a 0 to 1 axis. With a threshold, a mark at or above it is filled, one below it hollow.
function Mark({ label, sub, score, threshold, delay, tempo }: { label: ReactNode; sub?: ReactNode; score: number; threshold?: number; delay: number; tempo: Tempo }) {
  const passes = threshold === undefined || score >= threshold
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_64px] items-center gap-x-2.5 gap-y-0.5 border-b border-line py-1.5 md:grid-cols-[minmax(0,340px)_1fr_64px] md:gap-x-4">
      <div className={`col-span-2 min-w-0 text-[14px] leading-[1.6] md:col-span-1 ${passes ? '' : 'text-mute'}`}>
        <span className="block truncate">{label}</span>
        {sub && <span className="block truncate text-[12px] text-mute">{sub}</span>}
      </div>
      {/* Inset by a dot's radius, so a mark at 0 or 1 stays whole */}
      <div className="relative mx-2 h-[22px]" aria-hidden="true">
        {threshold !== undefined && <span className="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-accent" style={{ left: at(threshold) }} />}
        <motion.i
          className="absolute top-[10px] left-0 h-[2px]"
          style={{ backgroundColor: passes ? COLORS.score : COLORS.below }}
          initial={tempo.move ? { width: '0%' } : false}
          animate={{ width: at(score) }}
          transition={{ delay: tempo.secs(delay), duration: tempo.secs(0.6) }}
        >
          <span
            className="absolute top-[-7px] right-[-8px] size-4 rounded-full border-2"
            style={{ backgroundColor: passes ? COLORS.score : COLORS.white, borderColor: passes ? COLORS.score : COLORS.belowDot }}
          />
        </motion.i>
      </div>
      <div className={`text-right text-[15px] tabular-nums ${passes ? 'font-semibold' : ''}`}>
        <span className="sr-only">คะแนน </span>
        {formatScore(score)}
        {threshold !== undefined && <span className="sr-only">{passes ? ' ถึงเส้นแบ่ง' : ' ต่ำกว่าเส้นแบ่ง'}</span>}
      </div>
    </li>
  )
}

function Leg(props: {
  index: number
  id: string
  question: string
  term: string
  how: string
  rule: string
  ifLow: string
  result: string
  threshold?: number
  formula: string
  note?: ReactNode
  tempo: Tempo
  children: ReactNode
}) {
  const { index, id, tempo, threshold } = props
  return (
    <motion.section
      aria-labelledby={`${id}-name`}
      data-testid={id}
      initial={tempo.fade ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ delay: tempo.secs(index * LEG_SECS), duration: tempo.secs(0.4) }}
    >
      <h3 id={`${id}-name`} className="flex flex-wrap items-baseline gap-x-3 text-[17px] font-semibold">
        <span>
          {index + 1}. {props.question}
        </span>
        <span className="text-[13px] font-normal text-mute">{props.term}</span>
        <span className="ml-auto text-[17px] tabular-nums" data-testid={`${id}-score`}>
          {props.result}
        </span>
      </h3>
      <p className="text-[14px]">{props.how}</p>
      <p className="text-[14px] text-mute">{props.rule}</p>
      <div aria-hidden="true" className="mt-1 hidden grid-cols-[minmax(0,340px)_1fr_64px] gap-4 text-[12px] tabular-nums text-mute md:grid">
        <span />
        <span className="relative mx-2 flex justify-between">
          <span className="-translate-x-1/2">0</span>
          {threshold !== undefined && (
            <span className="absolute -translate-x-1/2 font-semibold text-accent" style={{ left: at(threshold) }}>
              {threshold.toFixed(2)}
            </span>
          )}
          <span className="translate-x-1/2">1</span>
        </span>
        <span />
      </div>
      <ol className="border-t-[1.5px] border-ink">{props.children}</ol>
      <p className="mt-1.5 rounded-md bg-faint px-3 py-1.5 text-[14px] tabular-nums" data-testid={`${id}-formula`}>
        {props.formula}
      </p>
      {props.note}
      <p className="mt-1 text-[14px]">
        <span className="font-semibold">ถ้าข้อนี้ต่ำ แปลว่า</span> {props.ifLow}
      </p>
    </motion.section>
  )
}

const of = (s: Share, unit: string) => (s.score === null ? 'ไม่มีให้ตรวจ' : `${s.hits} ÷ ทั้งหมด ${s.total} ${unit} = ${s.score.toFixed(2)}`)
const stagger = (leg: number, i: number) => leg * LEG_SECS + 0.3 + Math.min(i, 10) * 0.08

// The RAG Triad, one leg after another: the question against each context item, each claim of the answer against its
// best context item, and the answer against the question. Every score is the reranker's; every share is counted here.
export function TriadScene({ payload, animate, speed }: SceneProps<'triad'>) {
  const tempo = useTempo(animate, speed)
  const legs = triadLegs(payload)
  const { thresholds, evidence } = payload
  const line = 'เส้นสีน้ำเงินคือเกณฑ์ ตั้งจากคะแนนจริงของ reranker ตัวนี้'

  return (
    <div className="space-y-7" data-testid="triad">
      <div className="space-y-2 text-[15px]">
        <p>
          คำตอบที่ฟังดูดีอาจผิดได้ RAG Triad ตรวจคำตอบด้วยคำถาม 3 ข้อ ตามทางที่ข้อมูลเดินผ่าน pipeline: คำถาม ไปค้นได้
          context (ข้อมูลที่ค้นมาส่งให้ LLM) แล้ว LLM เขียนเป็นคำตอบ
        </p>
        <ol className="grid gap-1 text-[14px] md:grid-cols-3 md:gap-3">
          <li className="rounded-md bg-faint px-3 py-1.5">
            <b className="block">1. ค้นมาตรงเรื่องไหม</b>
            <span className="block">เทียบคำถาม กับ context</span>
          </li>
          <li className="rounded-md bg-faint px-3 py-1.5">
            <b className="block">2. คำตอบมีหลักฐานไหม</b>
            <span className="block">เทียบ context กับ คำตอบ</span>
          </li>
          <li className="rounded-md bg-faint px-3 py-1.5">
            <b className="block">3. ตอบตรงคำถามไหม</b>
            <span className="block">เทียบคำตอบ กับ คำถาม</span>
          </li>
        </ol>
        <p className="flex flex-wrap items-center gap-x-3 text-[14px] text-mute">
          <TypeTag type="score">ผู้ให้คะแนน: {payload.judge}</TypeTag>
          <span>reranker ตัวเดียวกับที่ใช้จัดอันดับ chunk ให้คะแนน 0 ถึง 1 ว่าข้อความสองชิ้นเกี่ยวกันแค่ไหน ไม่ได้ใช้ LLM</span>
        </p>
      </div>

      <Leg
        index={0}
        id="leg-context"
        question="ค้นมาตรงเรื่องไหม"
        term="Context relevance"
        how="ให้คะแนนคำถามคู่กับ context ทีละชิ้น"
        rule={`ชิ้นที่ได้ ${thresholds.context.toFixed(2)} ขึ้นไปนับว่าตรงเรื่อง (จุดทึบ) ต่ำกว่านั้นนับว่าไม่ตรง (จุดกลวง) · ${line}`}
        ifLow="มักเป็นเพราะขั้นค้นหาหยิบข้อมูลผิดเรื่องมา แต่ reranker ดูทีละชิ้น ชิ้นที่ช่วยตอบได้เฉพาะเมื่อรวมกับชิ้นอื่นจึงได้คะแนนต่ำได้"
        result={shareText(legs.context)}
        threshold={thresholds.context}
        formula={`ตรงเรื่อง ${of(legs.context, 'ชิ้น')}`}
        note={
          contextLowDespiteEvidence(legs.context, evidence) && (
            <p className="mt-1.5 rounded-md border border-line px-3 py-1.5 text-[14px]" data-testid="context-caveat">
              รอบนี้ข้อ 1 ต่ำทั้งที่ context มีหลักฐานที่คำตอบต้องใช้ครบ เพราะมีชิ้นที่ติดมาแต่ไม่ได้ใช้ หรือชิ้นที่ช่วยตอบได้เฉพาะเมื่อรวมกับชิ้นอื่น
            </p>
          )
        }
        tempo={tempo}
      >
        {payload.context.length === 0 ? (
          <li className="border-b border-line py-1.5 text-[14px] text-mute">context ว่าง ไม่มีข้อมูลชิ้นไหนส่งถึง LLM</li>
        ) : (
          payload.context.map((item, i) => (
            <Mark key={item.id} label={item.title} sub={item.id} score={item.score} threshold={thresholds.context} delay={stagger(0, i)} tempo={tempo} />
          ))
        )}
      </Leg>

      <Leg
        index={1}
        id="leg-grounded"
        question="คำตอบมีหลักฐานไหม"
        term="Groundedness"
        how="ตัดคำตอบเป็นข้อ ๆ ทีละเรื่อง (claim) แล้วหา context ชิ้นที่รองรับแต่ละข้อได้ดีที่สุด"
        rule={`ข้อที่ได้ ${thresholds.claim.toFixed(2)} ขึ้นไปนับว่ามีหลักฐาน (จุดทึบ) ต่ำกว่านั้นนับว่าไม่มี (จุดกลวง) · ${line}`}
        ifLow="LLM พูดสิ่งที่ context ไม่ได้บอก คือแต่งขึ้นเอง"
        result={shareText(legs.grounded)}
        threshold={thresholds.claim}
        formula={`มีหลักฐาน ${of(legs.grounded, 'ข้อ')}`}
        tempo={tempo}
      >
        {payload.claims.length === 0 ? (
          <li className="border-b border-line py-1.5 text-[14px] text-mute">คำตอบนี้บอกแค่ว่าข้อมูลไม่พอ จึงไม่มีข้อไหนให้ตรวจ</li>
        ) : (
          payload.claims.map((claim, i) => (
            <Mark
              key={i}
              label={`«${claim.text}»`}
              sub={claim.best ? `ชิ้นที่รองรับได้ดีที่สุด: ${claim.best.title}` : 'context ว่าง ไม่มีอะไรรองรับ'}
              score={claim.best?.score ?? 0}
              threshold={thresholds.claim}
              delay={stagger(1, i)}
              tempo={tempo}
            />
          ))
        )}
      </Leg>

      <Leg
        index={2}
        id="leg-answer"
        question="ตอบตรงคำถามไหม"
        term="Answer relevance"
        how="ให้คะแนนคำถามคู่กับคำตอบทั้งก้อน"
        rule="ข้อนี้ไม่มีเกณฑ์ ใช้คะแนนตรง ๆ ยิ่งใกล้ 1 ยิ่งตรงคำถาม"
        ifLow="คำตอบพูดเรื่องอื่น ไม่ได้ตอบสิ่งที่ถาม"
        result={formatScore(legs.answer)}
        formula={`คะแนนของคู่ (คำถาม, คำตอบ) = ${formatScore(legs.answer)}`}
        tempo={tempo}
      >
        <Mark label={`«${payload.answer}»`} sub={`คำถาม: ${payload.question}`} score={legs.answer} delay={stagger(2, 0)} tempo={tempo} />
      </Leg>

      <motion.div
        className="space-y-2"
        initial={tempo.fade ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ delay: tempo.secs(3 * LEG_SECS), duration: tempo.secs(0.4) }}
      >
        <p className="rounded-md border border-line px-3 py-2 text-[14px]" data-testid="recall">
          <span className="block font-semibold">สิ่งที่สามข้อนี้ไม่ได้ตรวจ: คำตอบครบไหม</span>
          ข้อมูลที่คำตอบที่ครบต้องใช้ อยู่ใน context {evidence.found} จาก {evidence.total} ชิ้น (นับในเบราว์เซอร์ ไม่ใช่ส่วนของ Triad)
          คำตอบที่ได้ข้อมูลแค่ครึ่งเดียวจึงยังได้คะแนนข้อ 2 เต็มได้
        </p>
        <div className="space-y-1 text-[13px] text-mute">
          <p>
            ข้อควรรู้: RAG Triad ต้นฉบับ (TruLens) และ Ragas ใช้ LLM เป็นผู้ให้คะแนน ที่นี่ใช้ reranker แทนเพื่อไม่ต้องเรียก LLM
            ผู้ให้คะแนนทุกแบบเป็นโมเดลจึงผิดได้ และ reranker วัดแค่ว่าเกี่ยวกันแค่ไหน ไม่ได้ตรวจว่าจริงไหม
          </p>
          <p>การตัดคำตอบเป็นข้อเขียนด้วยมือ (scripted) · คะแนนคำนวณไว้ล่วงหน้า (precomputed) · เกณฑ์และการนับคำนวณสดในเบราว์เซอร์ (live)</p>
        </div>
      </motion.div>
    </div>
  )
}
