import { motion } from 'motion/react'
import type { StepPayload } from '../engine/types'

type Props = { payload: Extract<StepPayload, { kind: 'document' }>; animate: boolean }

// Placeholder scene for exercising the player: shows one source document. Phase 1 replaces it with real scenes.
export function DocumentScene({ payload, animate }: Props) {
  return (
    <motion.article
      initial={animate ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="space-y-3"
    >
      <h2 className="text-xl font-semibold">{payload.title}</h2>
      <p className="whitespace-pre-line">{payload.text}</p>
    </motion.article>
  )
}
