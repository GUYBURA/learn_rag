import type { Step } from './types'

export const SPEEDS = [0.5, 1, 2] as const
export type Speed = (typeof SPEEDS)[number]

// Invariant kept by every transition: `playing` implies the current step is not the last one.
export type PlayerState = {
  steps: readonly Step[]
  index: number
  status: 'paused' | 'playing'
  speed: Speed
  animate: boolean // true only right after moving forward by exactly one step
}

export type PlayerAction =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'toggle' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'tick' } // the clock: the current step's duration has elapsed
  | { type: 'seek'; index: number }
  | { type: 'jump'; stepId: string }
  | { type: 'speed'; speed: Speed }
  | { type: 'rerun'; steps: readonly Step[] } // params changed and run() produced a new trace

function indexOf(steps: readonly Step[], stepId: string | null | undefined): number {
  const found = stepId == null ? -1 : steps.findIndex((s) => s.id === stepId)
  return found === -1 ? 0 : found
}

function lastIndex(state: PlayerState): number {
  return state.steps.length - 1
}

function settle(state: PlayerState): PlayerState {
  return state.status === 'playing' && state.index >= lastIndex(state) ? { ...state, status: 'paused' } : state
}

function moveTo(state: PlayerState, target: number): PlayerState {
  const index = Math.min(Math.max(target, 0), lastIndex(state))
  // Staying put returns the same object, so re-syncing from the URL does not cancel a running animation.
  if (index === state.index) return settle(state)
  return settle({ ...state, index, animate: index === state.index + 1 })
}

function play(state: PlayerState): PlayerState {
  if (state.steps.length < 2) return state
  const restarted = state.index >= lastIndex(state) ? { ...state, index: 0, animate: false } : state
  return { ...restarted, status: 'playing' }
}

export function initPlayer(steps: readonly Step[], stepId?: string | null): PlayerState {
  if (steps.length === 0) throw new Error('a trace needs at least one step')
  return { steps, index: indexOf(steps, stepId), status: 'paused', speed: 1, animate: false }
}

export function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case 'play':
      return play(state)
    case 'pause':
      return { ...state, status: 'paused' }
    case 'toggle':
      return state.status === 'playing' ? { ...state, status: 'paused' } : play(state)
    case 'next':
    case 'tick':
      return moveTo(state, state.index + 1)
    case 'prev':
      return moveTo(state, state.index - 1)
    case 'seek':
      return moveTo(state, action.index)
    case 'jump': {
      const index = state.steps.findIndex((s) => s.id === action.stepId)
      return index === -1 ? state : moveTo(state, index)
    }
    case 'speed':
      return { ...state, speed: action.speed }
    case 'rerun': {
      if (action.steps.length === 0) throw new Error('a trace needs at least one step')
      const currentId = state.steps[state.index]?.id
      return settle({ ...state, steps: action.steps, index: indexOf(action.steps, currentId), animate: false })
    }
  }
}

export function currentStep(state: PlayerState): Step {
  const step = state.steps[state.index]
  if (!step) throw new Error(`no step at index ${state.index}`)
  return step
}

// The step a click on a stage opens. A stage a loop visits once per round opens in the round being shown, or, from
// outside the loop, in the nearest round: the first from before the loop, the last from after it.
export function stepForNode(steps: readonly Step[], index: number, nodeId: string): Step | undefined {
  const here = steps[index]
  const candidates = steps.map((step, i) => ({ step, i })).filter(({ step }) => step.nodeId === nodeId)
  const sameRound = here?.iteration !== undefined && candidates.find(({ step }) => step.iteration === here.iteration)
  if (sameRound) return sameRound.step
  return candidates.reduce<{ step: Step; i: number } | undefined>((best, c) => (!best || Math.abs(c.i - index) < Math.abs(best.i - index) ? c : best), undefined)?.step
}

// The step a click on round `round` opens: the stage being shown, in that round, or the round's first stage when the
// stage being shown is outside the loop.
export function stepForRound(steps: readonly Step[], index: number, round: number): Step | undefined {
  const nodeId = steps[index]?.nodeId
  return steps.find((s) => s.iteration === round && s.nodeId === nodeId) ?? steps.find((s) => s.iteration === round)
}
