import { motion } from 'motion/react'
import { TypeIcon, TypeTag, type DataType } from '../components/badges'
import type { ContextItem, PayloadOf, Round } from '../engine/types'
import { RankingScene } from './RankingScene'
import { WebSearchScene } from './WebSearchScene'
import { chunkLayoutId, formatInt, useTempo, type SceneProps } from './motion'

// Where the agent is: which round of how many, and what the LLM has cost so far.
function RoundLine({ round }: { round: Round }) {
  return (
    <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute" data-testid="round">
      <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent">
        รอบที่ {round.iteration} จากสูงสุด {round.budget}
      </span>
      <span>เรียก LLM ไปแล้ว {round.llmCalls} ครั้ง</span>
    </p>
  )
}

function LlmText({ label, children, testId }: { label: string; children: string; testId: string }) {
  return (
    <div className="rounded-md border border-line border-l-4 border-l-llm bg-white px-3 py-2">
      <p className="mb-1">
        <TypeTag type="llm">{label}</TypeTag>
      </p>
      <p className="text-[17px] leading-[1.7]" data-testid={testId}>
        {children}
      </p>
    </div>
  )
}

// The LLM's thought, then the tool it picked from the ones it is offered, and what it will hand that tool.
export function AgentThinkScene({ payload, animate, speed }: SceneProps<'agent-think'>) {
  const { fade, secs } = useTempo(animate, speed)
  const reveal = (delay: number) => ({ initial: fade ? { opacity: 0 } : false, animate: { opacity: 1 }, transition: { delay: secs(delay), duration: secs(0.4) } })

  return (
    <div className="space-y-4">
      <RoundLine round={payload.round} />
      <motion.div {...reveal(0)}>
        <LlmText label="ความคิดของ LLM" testId="thought">
          {payload.thought}
        </LlmText>
      </motion.div>
      <section aria-label="tool ที่ agent เลือกได้">
        <h3 className="mb-1.5 text-[14px] font-semibold">tool ที่ให้ agent เลือก</h3>
        <ul className="grid gap-2 md:grid-cols-3">
          {payload.tools.map((tool) => {
            const chosen = tool.name === payload.call.tool
            return (
              <motion.li
                key={tool.name}
                initial={fade ? { opacity: 1 } : false}
                animate={{ opacity: chosen ? 1 : 0.9 }}
                transition={{ delay: secs(1), duration: secs(0.4) }}
                data-tool={tool.name}
                data-chosen={chosen || undefined}
                className={`rounded-md border-[1.5px] px-3 py-2 ${chosen ? 'border-accent bg-accent-soft' : 'border-line bg-white'}`}
              >
                <p className="flex items-center justify-between gap-2">
                  <code className="text-[14px] font-semibold">{tool.name}</code>
                  {chosen && <span className="text-[13px] font-semibold text-accent">เลือก</span>}
                </p>
                <p className="text-[14px] text-mute">{tool.description}</p>
              </motion.li>
            )
          })}
        </ul>
      </section>
      <motion.p {...reveal(1.4)} className="flex flex-wrap items-baseline gap-x-2 text-[15px]" data-testid="call">
        <span className="text-mute">เรียก</span>
        <code className="font-semibold">{payload.call.tool}</code>
        <span className="text-mute">ด้วย</span>
        <span className="font-medium">{payload.call.input}</span>
      </motion.p>
      <p className="text-[13px] text-mute">ความคิดและการเลือก tool ในเว็บนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง</p>
    </div>
  )
}

// The product table rows lookup_product returned.
export function ProductTableScene({ payload, animate, speed }: SceneProps<'product-table'>) {
  const { fade, secs } = useTempo(animate, speed)
  return (
    <div>
      <p className="mb-2 flex flex-wrap items-center gap-x-3 text-[13px] text-mute">
        <TypeTag type="external">ตารางสินค้า</TypeTag>
        <span>{payload.rows.length} แถว · ทุกแถวคัดมาจากเอกสารข้อมูลรุ่นสินค้า ส่วนการเลือกแถวเขียนเตรียมไว้</span>
      </p>
      <table className="w-full border-collapse text-left text-[15px]">
        <thead>
          <tr className="border-b-[1.5px] border-ink text-[14px]">
            <th scope="col" className="w-24 px-2 py-1 font-semibold">
              รุ่น
            </th>
            <th scope="col" className="px-2 py-1 font-semibold">
              ข้อมูล
            </th>
          </tr>
        </thead>
        <tbody>
          {payload.rows.map((row, i) => (
            <motion.tr
              key={row.id}
              initial={fade ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ delay: secs(0.2 + i * 0.3), duration: secs(0.3) }}
              data-row={row.id}
              className="border-b border-line align-top"
            >
              <th scope="row" className="px-2 py-1.5 font-semibold whitespace-nowrap">
                {row.product}
              </th>
              <td className="px-2 py-1.5 leading-[1.75]">{row.text}</td>
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The tool the agent called and what it returned, drawn by the scene for that kind of result.
export function ToolCallScene({ payload, animate, speed }: SceneProps<'tool-call'>) {
  const { result } = payload
  return (
    <div className="space-y-3">
      <p className="flex flex-wrap items-baseline gap-x-2 rounded-md bg-faint px-3 py-1.5 text-[15px]" data-testid="tool-call">
        <code className="font-semibold">{payload.tool}</code>
        <span className="text-mute">ได้รับ</span>
        <span className="font-medium">{payload.input}</span>
      </p>
      {result.kind === 'ranking' && <RankingScene payload={result} animate={animate} speed={speed} />}
      {result.kind === 'web-search' && <WebSearchScene payload={result} animate={animate} speed={speed} />}
      {result.kind === 'product-table' && <ProductTableScene payload={result} animate={animate} speed={speed} />}
    </div>
  )
}

const SOURCE: Record<ContextItem['source'], { type: DataType; label: string }> = {
  chunk: { type: 'chunk', label: 'chunk' },
  web: { type: 'external', label: 'หน้าเว็บ' },
  product: { type: 'external', label: 'ตารางสินค้า' },
}

// The context after a round: how long it has grown round by round, then every piece in the order found. This round's
// pieces show in full; earlier ones shrink to a line. A piece found again is listed apart, as it is not added twice.
export function ContextScene({ payload, animate, speed }: SceneProps<'context'>) {
  const { fade, secs } = useTempo(animate, speed)
  const now = payload.round.iteration
  const longest = Math.max(...payload.chars, 1)
  const layout = { duration: animate ? secs(0.5) : 0 }

  return (
    <div className="space-y-4">
      <RoundLine round={payload.round} />
      <section aria-label="ความยาวของ context หลังแต่ละรอบ">
        <h3 className="mb-1 text-[14px] font-semibold">context ยาวขึ้นทุกรอบ</h3>
        <ol className="space-y-1" data-testid="growth">
          {payload.chars.map((n, i) => (
            <li key={i} className="grid grid-cols-[4rem_minmax(0,1fr)_6.5rem] items-center gap-2 text-[14px]">
              <span className={i + 1 === now ? 'font-semibold' : 'text-mute'}>รอบ {i + 1}</span>
              <span className="h-2.5 rounded-sm bg-line">
                <motion.span
                  className={`block h-full rounded-sm ${i + 1 === now ? 'bg-accent' : 'bg-[#98a2b3]'}`}
                  initial={fade && i + 1 === now ? { width: `${((payload.chars[i - 1] ?? 0) / longest) * 100}%` } : false}
                  animate={{ width: `${(n / longest) * 100}%` }}
                  transition={{ duration: secs(0.6) }}
                />
              </span>
              <span className="text-right tabular-nums">{formatInt(n)} ตัวอักษร</span>
            </li>
          ))}
        </ol>
      </section>
      <section aria-label="ข้อมูลใน context">
        <h3 className="mb-1.5 text-[14px] font-semibold">
          context ตอนนี้ {payload.items.length} ชิ้น
        </h3>
        <ol className="space-y-2" data-testid="context">
          {payload.items.map((item, i) => {
            const fresh = item.round === now
            const source = SOURCE[item.source]
            return (
              <motion.li
                key={item.id}
                {...(item.source === 'chunk' && { layoutId: chunkLayoutId(item.id), layout: 'position' as const })}
                initial={fade && fresh ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={{ layout, opacity: { delay: secs(0.2 + i * 0.1), duration: secs(0.3) } }}
                data-item={item.id}
                data-fresh={fresh || undefined}
                className={`rounded-md border bg-white px-3 py-1.5 ${fresh ? 'border-accent' : 'border-line'}`}
              >
                <p className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
                  <span className="rounded-full bg-faint px-2 text-[12px] text-mute">รอบ {item.round}</span>
                  <TypeTag type={source.type}>{source.label}</TypeTag>
                  <span className="font-semibold">{item.title}</span>
                  <span className="text-[12px] text-mute">{item.id}</span>
                  {fresh && <span className="text-[12px] font-semibold text-accent">ใหม่</span>}
                </p>
                <p className={`text-[15px] leading-[1.75] ${fresh ? 'whitespace-pre-wrap' : 'truncate text-mute'}`}>{item.text}</p>
              </motion.li>
            )
          })}
        </ol>
        {payload.repeated.length > 0 && (
          <ul className="mt-2 space-y-1 text-[14px] text-mute" data-testid="repeated">
            {payload.repeated.map((r) => (
              <li key={r.id}>
                <TypeIcon type="chunk" className="mr-1.5 inline align-[-1px]" />
                รอบนี้ได้ {r.title} ({r.id}) มาอีกครั้ง แต่มีอยู่แล้วจากรอบ {r.round} จึงไม่ใส่ซ้ำ
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

const OUTCOMES: { next: PayloadOf<'agent-judge'>['next']; when: string; then: (round: Round) => string }[] = [
  { next: 'answer', when: 'พอแล้ว', then: () => 'ไปประกอบ prompt แล้วตอบ' },
  { next: 'loop', when: 'ยังไม่พอ และยังวนได้อีก', then: (r) => (r.iteration < r.budget ? `วนกลับไปคิดใหม่ในรอบที่ ${r.iteration + 1}` : 'วนกลับไปคิดใหม่อีกรอบ') },
  { next: 'budget-spent', when: 'ยังไม่พอ แต่ครบ max iterations แล้ว', then: () => 'ตอบเท่าที่มี และบอกว่าคำตอบยังไม่ครบ' },
]

// The LLM's judgment of its context, then the three ways a round can end with the one taken marked.
export function AgentJudgeScene({ payload, animate, speed }: SceneProps<'agent-judge'>) {
  const { fade, secs } = useTempo(animate, speed)
  return (
    <div className="space-y-4">
      <RoundLine round={payload.round} />
      <motion.div initial={fade ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: secs(0.4) }}>
        <LlmText label="คำตัดสินของ LLM" testId="judgment">
          {payload.text}
        </LlmText>
      </motion.div>
      <motion.ol
        initial={fade ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ delay: secs(1), duration: secs(0.4) }}
        className="space-y-1"
        aria-label="ทางที่รอบหนึ่งจบได้"
        data-testid="outcomes"
      >
        {OUTCOMES.map((o) => (
          <li
            key={o.next}
            data-next={o.next}
            data-taken={o.next === payload.next || undefined}
            className={`grid gap-x-3 rounded-md px-3 py-1.5 text-[14px] sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] ${
              o.next === payload.next ? 'bg-accent-soft font-semibold text-ink' : 'text-mute'
            }`}
          >
            <span>
              <span aria-hidden="true">{o.next === payload.next ? '→ ' : ''}</span>
              {o.when}
            </span>
            <span>{o.then(payload.round)}</span>
          </li>
        ))}
      </motion.ol>
      <p className="text-[13px] text-mute">คำตัดสินในเว็บนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง ส่วนการนับรอบและการหยุดเมื่อครบ max iterations คำนวณจริง</p>
    </div>
  )
}
