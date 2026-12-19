# Deep links and URL state

The URL holds the whole state: pipeline, question, step and every parameter. Pasting a URL must show the same picture as stepping there from the start, and a bad or missing param must fall back to its default and be rewritten into the URL.

## Sub-features

- `same-picture`: a mid-trace URL renders the same scene as reaching that step by keys (AGENTS.md rule 4).
- `state-in-url`: every step change and param change is written back into the URL.
- `fallback`: invalid `q`, `step` or params fall back to defaults.
- `reload`: reloading a deep link keeps the step (the preview serves `index.html` for every route).

## How to get to it (user POV)

- Paste or open a link such as `/rag/hybrid?q=error-code&step=fuse-rrf`.
- Copy the address bar after stepping, and open it in a new tab.
- Reload the page.

## Driving it with drive.mjs

Preconditions: baseline from the README.

- **Same picture, by keys:** `--path "/rag/hybrid?q=error-code" --keys ArrowRight,ArrowRight,ArrowRight,ArrowRight --out .verify-evidence/<run> --label keys`.
- **Same picture, by URL:** `--path "/rag/hybrid?q=error-code&step=fuse-rrf" --out .verify-evidence/<run> --label url`.
- **Compare:** `diff .verify-evidence/<run>/keys.scene.txt .verify-evidence/<run>/url.scene.txt` prints nothing; both JSON files show `step: "fuse-rrf"`; the two PNGs match by eye.
- **At 360px:** repeat the URL drive with `--width 360`; expect the same heading and `horizontalOverflow: 0`.
- **Fallback:** `--path "/rag/naive?q=nope&topK=99&step=nope"`. Expect the final URL to hold `q=battery`, a valid `topK`, and `step=load`.

## Gotchas

- The `step` param is in a deep link before the app renders; drive.mjs waits for `#scene-heading` for that reason. A custom script must too.
- Param changes elsewhere move the step to the first step when the current id no longer exists (e.g. Corrective branches). That is intended; compare against `run()`'s trace, not against the old step.
- Proved in this map so far only on the local preview; the Vercel preview URL (Phase 9) also needs its SPA rewrite checked from `vercel.json`.
