import { motion } from 'motion/react'
import { TypeTag } from '../components/badges'
import { chunkLayoutId, formatInt, useTempo, type SceneProps } from './motion'

const count1 = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`

// The whole prompt, exactly as the LLM receives it: instruction, every chunk in full, then the question.
export function PromptScene({ payload, animate, speed }: SceneProps<'prompt'>) {
  const { fade, secs } = useTempo(animate, speed)
  const layout = { duration: animate ? secs(0.5) : 0 }
  const chunks = payload.parts.filter((p) => p.kind === 'chunk').length
  const web = payload.parts.filter((p) => p.kind === 'web').length
  const products = payload.parts.filter((p) => p.kind === 'product').length
  const reports = payload.parts.filter((p) => p.kind === 'report').length
  const relations = payload.parts.filter((p) => p.kind === 'relation').length
  const strips = payload.unit === 'strip'
  const count =
    chunks + web + products + reports + relations === 0
      ? 'ไม่มีข้อความใดผ่านเข้ามา LLM ได้แค่คำสั่งกับคำถาม'
      : [
          reports > 0 ? count1(reports, 'community report') : '',
          relations > 0 ? count1(relations, 'relation') : '',
          chunks > 0 ? `${count1(chunks, strips ? 'strip' : 'chunk')}${strips ? ' จากเอกสาร' : ''}` : '',
          products > 0 ? `${products} แถวจากตารางสินค้า` : '',
          web > 0 ? (strips ? `${count1(web, 'strip')} จากเว็บ` : `${web} หน้าเว็บ`) : '',
        ]
          .filter(Boolean)
          .join(' + ')

  return (
    <div>
      <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
        <TypeTag type="llm">prompt ที่ส่งให้ LLM</TypeTag>
        <span>
          {count} · prompt ยาว {formatInt(payload.chars)} ตัวอักษร
        </span>
      </p>
      <div className="space-y-3 rounded-md border border-line bg-faint p-3 sm:p-4" data-testid="prompt">
        {payload.parts.map((part, i) => {
          if (part.kind === 'instruction') {
            return (
              <p key="instruction" className="text-[15px]">
                {part.text}
              </p>
            )
          }
          if (part.kind === 'web') {
            return (
              <motion.section
                key={part.id}
                transition={{ opacity: { delay: secs(i * 0.15), duration: secs(0.3) } }}
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                data-strip={part.id}
                className="rounded-md border border-line border-l-4 border-l-external bg-white px-3 py-2"
              >
                <h3 className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
                  <TypeTag type="external">[{part.number}]</TypeTag>
                  <span className="font-semibold">{part.title}</span>
                  <span className="text-[13px] text-mute">{part.site}</span>
                </h3>
                <p className="whitespace-pre-wrap text-[15px] leading-[1.75]">{part.text}</p>
              </motion.section>
            )
          }
          if (part.kind === 'product') {
            return (
              <motion.section
                key={part.id}
                transition={{ opacity: { delay: secs(i * 0.15), duration: secs(0.3) } }}
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                data-product={part.id}
                className="rounded-md border border-line border-l-4 border-l-external bg-white px-3 py-2"
              >
                <h3 className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
                  <TypeTag type="external">[{part.number}]</TypeTag>
                  <span className="font-semibold">ตารางสินค้า: {part.product}</span>
                </h3>
                <p className="text-[15px] leading-[1.75]">{part.text}</p>
              </motion.section>
            )
          }
          if (part.kind === 'report' || part.kind === 'relation') {
            // Graph RAG's context: written by the LLM at indexing (a community report, or a relation it extracted)
            return (
              <motion.section
                key={part.id}
                transition={{ opacity: { delay: secs(i * 0.15), duration: secs(0.3) } }}
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                data-graph={part.id}
                className="rounded-md border border-line border-l-4 border-l-llm bg-white px-3 py-2"
              >
                <h3 className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
                  <TypeTag type="llm">[{part.number}]</TypeTag>
                  <span className="font-semibold">{part.kind === 'report' ? part.title : `${part.source} → ${part.target}`}</span>
                </h3>
                <p className="text-[15px] leading-[1.75]">{part.kind === 'report' ? part.text : part.label}</p>
              </motion.section>
            )
          }
          if (part.kind === 'question') {
            return (
              <motion.div
                key="question"
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={{ delay: secs(0.15 + i * 0.15), duration: secs(0.4) }}
                className="border-t border-line pt-3"
              >
                <p className="text-[16px] font-medium">
                  <span className="text-query">คำถาม:</span> {part.text}
                </p>
              </motion.div>
            )
          }
          return (
            <motion.section
              key={part.id}
              layoutId={chunkLayoutId(part.id)}
              layout="position"
              transition={{ layout, opacity: { delay: secs(i * 0.15), duration: secs(0.3) } }}
              initial={fade ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              data-chunk={part.id}
              className="rounded-md border border-line border-l-4 border-l-chunk bg-white px-3 py-2"
            >
              <h3 className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
                <TypeTag type="chunk">[{part.number}]</TypeTag>
                <span className="font-semibold">{part.docTitle}</span>
              </h3>
              <p className="whitespace-pre-wrap text-[15px] leading-[1.75]">{part.text}</p>
            </motion.section>
          )
        })}
      </div>
    </div>
  )
}
