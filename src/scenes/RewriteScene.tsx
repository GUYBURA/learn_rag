import { motion } from 'motion/react'
import { TypeTag } from '../components/badges'
import { useTempo, type SceneProps } from './motion'

// The question as asked, then the keyword query an LLM rewrote it into for a web search engine.
export function RewriteScene({ payload, animate, speed }: SceneProps<'rewrite'>) {
  const { fade, move, secs } = useTempo(animate, speed)

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1">
          <TypeTag type="query">คำถามเดิม</TypeTag>
        </p>
        <p className="text-[17px]">{payload.question}</p>
      </div>
      <motion.div
        initial={fade ? { opacity: 0, y: move ? 8 : 0 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: secs(0.4), duration: secs(0.4) }}
        className="rounded-md border border-line border-l-4 border-l-llm bg-white px-3 py-2"
        data-testid="rewritten"
      >
        <p className="mb-1 flex flex-wrap items-center gap-x-3 text-[13px] text-mute">
          <TypeTag type="llm">LLM เขียนใหม่เป็นคำค้น</TypeTag>
          <span>{payload.query.id}</span>
        </p>
        <p className="text-[17px] font-medium">{payload.query.text}</p>
      </motion.div>
      <p className="text-[14px] text-mute">
        งานวิจัยให้ ChatGPT เขียนคำถามใหม่เป็นคำค้นไม่เกินสามคำ คั่นด้วยจุลภาค เพราะ search engine หาจากคำสำคัญได้ดีกว่าประโยคยาว คำค้นในเว็บนี้เขียนเตรียมไว้ ไม่ได้เรียก LLM จริง
      </p>
    </div>
  )
}
