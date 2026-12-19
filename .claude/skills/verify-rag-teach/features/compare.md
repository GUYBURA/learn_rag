# Compare two pipelines

`/rag/compare` puts one question against two pipelines side by side, showing each side's retrieved context, answer, verdict and number of LLM calls, so the learner sees where each variant breaks.

## Sub-features

- `defaults`: `/rag/compare` opens `q=battery&a=naive&b=graph`.
- `pick-side`: the nav `เลือก pipeline ฝั่ง A` / `B` changes one side and keeps the question and the other side.
- `calls`: `getByTestId('calls')` shows `LLM <n> ครั้ง` per side.
- `same-both`: the same pipeline may sit on both sides.
- `fit-360`: every pair fits at 360px with no horizontal scroll.

## How to get to it (user POV)

- Link `เทียบ` on any pipeline page (keeps the question, sets `a` to that pipeline).
- Open `/rag/compare?q=<question>&a=<id>&b=<id>` directly.

## Driving it with drive.mjs

Preconditions: baseline from the README.

- **Multi-hop calls:** `--path "/rag/compare?q=multi-hop&a=naive&b=agentic"`. Expect `verdicts` `[ "...ตอบไม่ครบ...", "...ตอบถูก..." ]` and, in `.scene.txt`, `LLM 1 ครั้ง` and `LLM 5 ครั้ง`.
- **From a pipeline page:** `--path "/rag/hybrid?q=multi-hop" --click "link=เทียบ"`. Expect the final URL `/rag/compare?...q=multi-hop...a=hybrid`.
- **At 360px:** `--path "/rag/compare?q=themes&a=corrective&b=agentic" --width 360`. Expect `horizontalOverflow: 0`.

## Gotchas

- The compare page has no `#scene-heading` and no `step`; drive.mjs treats a rendered `answer` as ready and saves the whole body as `.scene.txt`.
- Two pipelines share one page; a `layoutId` collision shows up as a chunk flying between sides. Look at the PNG.
- `--click` with a role and name clicks the first match; on compare, both sides have the same button names, so scope to `side-a` / `side-b` in a copied script.
