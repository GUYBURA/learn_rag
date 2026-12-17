# Phase 5: Graph RAG

Goal: a learner opens `/rag/graph?q=…` for every question and sees (a) the graph form chunk by chunk, (b) local search walk it or global search map-reduce over community reports, (c) what indexing cost, and (d) `multi-hop` and `themes` answered the way the question table says. Stops for review at the end. Compare page and Phase 6 stay untouched.

## Design (settled by reading the code, not by asking)

Nothing here needs an LLM, a force layout or a hand-typed score at runtime.

| Piece | Source | Provenance |
|---|---|---|
| Entities and relations per chunk | `data/source/graph.json`, hand-written stand-in for LLM extraction. Each relation quotes a `Span`; `tools/` fails the build if the quote is not in its document or lies in no M chunk | scripted |
| Merge (same entity across chunks), degree, edge weight | computed in `tools/` from the above | precomputed |
| Communities, 2 levels (coarse and fine) | `communities.py` Leiden, seed 42, two resolutions; ids by first appearance | precomputed |
| Node positions | `tools/`, igraph layout with a fixed seed, never in the browser | precomputed |
| Community report text | `graph.json`, keyed by sorted member entity ids. Build fails and lists any community with no report, so the author writes reports after seeing the real partition | scripted |
| Entity vectors (query to entity match) | `tools/`, e5 `passage: ` batch of its own kind so existing vectors do not shift | precomputed |
| Global: importance score per report | bge-reranker score of (question, report). Replaces the LLM's 0-100 rating, which would be a number nobody computed | precomputed |
| Global: partial answer per report | `answers.json`-style scripted text, `requiresEvidence` spans as elsewhere | scripted |
| Local: nearest entities, neighbour expansion, context fit, filter and sort | live in `retrieval/graph.ts` | live |
| Indexing cost | LLM calls counted from the data: one extraction per chunk plus one report per community, against Naive's zero | live |

Trap: `themes` must reach Correct only through Graph global, so the ticket reports (brush tangle, app offline, short battery) must come out of real communities. If Leiden splits them badly, change the extraction, never the score.

## Data shape first

```ts
Entity   = { id, name, type, aliases }                       // merged across chunks
Relation = { source, target, label, evidence: Span }
GraphFixtures = { entities, relations, xy, levels: { communities: { id, members, reportId }[] }[], reports, entityVectors, reportScores }
```

New payload kinds, each one scene: `graph-build`, `graph-communities`, `graph-walk`, `report-map`, `report-reduce`. Local reuses `ranking`, `prompt`, `answer`.

## Steps

- Indexing (shared): `chunks`, `extract` (graph grows per chunk), `merge`, `communities`, `reports`.
- Local: `match` (ranking of entities), `expand` (walk path), `context`, `prompt`, `generate`.
- Global: `map` (each report, partial answer, importance), `filter` (sort and cut), `reduce`, `generate`.
- Params: `mode: 'local' | 'global'`, `level: 0 | 1`. Default local, coarse level.

## Throughput checkpoint

- **Blocking first steps:** U1 only. Types in `data/types.ts` and `engine/types.ts` plus `graph.json`, then `build-fixtures`. Everything else reads its output.
- **Independent workstreams after U1:** `retrieval/graph.ts` + `pipelines/graph/`, `scenes/Graph*.tsx`, `content/th/graph.ts`, pytest. Disjoint files.
- **Shared mutable state:** `engine/types.ts` (payload union), `SceneView.tsx`, `fixtures.ts`, the pipeline registry. Edited once, in U1 and U3, by one owner. Not parallel.
- **Smallest safe decomposition:** one owner for U1 to U3 (code-coupled), scenes and Thai copy fan out after U3.

## Units, one commit each, each ends in a check

1. **U1 data and tools.** Types, `graph.json` (extraction plus reports), `tools/` graph build, pytest for span checks and missing reports. Check: `uv run --project tools pytest` and `build-fixtures` rebuilds identical bytes twice.
2. **U2 retrieval.** `retrieval/graph.ts` (nearest entities, neighbour expansion, context fit), hand-computed unit tests.
3. **U3 pipeline.** `pipelines/graph/` with local and global, registered, trace tests, lesson tests for `multi-hop` (Graph local holds both spans, Naive does not) and `themes` (Graph global answers, default Naive does not). Check: `pnpm check`.
4. **U4 scenes** (parallel with U5). Graph drawing from fixed xy, one idea moving at a time, reduced motion renders the end state. Check: browser at desktop and 360px.
5. **U5 Thai copy.** `content/th/graph.ts`, at most 80 words a step, `build-thai-words` run.
6. **U6 e2e.** Play to end, step back, mid-trace URL, local and global.

## Open, with the default I will take

- Hand-written extraction is the honest stand-in for an LLM call. Default: label it `scripted` and say so on the extract step. Real model extraction in `tools/` is possible later and would change only `graph.json`.
- Two community levels, not Leiden's full hierarchy. Default: two resolutions. More levels add reports to write for no new lesson.
- DRIFT stays out of scope.
