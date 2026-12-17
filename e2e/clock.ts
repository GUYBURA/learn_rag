import { expect, type Page } from '@playwright/test'

// Tests that wait for the player or for an animation drive time themselves, so a loaded machine cannot make them
// late: a wall-clock sleep (waitForTimeout) is a guess about how fast the CPU is.

// Opens `url` with fake timers paused once the page is ready: the player's clock and every requestAnimationFrame
// animation move only when the test calls page.clock.runFor (install() alone lets time keep flowing).
export async function openWithFrozenClock(page: Page, url: string): Promise<void> {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto(url)
  // The URL param is written by an effect that runs after Transport's key listener is attached.
  await expect.poll(() => new URL(page.url()).searchParams.get('step')).not.toBeNull()
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
}

// Plays the current step's animation to its end state on a page opened with openWithFrozenClock. motion runs some
// animations on requestAnimationFrame, which the fake clock drives (20 s of fake time is several times a step at 1x).
// Others it hands to the Web Animations API with a start time read from the fake clock, while the document timeline
// keeps real time, so they would not start for a minute: those are finished outright, as a screenshot with
// animations: 'disabled' would. Finishing one can start the next, so repeat until none is left.
export async function finishAnimations(page: Page): Promise<void> {
  for (let round = 0; round < 10; round++) {
    await page.clock.runFor(20_000)
    const left = await page.evaluate(() => {
      const finite = document.getAnimations().filter((a) => a.playState !== 'finished' && a.effect?.getComputedTiming().endTime !== Infinity)
      for (const a of finite) a.finish()
      return finite.length
    })
    if (left === 0) return
  }
  throw new Error('animations kept starting after 10 rounds')
}
