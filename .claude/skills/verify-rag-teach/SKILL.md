---
name: verify-rag-teach
description: Drive the real rag-teach site (static Vite/React RAG teaching app, routes /rag/naive|hybrid|corrective|agentic|graph|compare) in real Chrome on a frozen clock and capture proof - screenshot, scene text, ARIA snapshot, URL state - at desktop and 360px. Use to prove a UI, scene, pipeline, URL or copy change works in the built app, beyond what pnpm check and the e2e suite assert.
---

# Verify rag-teach

The app is a fully static site: no backend, no login, no database. All data is in the bundle (`src/data/generated/fixtures.json`). The whole state lives in the URL, so a URL is a complete, replayable test case. Read `features/README.md` before driving, then the feature file that matches the change.

Run every command from the repo root. Paths below are relative to it.

## Launch

Verify the production build, not `pnpm dev`: it is what deploys, and it is what the e2e suite drives.

```bash
pnpm build                                     # ~2 s after tsc; must pass first
pnpm preview --port 4180 --strictPort          # start as a background task; keep its task id
```

- Ready when `Local:   http://localhost:4180/` is printed and Doctor passes.
- Port 4180 is ours. 4179 belongs to `pnpm test:e2e` (its own build + preview), 5173 to `pnpm dev`. `--strictPort` makes a busy port fail instead of silently moving.
- Rebuild after every source change: preview serves `dist/` as it was built.
- No seed data or migrations: an empty browser profile is the clean state, and every drive opens a fresh one.

## Doctor

```bash
node .claude/skills/verify-rag-teach/scripts/doctor.mjs --port 4180 [--root <checkout that built dist/>]
```

Read-only. Checks: `dist/` exists and is newer than every file in `src/` and `web/`; the server answers; it serves this app (Thai `<title>`); a deep link returns 200 (SPA fallback); the app actually renders in Chrome with no page error (stale fixtures pass every HTTP check and still render a blank page). Prints the PID listening on the port: it must be the preview you started. Exit 0 = worth driving. Run it first, and again whenever a drive looks wrong.

## Drive

```bash
node .claude/skills/verify-rag-teach/scripts/drive.mjs --path "<route+query>" \
  [--click "<role>=<accessible name>"] [--keys ArrowRight,ArrowRight] [--play] \
  [--width 1280|360] [--out .verify-evidence/<run>] [--label <name>] [--port 4180]
```

- Opens real Chrome (`channel: 'chrome'`, same as `playwright.config.ts`) with Playwright's fake clock paused after the page is ready. Time moves only when the script runs it, so a loaded machine cannot make it flaky. Every animation is played to its end state before evidence is taken (the same method as `e2e/clock.ts`).
- Order: `--click` once, then each `--keys` press (animation finished after each), then `--play` (clicks `เล่น`, runs the clock until `step` stops changing).
- Fails loudly with the first page error if the app throws on load.
- For anything the flags cannot express (dragging a slider, a sequence of clicks), copy `drive.mjs` into the run folder and extend it. Keep the frozen clock and `finishAnimations`.

Stable handles (Thai accessible names are exact strings):

| What | Handle |
|---|---|
| Step title | `#scene-heading`, text `"<n>. <title>"` |
| Scene area | `getByTestId('scene')` |
| Provenance badge | `getByTestId('provenance')`: `live` / `precomputed` / `scripted` |
| Step announcement | `[aria-live="polite"]`, text `ขั้นที่ <n> จาก <total>: <title>` |
| Transport | group `ควบคุมการเล่น`; buttons `ขั้นก่อนหน้า`, `เล่น` / `หยุดชั่วคราว`, `ขั้นถัดไป`; slider `เลื่อนไปยังขั้น`; group `ความเร็ว` (`0.5x` `1x` `2x`) |
| Keys | `Space` play/pause, `ArrowLeft`, `ArrowRight` |
| FlowMap | `getByTestId('flowmap')`, nav `ขั้นตอนของ pipeline`; click a node to jump |
| Explain panel | `getByTestId('explain')`, region `คำอธิบายขั้นนี้` |
| Answer, verdict | `getByTestId('answer')`, `getByTestId('verdict')` |
| Param controls | group `ปรับค่า`; sliders and fieldsets named by their label: `chunk size`, `top-k`, `top-n ต่อ retriever`, `RRF k`, `rerank`, `lower`, `upper`, `max iterations`, `search`, `community level` |
| Compare sides | `getByTestId('side-a')`, `side-b`; LLM call count `getByTestId('calls')` |

URL params (all optional; invalid values fall back to defaults and are rewritten into the URL):

| Route | Params |
|---|---|
| every pipeline | `q` = `battery` `error-code` `not-in-corpus` `multi-hop` `themes`; `step` = step id |
| `/rag/naive` | `chunkSize` = `S` `M` `L`; `topK` 1-8 (default 2) |
| `/rag/hybrid` | `perRetriever` (default 5), `rrfK` 1-100 (default 60), `rerank` = `on` `off` (default off) |
| `/rag/corrective` | `lower`, `upper` (lower < upper; defaults 0.15 / 0.60) |
| `/rag/agentic` | `maxIter` 1-4 |
| `/rag/graph` | `mode` = `local` `global`; `level` = `0` (coarse) `1` (fine) |
| `/rag/compare` | `q`, `a`, `b` = pipeline ids |

Step ids are in each `src/pipelines/<id>/index.ts`; agent steps carry a round prefix (`i2-act`). The `step` value in the drive's JSON output is the ground truth.

## Evidence

Each drive writes to `--out` (default `.verify-evidence/<timestamp>/`):

- `<label>.json`: final URL (the full state), step, heading, aria-live text, provenance, answers, verdicts, horizontal overflow in px
- `<label>.png`: full-page screenshot after animations end
- `<label>.scene.txt`: the scene's text (compare page: whole body)
- `<label>.aria.yml`: ARIA snapshot of the page

`.verify-evidence/` ignores itself (its own `.gitignore`), so proof never lands in a commit.

Proof standards:

- Drive the user path: keys, clicks, a pasted URL. Never set React state or call `run()` from a drive and call it UI proof.
- Capture the action and the result: the JSON records the URL before and after, so name the starting `--path` in your report.
- Rule 4 of AGENTS.md (picture is a pure function of `(trace, stepIndex)`) is proved by two drives that reach the same step two ways, one by keys and one by deep link, and `diff`ing their `.scene.txt` (plus looking at both PNGs).
- Every visual change: one drive at `--width 1280` and one at `--width 360`, `horizontalOverflow` must be 0, and look at both PNGs yourself.
- Numbers on screen are real computations; when a change touches one, compare it against the unit test or fixture it comes from, not against what you expected.

## Cleanup

- Stop the preview by the background task id you started it with. Never kill by process name: `pnpm test:e2e` or the user may run their own `vite` or `node` at the same time.
- If you made a git worktree for the run, `git worktree remove --force <path>` after stopping its preview.
- Leave `.verify-evidence/` alone: it is the proof. Delete a run folder only when the user says so.

## Gotchas

- **Blank page, `step` never appears:** a page error, almost always `fixtures are stale; run uv run --project tools build-fixtures`. Doctor shows it. This happens mid-way through data work (`data/source/` or `tools/` edited, fixtures not rebuilt). Do not rebuild someone else's fixtures to get past it; if the working tree belongs to another in-progress task, verify in a clean worktree: `git worktree add --detach <scratch>/wt HEAD`, `pnpm install --frozen-lockfile` and `pnpm build` there, preview from there, `doctor.mjs --root <scratch>/wt`.
- A deep link already has `step` in the URL before the app renders. The drive waits for `#scene-heading`, not the param.
- First load parses a 1.5 MB fixtures chunk: up to several seconds on a busy machine. Do not shorten the 60 s ready budget.
- At 360px the transport bar is sticky, so in a full-page screenshot it sits over whatever was under it at the top of the viewport. That is the screenshot, not a layout bug; scroll-and-screenshot the region if it matters.
- Thai copy: check line breaks in the PNG, not only the text. Words are kept whole by `<wbr>` from `thai-words.json`, and new copy needs `uv run --project tools build-thai-words`.
