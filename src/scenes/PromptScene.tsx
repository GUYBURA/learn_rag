import { motion } from 'motion/react'
import { TypeTag } from '../components/badges'
import { chunkLayoutId, formatInt, useTempo, type SceneProps } from './motion'

// The whole prompt, exactly as the LLM receives it: instruction, every chunk in full, then the question.
export function PromptScene({ payload, animate, speed }: SceneProps<'prompt'>) {
  const { fade, secs } = useTempo(animate, speed)
  const layout = { duration: animate ? secs(0.5) : 0 }
  const chunks = payload.parts.filter((p) => p.kind === 'chunk').length

  return (
    <div>
      <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-mute">
        <TypeTag type="llm">prompt ที่ส่งให้ LLM</TypeTag>
        <span>
          {chunks} chunks · prompt ยาว {formatInt(payload.chars)} ตัวอักษร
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
          if (part.kind === 'question') {
            return (
              <motion.div
                key="question"
                initial={fade ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={{ delay: secs(0.3 + chunks * 0.15), duration: secs(0.4) }}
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
