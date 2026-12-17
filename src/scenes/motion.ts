import { useReducedMotion } from 'motion/react'
import type { PayloadKind, PayloadOf } from '../engine/types'

export type SceneProps<K extends PayloadKind> = {
  payload: PayloadOf<K>
  animate: boolean // true only right after moving forward by exactly one step; otherwise show the end state
  speed: number // player speed, so an animation fits inside its step at 0.5x, 1x and 2x
}

// What a scene may animate right now. With reduced motion, fades stay (they carry no movement) and movement goes.
export function useTempo(animate: boolean, speed: number) {
  const reduced = useReducedMotion() ?? false
  return {
    fade: animate,
    move: animate && !reduced,
    secs: (seconds: number) => seconds / speed,
  }
}

// layoutId of a chunk, the same in every scene, so one chunk is one object for the whole trace.
export const chunkLayoutId = (chunkId: string) => `chunk:${chunkId}`

export const formatInt = (n: number) => n.toLocaleString('en-US')
// Four decimals, or scientific notation for a score too small for them (7.9e-5), so it never reads as 0.0000.
export const formatScore = (n: number) => (n !== 0 && Math.abs(n) < 0.0001 ? n.toExponential(1) : n.toFixed(4))
