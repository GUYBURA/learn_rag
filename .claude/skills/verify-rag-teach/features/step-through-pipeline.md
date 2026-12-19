# Step through a pipeline

A learner opens one of the five pipelines (Naive, Hybrid, Corrective, Agentic, Graph) with a question, starts paused on the first step, and moves through the steps. Each step shows its title, a scene, a provenance badge and an explanation, and the step change is announced to screen readers.

## Sub-features

- `open-paused`: a page opens on step 1, paused, with no autoplay; `/` redirects to `/rag/naive`.
- `next-prev`: `ขั้นถัดไป` / `ขั้นก่อนหน้า` and `ArrowRight` / `ArrowLeft` move one step.
- `play`: `เล่น` (or `Space`) plays to the last step and stops paused there.
- `flowmap-jump`: clicking a FlowMap node jumps to that node's step.
- `announce`: `[aria-live="polite"]` reads `ขั้นที่ <n> จาก <total>: <title>`.
- `provenance`: every step shows `live`, `precomputed` or `scripted`.

## How to get to it (user POV)

- Open `/rag/<pipeline>?q=<question>`, or `/` for Naive.
- Pick a pipeline in the nav `เลือก pipeline` and a question chip on any pipeline page.
- Transport bar buttons, the scrub slider `เลื่อนไปยังขั้น`, keyboard arrows and Space.
- Click a node in the FlowMap.

## Driving it with drive.mjs

Preconditions: baseline from the README.

- **Open paused:** `--path "/rag/naive?q=battery"`. Expect `step: "load"`, heading `1. โหลดเอกสาร`, provenance `scripted`, URL filled with `chunkSize=M&topK=2`.
- **Next by key:** `--path "/rag/hybrid?q=error-code" --keys ArrowRight,ArrowRight,ArrowRight,ArrowRight`. Expect `step: "fuse-rrf"`, heading `5. รวมสองลิสต์ด้วย RRF`, live `ขั้นที่ 5 จาก 9: รวมสองลิสต์ด้วย RRF`, provenance `live`.
- **Back:** add `,ArrowLeft` to the line above. Expect step 4 and the live text updated.
- **Play to end:** `--path "/rag/naive?q=error-code" --play`. Expect `step: "generate"`, a `เล่น` button (paused), and the answer text of `error-code-e24-confusion` from `src/data/source/answers.json` (top-2 holds the E-24 FAQ).
- **Agent rounds:** `--path "/rag/agentic?q=multi-hop" --play`. Expect step ids with a round prefix along the way and a final `generate`.
- **FlowMap jump:** `--click "button=<node label>"` scoped to the FlowMap needs a copied `drive.mjs` using `page.getByTestId('flowmap').getByRole('button', { name })`; record the node label and the resulting `step`.

## Gotchas

- `--play` advances the fake clock in 2 s slices until `step` holds still for 5 slices; a step longer than 10 s at 1x would stop it early. Check `step` is the last id.
- Step titles and ids differ per pipeline; read them from the JSON output rather than assuming the Naive list.
- The first load can take seconds (1.5 MB fixtures parse). That is not a failure.
