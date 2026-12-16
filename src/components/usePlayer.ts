import { useEffect, useReducer } from 'react'
import { useNavigationType, useSearchParams } from 'react-router'
import { currentStep, initPlayer, playerReducer } from '../engine/player'
import type { Step } from '../engine/types'

// The player's only clock, and the bridge between player state and the `step` URL param.
// `steps` must keep its identity until the trace really changes; a new array means run() produced a new trace.
export function usePlayer(steps: readonly Step[]) {
  const [params, setParams] = useSearchParams()
  const urlStep = params.get('step')
  const navigation = useNavigationType()
  const [state, dispatch] = useReducer(playerReducer, urlStep, (id) => initPlayer(steps, id))
  const step = currentStep(state)

  useEffect(() => {
    if (steps !== state.steps) dispatch({ type: 'rerun', steps })
  }, [steps, state.steps])

  useEffect(() => {
    if (state.status !== 'playing') return
    const timer = setTimeout(() => dispatch({ type: 'tick' }), step.durationMs / state.speed)
    return () => clearTimeout(timer)
  }, [state.status, state.speed, step])

  // State -> URL. Replace, so stepping does not flood the history.
  useEffect(() => {
    setParams(
      (prev) => {
        if (prev.get('step') === step.id) return prev
        const next = new URLSearchParams(prev)
        next.set('step', step.id)
        return next
      },
      { replace: true },
    )
  }, [step.id, setParams])

  // URL -> state, for an edited URL or back/forward (a POP). Our own writes are REPLACEs and are skipped: the router
  // applies them in a transition, so after fast key presses a write can land after the player has moved on, and
  // following it would jump the player back.
  useEffect(() => {
    if (navigation === 'POP' && urlStep !== null) dispatch({ type: 'jump', stepId: urlStep })
  }, [urlStep, navigation])

  return { state, dispatch, step }
}
