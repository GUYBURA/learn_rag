import { describe, expect, it } from 'vitest'
import { currentStep, initPlayer, playerReducer, stepForNode, stepForRound, type PlayerAction, type PlayerState } from './player'
import type { Step } from './types'

const step = (id: string): Step => ({
  id,
  nodeId: 'n',
  provenance: 'scripted',
  durationMs: 1000,
  payload: { kind: 'document', title: id, text: id },
})

const steps = ['a', 'b', 'c', 'd'].map(step)

const run = (state: PlayerState, ...actions: PlayerAction[]) => actions.reduce(playerReducer, state)
const id = (state: PlayerState) => currentStep(state).id

describe('initPlayer', () => {
  it('opens paused on the first step at 1x', () => {
    const s = initPlayer(steps)
    expect([id(s), s.status, s.speed, s.animate]).toEqual(['a', 'paused', 1, false])
  })

  it('opens on the step named in the URL, or the first step if the id is unknown', () => {
    expect(id(initPlayer(steps, 'c'))).toBe('c')
    expect(id(initPlayer(steps, 'nope'))).toBe('a')
  })
})

describe('navigation', () => {
  it('next and prev move one step and clamp at both ends', () => {
    const s = initPlayer(steps)
    expect(id(run(s, { type: 'next' }, { type: 'next' }))).toBe('c')
    expect(id(run(s, { type: 'prev' }))).toBe('a')
    expect(id(run(s, { type: 'seek', index: 99 }))).toBe('d')
    expect(id(run(s, { type: 'seek', index: 3 }, { type: 'next' }))).toBe('d')
  })

  it('jumps by step id and ignores unknown ids', () => {
    const s = initPlayer(steps)
    expect(id(run(s, { type: 'jump', stepId: 'c' }))).toBe('c')
    expect(id(run(s, { type: 'jump', stepId: 'zzz' }))).toBe('a')
  })
})

describe('animate', () => {
  const at = (index: number) => run(initPlayer(steps), { type: 'seek', index })

  it('is true only after moving forward by exactly one step', () => {
    expect(run(at(1), { type: 'next' }).animate).toBe(true)
    expect(run(at(1), { type: 'tick' }).animate).toBe(true)
    expect(run(at(1), { type: 'seek', index: 2 }).animate).toBe(true)
  })

  it('is false for going back, jumping, staying put, and reruns', () => {
    expect(run(at(2), { type: 'prev' }).animate).toBe(false)
    expect(run(at(0), { type: 'seek', index: 2 }).animate).toBe(false)
    expect(run(at(1), { type: 'jump', stepId: 'd' }).animate).toBe(false)
    expect(run(at(3), { type: 'next' }).animate).toBe(false)
    expect(run(at(1), { type: 'next' }, { type: 'rerun', steps }).animate).toBe(false)
  })

  it('is cleared by the first jump after a forward step', () => {
    expect(run(at(0), { type: 'next' }, { type: 'seek', index: 0 }).animate).toBe(false)
  })

  it('survives a jump to the step it is already on (URL re-sync)', () => {
    const forward = run(at(0), { type: 'next' })
    expect(playerReducer(forward, { type: 'jump', stepId: 'b' })).toBe(forward)
  })
})

describe('play and the clock', () => {
  it('ticks through every step and pauses on arriving at the last one', () => {
    let s = run(initPlayer(steps), { type: 'play' })
    const seen = [id(s)]
    while (s.status === 'playing') {
      s = playerReducer(s, { type: 'tick' })
      seen.push(id(s))
    }
    expect(seen).toEqual(['a', 'b', 'c', 'd'])
    expect(s.status).toBe('paused')
  })

  it('play on the last step restarts from the first without animating', () => {
    const s = run(initPlayer(steps, 'd'), { type: 'play' })
    expect([id(s), s.status, s.animate]).toEqual(['a', 'playing', false])
  })

  it('toggle switches between playing and paused', () => {
    const s = initPlayer(steps)
    expect(run(s, { type: 'toggle' }).status).toBe('playing')
    expect(run(s, { type: 'toggle' }, { type: 'toggle' }).status).toBe('paused')
  })

  it('seeking to the last step while playing pauses', () => {
    expect(run(initPlayer(steps), { type: 'play' }, { type: 'seek', index: 3 }).status).toBe('paused')
  })

  it('a one-step trace never plays', () => {
    expect(run(initPlayer([step('only')]), { type: 'play' }).status).toBe('paused')
  })

  it('changes speed without moving', () => {
    const s = run(initPlayer(steps, 'b'), { type: 'speed', speed: 2 })
    expect([id(s), s.speed]).toEqual(['b', 2])
  })
})

describe('rerun', () => {
  it('stays on the same step id when it still exists, even at a new index', () => {
    const s = run(initPlayer(steps, 'c'), { type: 'rerun', steps: [step('x'), ...steps] })
    expect([id(s), s.index]).toEqual(['c', 3])
  })

  it('goes to the first step when the step id is gone', () => {
    const s = run(initPlayer(steps, 'c'), { type: 'rerun', steps: [step('x'), step('y')] })
    expect(id(s)).toBe('x')
  })
})

describe('determinism', () => {
  it('the same actions from the same start give the same state', () => {
    const actions: PlayerAction[] = [{ type: 'play' }, { type: 'tick' }, { type: 'prev' }, { type: 'speed', speed: 0.5 }, { type: 'next' }]
    expect(run(initPlayer(steps), ...actions)).toEqual(run(initPlayer(steps), ...actions))
  })
})

describe('opening a stage or a round of a loop', () => {
  const at = (id: string, nodeId: string, iteration?: number): Step => ({
    id,
    nodeId,
    ...(iteration !== undefined && { iteration }),
    provenance: 'live',
    durationMs: 1000,
    payload: { kind: 'document', title: id, text: id },
  })
  const steps = [at('embed', 'embed'), at('i1-think', 'think', 1), at('i1-judge', 'judge', 1), at('i2-think', 'think', 2), at('i2-judge', 'judge', 2), at('prompt', 'prompt')]
  const index = (id: string) => steps.findIndex((s) => s.id === id)

  it('opens a loop stage in the round being shown', () => {
    expect(stepForNode(steps, index('i2-judge'), 'think')?.id).toBe('i2-think')
    expect(stepForNode(steps, index('i1-think'), 'judge')?.id).toBe('i1-judge')
  })

  it('from outside the loop, opens the nearest round: the first from before, the last from after', () => {
    expect(stepForNode(steps, index('embed'), 'judge')?.id).toBe('i1-judge')
    expect(stepForNode(steps, index('prompt'), 'think')?.id).toBe('i2-think')
    expect(stepForNode(steps, index('i1-think'), 'prompt')?.id).toBe('prompt')
  })

  it('opens a round on the stage being shown, or on its first stage from outside the loop', () => {
    expect(stepForRound(steps, index('i1-judge'), 2)?.id).toBe('i2-judge')
    expect(stepForRound(steps, index('prompt'), 1)?.id).toBe('i1-think')
    expect(stepForRound(steps, index('prompt'), 3)).toBeUndefined()
  })
})
