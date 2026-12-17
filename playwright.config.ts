import { defineConfig } from '@playwright/test'

const port = 4179

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Each worker runs its own real Chrome. Playwright's default (half the logical cores, 7 on the 14-thread laptop this
  // was measured on) made the first page of a worker take up to 23 s to load while all browsers started at once, and
  // the suite failed 1 to 4 tests a run, never the same ones. Three workers finished the suite in 3.4 min against
  // 3.0 min at seven, with no failures: the extra workers mostly compete for the same CPU.
  workers: 3,
  // A cold page parses the 1.5 MB fixtures chunk before it renders: about 0.5 s on an idle machine, several seconds on
  // a busy one. These budgets cover that; nothing waits on them for animations, which run on the fake clock (e2e/clock.ts).
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}`, channel: 'chrome' },
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
