# Phase 7: verification evidence

Run on branch `develop` at the commit that adds this file. Each row names the evidence and what it does not prove.

Commands, last run:

| Command | Result |
|---|---|
| `pnpm check` (typecheck, lint, unit) | 0 lint problems, 335 unit tests pass (15 test files) |
| `uv run --project tools pytest` | 53 passed |
| `pnpm test:e2e` (3 workers, no retries) | 193 passed in 7.7 min, 0 failed, run after the ticket rename and the URL fix |
| `build-fixtures` rebuild | rerun after every corpus edit and committed with it. The ticket rename moved scores; the lessons it touched are listed under "Corpus: ตั๋ว to ticket" |

## Non-negotiable rules

| # | Rule | Evidence | Does not prove |
|---|---|---|---|
| 1 | Never fake a number | Every number in a payload is built in `run()` from fixtures or live retrieval. Fixtures come from `tools/` and rebuild byte-identically. `retrieval.test.ts` checks cosine, BM25 and RRF against hand-computed values. `lessons.test.ts` pins the real scores each lesson depends on (e.g. dense E-24 0.8328 above E-42 0.8268; reranker moves the E-42 chunk from #1 to #3). The copy review (`plans/thai-copy-review.md`) compared the numbers quoted in explanations with the traces and found them equal. | The check of quoted numbers was done once by reading, not by a test. Hand-written text (reports, partial answers, notes) states counts such as "5 tickets"; the graph tests check that partials quote only spans inside their community, not every digit. |
| 2 | Badge every step by provenance | `PipelinePage` renders `ProvenanceBadge` for every step. New `src/pipelines/provenance.test.ts` pins the badge of every step id in every pipeline, across all five questions and both Hybrid rerank settings and both Graph modes, to where its data comes from (a step with an unknown id fails). e2e specs spot-check badge text on rendered pages. | The table is a judgment of where data comes from. One step mixes origins under one badge: Graph `map` is `scripted` (partial answers) but shows the reranker importance score (precomputed); the scene says so in words. |
| 3 | No backend, keys or runtime LLM | `grep` of `src` finds no `fetch`, `XMLHttpRequest`, `WebSocket`, `process.env`, `import.meta.env` or API key. `a11y.spec.ts` asserts no request leaves the origin on load and that Anuphan loads from the same origin. The build is static (`dist/`). | The grep is a manual check, not a test; a future `fetch` would not fail CI. |
| 4 | Picture is a pure function of (trace, step) | `engine/player.test.ts` (same actions give the same state; a rerun keeps the step id; animation only after a forward step of exactly one). Every pipeline has a mid-trace e2e: step there with the keys, open the URL fresh, compare the scene text and, for Naive, Hybrid, Corrective and Agentic, a pixel comparison. Each pipeline's `run()` has an "is pure" test. | The four Graph mid-trace tests compare text only, so they would not catch an animation that fails to finish. |
| 5 | Animation represents a change in the data | `player.test.ts`: a scene animates only after a forward step of exactly one; every other arrival renders the end state. `reduced motion keeps the content of every step` passes on all five pipelines. | Not machine-checkable: whether each movement teaches something is a judgment. The owner needs to review the animations in a browser. |
| 5a | (fixed) A travelling chunk must not widen the page | Stepping fast into Graph local `prompt` at 1440 px made the page up to 590 px too wide for about 25 frames while a chunk travelled by `layoutId`. The scene now has `overflow-x: clip`. `graph.spec.ts` steps there by keyboard under a fake clock and samples `scrollWidth - clientWidth` every 16 ms at 360 and 1440 px; it failed before the fix (590, 556, 524 ... 0) and passes after. | 360 px never showed the overflow; other scenes are covered only by the 360 px sweeps at rest. |

## Quality

| Item | Evidence |
|---|---|
| BM25, cosine, RRF against hand-computed values | `src/retrieval/retrieval.test.ts` ("matches hand-computed values", "computes idf = ln(1 + (N - df + 0.5) / (df + 0.5))", "sums 1 / (k + rank)"), `retrieval/graph.test.ts` for traversal |
| All 3 CRAG branches, including a score exactly equal to a threshold | `retrieval.test.ts`: Correct, Incorrect, Ambiguous, "counts a score exactly equal to a threshold as between the two", filter equal to the minimum is kept, `lower < upper` enforced |
| Same input to `run()` gives the same output | "is pure: the same input gives the same trace" in the naive, hybrid, corrective, agentic and graph tests |
| Every row of the question table has a test | `lessons.test.ts` (battery, error-code, not-in-corpus, multi-hop, themes, plus Corrective, Agentic and Graph lessons and a 20-row answer table) and `e2e/lessons.spec.ts` (one test per row, by the verdict the page shows) |
| E2E for every pipeline: play to the end, step back, mid-trace URL | `naive`, `hybrid`, `corrective`, `agentic`, `graph` specs: "plays to the end … then steps back", "a mid-trace URL shows the same picture as stepping there", invalid params, 360 px. `matrix.spec.ts` steps every pipeline (Graph local and global) x 5 questions x 1440 and 360 px to the answer and fails on any page error. `compare.spec.ts` covers the Compare page. |
| Reduced motion keeps every step's content | "reduced motion keeps the content of every step" in each pipeline spec; `MotionConfig reducedMotion="user"` in `App.tsx` |
| Keyboard use | `a11y.spec.ts`: Tab cycle reaches every enabled control, every focused element shows an outline, then question, param, step, play/pause and a FlowMap node by keyboard alone, on all five pipelines and Compare. Gap: Left and Right on a focused radio step the player instead of moving the selection (Up and Down still work). |
| Step changes announced through `aria-live` | `Transport.tsx` has the live region; `a11y.spec.ts` asserts the text `ขั้นที่ n จาก N: <title>` after every key step, scrub and FlowMap click, per pipeline |
| WCAG AA contrast | `a11y.spec.ts` contrast scan (about 40k text nodes, every step of one question per pipeline plus three Compare pairs; backgrounds composited; large-text rule applied). It found three violations, fixed in `ddb93c8`. Not covered: SVG text and the questions not sampled. |
| Usable from 360 px; FlowMap collapses to a scrollable strip | every pipeline spec's 360 px test and `matrix.spec.ts` assert no horizontal overflow; Naive's test asserts the FlowMap scrolls |
| Self-hosted Thai font, line-height at least 1.6 | `src/index.css` (`line-height: 1.7`, two `@font-face` rules for Anuphan); `a11y.spec.ts` asserts no cross-origin request and computed line-height at least 1.6 on every element with Thai text (the single-line "ยังไม่พอ" lane label is exempt as `nowrap`) |
| Thai wraps only between words | `thai-wrap.spec.ts`: every step of every pipeline (Graph included) x question at 360 and 1280 px; no Thai text outside a word span; `src/thai/words.test.ts` for the word list |

## Phase 7 list

| Item | Status |
|---|---|
| Every pipeline x every question, desktop and 360 px | done: `matrix.spec.ts` (60 tests) |
| Every rule and Quality item with evidence | this file |
| Read through all Thai copy; the owner approves | review written (`plans/thai-copy-review.md`); the 5 must-fix and the term unification applied; **owner approved the copy as it stands**; then, on the owner's go-ahead, should-fix 12-25 and the nits applied (`cc5d18c`; nits 13 and 14 skipped for their corpus cost), item 20 as the Graph filter fix below, and item 24 as the ticket rename |
| Find and fix the cause of flaky e2e | done: seven Chromes on a 15 W CPU blew fixed 5 s and 30 s budgets. Now 3 workers, a fake clock for animation waits, explicit timeouts. Five full runs in a row passed (191/191). The one flaky unit test (`graph/scenes.test.ts`, 2 s alone, over vitest's 5 s default under parallel load) now has a 30 s timeout, and so does the every-setting answer sweep in `lessons.test.ts`. A real app race showed up later in `hybrid.spec` (a slider changed right after load was reset by the older URL write-backs, 2-3 fails in 6 repeats); fixed by building URL writes on the live URL, then 104/104 in 8 repeats. |
| Split the bundle | done, small effect: lazy routes cut `/rag/naive` first load by about 14 kB gzip (2 %). The 1.1 MB `fixtures.json` and every scene are shared, so one 1.5 MB chunk remains and Vite still warns about it. |
| Remove `/dev/player` | done; its Transport e2e coverage moved to `transport.spec.ts` on `/rag/naive` |

## Graph global filter

GraphRAG drops every map answer scored 0 before it sorts and cuts (`global_search/search.py`: `point["score"] > 0`). Our partial answers that say the report holds nothing relevant (`NO_PARTIAL`) are now dropped the same way, before the top-3 cut; the importance score is still the reranker on (question, report). The ranking scene keeps the dropped rows, faded, with the reason. When no partial is left, the reduce step makes no LLM call and answers that there is no data, as GraphRAG does with `allow_general_knowledge` off. `graph.test.ts` and `scenes.test.ts` pin this.

Answers per (question, level) did not change: battery fallback, error-code `error-code-graph-summary`, not-in-corpus fallback, multi-hop `multi-hop-both-documents`, themes `themes-all-months`, at level 0 and 1. What changed: the partials that reach reduce (error-code 3 to 1, not-in-corpus 3 to 0) and not-in-corpus's LLM calls (10 to 9 at level 0, 12 to 11 at level 1).

## Corpus: ตั๋ว to ticket

Support tickets are called "ticket" everywhere (corpus, entities, reports, partials, answers, copy). The rename moved chunk cuts and scores, so wording was repaired, never a number or threshold: the ticket-log headings and lines are as long as before (every evidence span sits in the same S, M and L chunks), agent round 4 searches for FJ-300 batteries, three report texts are reworded, and Naive S top-1 on themes gets a new one-ticket answer for the January ticket it now retrieves. The Leiden partition is identical. Answers that moved: battery Naive S top-4 now falls back (its battery chunk is 5th), themes Naive S top-2 to top-5 see two tickets, themes Naive L top-6 already sees all four months. Every lesson test passes.

## Open items

- Cold load parses a 1.5 MB chunk before rendering; untested on a slow phone.
- The `document` payload kind and `DocumentScene` are unused by the app since `/dev/player` went; `player.test.ts` still uses it as fixture data.
