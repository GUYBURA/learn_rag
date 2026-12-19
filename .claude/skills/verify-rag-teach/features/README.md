# rag-teach verification map

This directory is the maintained source for verifying what a learner can do in rag-teach. Read this index before driving the site, then use the matching feature file as the recipe.

## Baseline preconditions

- `pnpm build`, then `pnpm preview --port 4180 --strictPort` started by this run as a background task.
- `node .claude/skills/verify-rag-teach/scripts/doctor.mjs --port 4180` exits 0.
- Never drive a preview, dev server or e2e server this run did not start.
- No other state: every drive opens a fresh browser profile, and the URL is the whole app state.

## Driving conventions

- Drive through `node .claude/skills/verify-rag-teach/scripts/drive.mjs` (frozen clock, animations finished before evidence).
- Prefer ARIA roles with their exact Thai accessible names, then `data-testid`, then `#scene-heading`. Never coordinates.
- Treat every command, URL and Thai string as literal.
- Every visual check runs at `--width 1280` and at `--width 360`.

## Proof and skip reporting

- Report the starting `--path`, the actions, and the resulting JSON (URL, step, heading, provenance).
- UI proof is the PNG plus `.aria.yml`; look at the PNG, do not only read the JSON.
- "Same picture" claims are a `diff` of two `.scene.txt` files reached by different paths.
- Report an unreachable path with the command tried and the page error or missing handle. Do not report a path as verified through a different one.

## Feature entry contract

Each feature file has an H1 title, one paragraph on the learner-visible behavior, then exactly these H2s in order: `Sub-features`, `How to get to it (user POV)`, `Driving it with drive.mjs` (starting with `Preconditions:`), `Gotchas`.

## Features

- [Step through a pipeline](./step-through-pipeline.md): opening paused, transport buttons, keys, play to end, FlowMap jumps, aria-live.
- [Deep links and URL state](./deep-links.md): a mid-trace URL shows the same picture as stepping there; invalid params fall back.
- [Change parameters](./parameters.md): param controls rerun the trace, keep the step when it still exists, and change the real numbers.
- [Compare two pipelines](./compare.md): one question, two sides, answers, verdicts and LLM call counts.
