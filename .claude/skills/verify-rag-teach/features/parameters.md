# Change parameters

Each pipeline has controls in the `ปรับค่า` group (chunk size, top-k, RRF k, rerank, CRAG thresholds, max iterations, graph search mode and level). Changing one reruns the whole trace, keeps the learner on the same step id if it still exists, and changes the real numbers and the chosen answer.

## Sub-features

- `naive-size-topk`: `chunk size` S/M/L and `top-k` 1-8 change the retrieved chunks and the answer.
- `hybrid-controls`: `top-n ต่อ retriever`, `RRF k`, `rerank` on/off; rerank on moves the right E-42 chunk from #1 to #3.
- `crag-thresholds`: `lower` < `upper`; dragging switches Correct / Ambiguous / Incorrect immediately.
- `agent-budget`: `max iterations` 1-4; a spent budget gives an answer that says `ค้นครบจำนวนรอบที่ตั้งไว้แล้ว`.
- `graph-mode-level`: `search` local/global and `community level`.
- `keep-step`: after a change the step id stays when it still exists, otherwise the first step.

## How to get to it (user POV)

- The controls row under the question on every pipeline page.
- Or the same params in the URL (see the param table in SKILL.md).

## Driving it with drive.mjs

Preconditions: baseline from the README.

- **Naive top-k changes the answer:** drive `--path "/rag/naive?q=multi-hop&topK=1&step=generate"` and `--path "/rag/naive?q=multi-hop&topK=8&step=generate"`. Expect different `answers` / `verdicts` between the two JSON files.
- **Hybrid rerank:** `--path "/rag/hybrid?q=error-code&rerank=on&step=rerank"` vs `rerank=off`. Expect the E-42 chunk's position to differ in `.scene.txt`.
- **CRAG branch switch:** `--path "/rag/corrective?q=not-in-corpus&step=decide"` with default thresholds, then with `lower=0.01&upper=0.99`. Expect a different branch label in `.scene.txt` and possibly a different step list.
- **Agent budget:** `--path "/rag/agentic?q=multi-hop&maxIter=1" --play`. Expect the answer to contain `ค้นครบจำนวนรอบที่ตั้งไว้แล้ว`.
- **Through the control itself:** the URL drives above prove the trace; to prove the control, copy `drive.mjs` and use `page.getByRole('slider', { name: 'top-k' })` with `press('ArrowRight')`, then record the URL param change and the scene change.

## Gotchas

- Sliders take keyboard input; `fill` does not work on `role=slider`.
- CRAG enforces lower < upper by clamping; a URL with lower >= upper falls back to defaults.
- Chunk size exists in Naive only; other pipelines are locked to M and show it in `fixed-params`.
- Expected answer changes come from `src/data/source/answers.json` evidence rules; read the answer ids there rather than guessing the Thai text.
