# AGENTS.md

An interactive website for learning RAG. The learner picks a question, steps through the pipeline, and watches an animation of how the data changes inside each stage. Covers Naive, Hybrid, Corrective, Agentic and Graph RAG.

**Audience:** developers who can code but have never seen the inside of a RAG system.
**Success means:** afterwards, the learner can explain which problem each variant solves that the previous one could not, and what it costs.

Language: UI and explanations are in Thai, with technical terms kept in English (chunk, embedding, top-k). Code, identifiers and commits are in English.

## Non-negotiable rules

1. **Never fake a number.** Every score, rank and vector on screen comes from a real computation. If the real result does not tell the intended story, change the corpus or the question, never the number.
2. **Label where every step comes from** with a badge driven by `provenance`:
   - `live`: computed in the browser (cosine, BM25, RRF, thresholds, graph traversal)
   - `precomputed`: really computed ahead of time by `tools/` (embeddings, rerank scores, communities)
   - `scripted`: written by hand (LLM text, agent decisions, web search results)
3. **No backend, no API keys, no LLM calls at runtime.** The site is fully static, so every learner sees the same result and it costs nothing to run.
4. **The picture is a pure function of `(trace, stepIndex)`.** Stepping back, jumping, or opening a URL must produce the same picture as playing through in order.
5. **Animation must represent a change in the data.** If you cannot say what a movement teaches, remove it.

## Stack

| Area | Use | Why |
|---|---|---|
| Web | Vite, React, TypeScript (`strict`), React Router, Tailwind | Static site, no SSR needed |
| Animation | `motion` (import from `motion/react`) | `layoutId` lets the same chunk travel between scenes |
| Drawing | SVG and HTML | Few elements, and accessibility that canvas lacks |
| State | `useReducer` and URL params | The only state is the player and the params |
| Offline tools | Python, `uv`, sentence-transformers, PyThaiNLP, igraph, leidenalg | Thai word segmentation and Leiden are easier in Python |
| Tests | Vitest, Playwright, pytest | |

Use the latest stable versions at scaffold time and commit the lockfiles. Do not use `framer-motion` (the old name of `motion`). Ask before adding any dependency not in this table.

## Commands

Create scripts with these names in Phase 0.

```bash
pnpm dev          # dev server
pnpm check        # typecheck + lint + unit tests; must pass before any task is done
pnpm test:e2e     # Playwright
pnpm build
uv run --project tools build-fixtures   # regenerate src/data/generated/
uv run --project tools build-thai-words # after editing Thai copy only; pnpm check fails without it
uv run --project tools pytest
```

## Layout

```
src/
  engine/       # types, player reducer (must not import React)
  retrieval/    # cosine, bm25, rrf, graph traversal (pure functions)
  pipelines/    # naive/ hybrid/ corrective/ agentic/ graph/ : run() + flow
  scenes/       # one component per payload kind, shared across pipelines
  components/   # FlowMap, Transport, ExplainPanel, ParamControls
  content/th/   # explanations, one file per pipeline, keyed by step id
  data/source/     # corpus, questions, scripted answers (written by hand)
  data/generated/  # output of tools/, never edit by hand
tools/          # Python: chunk, tokenize, embed, rerank, PCA, communities
web/            # Vite entry
archive/        # old-guide.html: the earlier standalone guide, kept for reference, never built or deployed
```

## Architecture: Pipeline → Trace → Player → Scene

```ts
type Provenance = 'live' | 'precomputed' | 'scripted'

type Step = {
  id: string            // unique within a trace and stable, e.g. 'fuse-rrf', 'i2-act'; used in URLs and tests
  nodeId: string        // node highlighted on the FlowMap
  iteration?: number    // agent loop round
  provenance: Provenance
  durationMs: number    // at 1x speed
  payload: StepPayload  // discriminated union on `kind`
}

type Trace = { pipeline: PipelineId; queryId: string; steps: Step[] }

type Pipeline<P> = {
  id: PipelineId
  flow: FlowGraph
  defaultParams: P
  run(queryId: string, params: P, data: Fixtures): Trace   // pure, sync
}
```

- `run()` computes the whole trace before playback. When a param changes, rerun everything and stay on the same step id if it still exists; otherwise go to the first step.
- The player owns the only clock. No `setTimeout` or `setInterval` inside scenes.
- A scene animates only when moving forward by exactly one step. In every other case it renders the end state immediately.
- A scene receives only its payload. It must not know which pipeline it is in.

## Screen

- **FlowMap:** the whole pipeline with the current node highlighted. Clicking a node jumps to it.
- **Scene:** the inside of that node. This is the largest area on the page.
- **ExplainPanel:** what is happening / why this stage exists / the actual input and output of this step. At most 80 words, not counting the data.
- **Transport:** play, pause, previous, next, scrub, speed 0.5x 1x 2x. Shortcuts: `Space` `←` `→`.
- The page opens paused on the first step. No autoplay.
- The URL holds the full state, e.g. `/rag/hybrid?q=error-code&step=fuse-rrf&rrfK=60`.

### Visual language

- Colors are tied to data types and identical across pipelines: query, chunk, vector, score, LLM, external data. Define them once as tokens, and always pair them with an icon or label.
- A chunk stays the same object for the whole trace (same `layoutId`). It moves; it does not vanish and reappear.
- Items that get filtered out fade and show the reason. Do not remove them instantly: seeing what was dropped is the lesson.
- At most one idea moves at a time.
- The approved look is the one built in Phase 1 (`/rag/naive`): white, Anuphan, scores as marks on a labeled axis, a cut band between kept and dropped rows. Later pipelines reuse its scenes, components and tokens. Do not invent a new style per pipeline.

## Corpus and questions

All pipelines share one corpus so they can be compared: documents from a fictional company that sells robot vacuums (manuals, error codes, warranty, suppliers, customer tickets), about 12 documents and 40 chunks, written in Thai. All names must be fictional.

| id | Question type | What the learner must see |
|---|---|---|
| `battery` | Worded differently from the document | Naive answers well; nothing more complex is needed |
| `error-code` | Asks for the exact code `E-42`, with `E-24` as a decoy | Dense ranks an `E-24` chunk above the right one because its wording matches the question (e5 can tell the codes apart, so do not teach that it cannot), BM25 is precise, Hybrid without rerank wins |
| `not-in-corpus` | The answer is not in the documents | Naive retrieves irrelevant chunks anyway; Corrective catches it |
| `multi-hop` | Needs facts joined from 2 documents | Naive gets half; Agentic and Graph local connect them |
| `themes` | Asks about the corpus as a whole | Default top-k cannot answer it. Naive succeeds only with large chunks and high top-k, which works because the corpus is tiny: say so. Graph global is the approach that scales |

Every question can be opened in every pipeline, including the pairs that answer badly. Seeing where each one breaks is the core content.

**Scripted answers** declare `requiresEvidence` as text spans (`docId` + character offsets), not chunk ids, because chunk ids change with chunk size. The system picks the answer whose evidence is fully present in the context, and uses the fallback answer if none qualifies. Lowering top-k must therefore make the answer genuinely worse.

## Pipeline specs

### 1. Naive
- **Indexing:** load → chunk → embed → store
- **Query:** embed query → cosine against every chunk → top-k → build prompt → generate
- **Controls:** chunk size (S/M/L), top-k 1–8
- **Must show:** cut points and overlap on the real text, chunks becoming points on the map, the full prompt sent to the LLM
- **Watch out:** the Naive prompt deliberately has no "say you don't know" instruction. Do not add one: the made-up answer to `not-in-corpus` is what Corrective is compared against.

### 2. Hybrid
- BM25 and dense run in parallel → merge rankings with RRF → rerank (on/off) → generate
- RRF: `score(d) = Σ 1 / (k + rank(d))`, with rank starting at 1 and k defaulting to 60
- **Controls:** results per retriever, RRF k, rerank
- **Must show:** the two lists merging, with the formula filled in for each chunk
- **Watch out:** RRF uses ranks, not scores, because BM25 and cosine are on different scales. Make this point explicit.
- **Watch out:** rerank is off by default. On `error-code` the real reranker moves the right chunk from #1 to #3. Keep that and teach it: a reranker is another model and can be wrong.

### 3. Corrective (CRAG)
- retrieve → evaluator scores each chunk → three-way branch → generate
  - **Correct:** at least 1 chunk is above the upper threshold → refine
  - **Incorrect:** every chunk is below the lower threshold → discard all → rewrite query → web search
  - **Ambiguous:** everything else → combine both paths
- **Refine** means: split into strips → score → filter → recombine
- **Controls:** upper and lower thresholds (enforce lower < upper). Dragging them must switch the path immediately.
- **Watch out:** many tutorials reduce this to a yes/no grade followed by web search. That is not CRAG as published; follow the paper here.
- **Watch out:** the paper's evaluator is a fine-tuned T5-large. We use a reranker instead, so say so in the UI and set default thresholds by looking at the real scores. Do not copy the paper's values.
- **Must show:** why a "say you don't know" line in the Naive prompt is not the same fix. It can make the LLM decline, but CRAG detects bad retrieval before generation and goes to find a better source.
- **As built:** retrieve 5 chunks; default thresholds lower 0.15, upper 0.60; a strip is one line of a document or one paragraph of a web page; the filter keeps the top 5 strips scoring at least 0.20. Rewrites are in `data/source/queries.json`, scripted web pages in `data/source/web.json`. `themes` cannot reach Correct: its best chunk scores below the slider's smallest upper.

### 4. Agentic
- Loop: think → choose a tool → observe → judge whether it is enough → loop again or answer
- Tools: `search_docs` (calls the real retriever), `lookup_product` (product table), `web_search` (scripted results)
- **Controls:** maximum iterations 1–4. If the budget runs out, answer with what is available and say it is incomplete.
- **Must show:** iteration counter, context accumulating, number of LLM calls compared with Naive
- **Watch out:** the difference from Corrective is that the agent chooses its own next step, while Corrective follows predefined branches.
- **As built:** plans are in `data/source/agent.json`; only the last round of a plan may be judged enough, and a plan never judged enough plays all 4 rounds. When the budget runs out, the answer is a `budgetSpent: true` scripted answer chosen by evidence, and it says "ค้นครบจำนวนรอบที่ตั้งไว้แล้ว".

### 5. Graph
- **Indexing:** chunk → extract entities and relations → merge into a graph → community detection (Leiden) → summarize each community into a report
- **Local search:** find entities close to the query → expand to neighbors, relations, reports and source chunks → fit into the context → generate
- **Global search:** map a partial answer with an importance score from each report → filter and sort → reduce into one answer
- **Controls:** local/global, community level
- **Must show:** the graph forming chunk by chunk, the path the traversal takes, the higher indexing cost compared with the others
- **Out of scope:** DRIFT search

### 6. Evaluation (RAG Triad)
Not a pipeline: one `evaluate` step appended after generate in every pipeline, with one shared scene (`payload.kind: 'triad'`).
- **The three legs**, each a 0–1 score drawn as a mark on its own labeled axis:
  - **Context relevance** (query → context): reranker score of the original question against every item in the final context (chunk, strip, web page, product row, report). Show each item's mark and the share at or above a threshold, not only the mean.
  - **Groundedness** (context → answer): the answer is split into claims; a claim is supported when its best reranker score against any context item reaches a threshold. Score = supported claims / all claims.
  - **Answer relevance** (answer → query): reranker score of the (original question, answer text) pair.
- **Plus evidence recall** (not part of the Triad): the share of the `correct` answer's `requiresEvidence` spans present in the context, computed live. It exists to show that the Triad does not measure completeness.
- **Must show:** which leg is low tells which stage broke; one leg animates at a time; the formula filled in for each score.
- **Lessons**, each with a test asserting the direction, checked against the real scores before it is promised in copy:
  - Naive on `not-in-corpus`: answer relevance high, groundedness low. Relevant is not the same as true.
  - Corrective on `not-in-corpus`: context relevance and groundedness both higher than Naive.
  - Naive on `multi-hop`: groundedness high, evidence recall about half. Grounded is not the same as complete.
  - Hybrid on `error-code` with rerank on: context relevance computed for the reranked context, so the learner sees the reranker's mistake reach the score.
- **No LLM.** The judge is the same reranker, labelled as such in the UI, the way CRAG's evaluator is. Say that the published Triad (TruLens) and Ragas use an LLM judge, and that any judge is a model that can be wrong.
- **Provenance:** claim boundaries are `scripted`; reranker scores are `precomputed`; thresholds, counts and shares are `live`. A judge's verdict or score is never written by hand.
- **Data:** claims are character ranges in each scripted answer's text, stored in `data/source/claims.json` keyed by answer id. Every answer, fallbacks included, has claims; an answer id missing from the file, or a range outside its text, must fail `build-fixtures`. `tools/` precomputes reranker scores for: question × every context item kind (all chunk sizes, since Naive can change size), claim × every context item, question × answer.
- **Thresholds:** set from the real scores and shown on the chart; do not copy values from TruLens or Ragas.
- **Watch out:** a reranker scores relevance, not entailment, so a made-up claim on the right topic can score as supported. If that breaks a lesson, rewrite the claim or the corpus, never the number; if it cannot be fixed, stop and ask before swapping in an NLI model.

## Known traps

- **Thai word segmentation:** BM25 uses only tokens produced by PyThaiNLP (`newmm`) in `tools/`. Never segment in the browser. Protect codes such as `E-42` as single tokens before segmenting, or the whole Hybrid lesson breaks.
- **Thai line breaking:** Chrome splits some Thai words across lines. Word boundaries come from `data/generated/thai-words.json` and are applied by the JSX runtime in `src/thai/`. Chrome honours the inserted `<wbr>` even under `white-space: nowrap`, so check truncated one-line text when touching this.
- **Embeddings:** use `intfloat/multilingual-e5-small` with the `query: ` and `passage: ` prefixes, then normalize. Scores from this model family cluster in a high range, so emphasize rank, and state it on the chart whenever an axis does not start at 0.
- **Reranker and CRAG evaluator:** use `BAAI/bge-reranker-v2-m3`, precomputed for every query–chunk pair.
- **Generated queries:** agent sub-queries and rewritten queries must be registered in `data/source/` so they get embeddings. A query without a fixture must throw, never fail silently. They are embedded in one batch per `kind`: mixing kinds in a batch shifts vectors through padding and changes existing fixtures.
- **Chunk size:** adjustable in Naive only; every other pipeline is locked to M. Otherwise the number of fixtures explodes.
- **2D vector map:** it is only a PCA projection, so on-screen distance is not the real similarity. Say so on the chart, and always rank using the full vectors.
- **Graph node positions:** computed in `tools/` with a fixed seed. No force layout in the browser.
- **Typing animation for Thai text:** reveal by word token, never by character, or vowels and tone marks will float.
- **`layoutId` collisions:** the Compare page shows two pipelines at once. Wrap each side in `<LayoutGroup id>`.

## Quality

- **Unit tests:** check BM25, cosine and RRF against hand-computed values; cover all 3 CRAG branches, including scores exactly equal to a threshold; the same input to `run()` must give the same output.
- **Question table tests:** every row under "What the learner must see" has a test. If a corpus edit breaks a lesson, a test must fail.
- **E2E for every pipeline:** play to the end, step back, and open a mid-trace URL that shows the same picture as stepping there.
- **Reduced motion:** when `prefers-reduced-motion` is set, remove movement but keep the content of every step.
- **Accessibility:** fully usable by keyboard, step changes announced through `aria-live`, WCAG AA contrast.
- **Screens:** usable from 360px wide, with the FlowMap collapsing into a scrollable strip. Self-host the Thai font, with line-height of at least 1.6.

## Order of work

Work one phase at a time. Stop for review at the end of each phase before starting the next.

0. Scaffold, engine, player, corpus and `tools/`
1. Naive, end to end. It sets the pattern for scenes and visual language; do not start another pipeline until it is approved.
2. Hybrid
3. Corrective (adds branching)
4. Agentic (adds a loop)
5. Graph (adds a new kind of indexing)
6. Compare page: one question, two pipelines, comparing retrieved context, answer and number of LLM calls
7. Verification, before anything is deployed:
   - every pipeline × every question, at desktop width and at 360px
   - every item under Non-negotiable rules and Quality, each with evidence that it holds
   - read through all Thai copy; the owner approves it
   - find and fix the cause of flaky e2e tests
   - split the bundle, and remove pages that are only for development (`/dev/player`)
8. CI/CD:
   - CI on every push and pull request: `pnpm check`, `pnpm build`, `pnpm test:e2e`, pytest
   - CI fails if generated files are out of date
   - CD: a preview deployment per pull request, and production only from the main branch after CI passes
9. Deploy:
   - the older guide was archived to `archive/old-guide.html` (owner's decision); it is not deployed
   - check deep links (`/rag/hybrid?q=error-code&step=fuse-rrf`) and reloads on a preview URL first
   - go to production only when the owner says so, and know how to roll back
10. Evaluation (RAG Triad), as specified under Pipeline specs:
   - spec and thresholds first, from the real scores; the owner approves which lessons hold before any scene is built
   - the `evaluate` step in every pipeline, and the three scores on the Compare page
   - rerun the Phase 7 checks for the new step: every pipeline × every question, desktop and 360px, Thai copy approved

**Not now:** login, progress tracking, free-text questions, document upload, real LLM integration, multiple UI languages.

## How to work

- Stop and ask before breaking a non-negotiable rule or adding anything from "Not now".
- If you are unsure how an algorithm works, open the references below. Do not guess or copy from blog posts.
- For any visual change, look at it in a real browser at desktop width and at 360px before calling it done.
- After changing `data/source/` or `tools/`, run `build-fixtures` and commit the output in the same commit.

## References

- RAG: Lewis et al. 2020, https://arxiv.org/abs/2005.11401
- RRF: Cormack et al. 2009, "Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods"
- CRAG: Yan et al. 2024, https://arxiv.org/abs/2401.15884
- GraphRAG: Edge et al. 2024, https://arxiv.org/abs/2404.16130 and https://microsoft.github.io/graphrag/
- Motion: https://motion.dev/docs/react