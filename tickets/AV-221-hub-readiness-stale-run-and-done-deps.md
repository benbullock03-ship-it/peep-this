---
id: AV-221
title: Hub readiness - a stale run entry and a done dependency stop blocking work
status: done
depends: []
---

# AV-221: Hub readiness

**Why:** audit of 21 Dec (vault `Runs/2026-12-21 2015 uninterrupted runs grill.md`, items 1 and 2); owner decision 11. A `hub-run.json` left over from 20 Dec, every pid dead, made go-all skip six repos. A `done` dependency let the hub dispatch a ticket that the worker then parked, and a `blocked` ticket was never retried.

**What to build:**
- `plugin/hub/hub.mjs`: a run-file entry holds its repo only while its pid is alive or it started under 2 x `caps.minutes` ago (`holds`); used for `busy` and `live`.
- `plugin/skills/ticket/references/work.md`: a dependency marked `done` satisfies it, not only `closed`; `closed` stays the owner's sign-off.
- `hub.mjs`: a `blocked` ticket whose dependencies are all `done` or `closed` is ready.

**Done when:** tests show a dead, old entry no longer makes the repo busy, a live pid or a recent start still does, and a blocked ticket with done dependencies is ready; `bash scripts/check.sh` passes.

**Self-check:** `npx vitest run plugin/hub/hub.test.mjs`.

**May touch:** `plugin/hub/hub.mjs`, `plugin/hub/hub.test.mjs`, `plugin/skills/ticket/references/work.md`, `kb/plugin.md`.

**Stops at:** any change to what the push guard or release gate refuses.

**Signs off:** the owner.

## Decisions taken without a ruling

- An entry with neither `pid` nor `started` still holds its repo, since its age cannot be judged.
- A `blocked` ticket with no dependencies stays blocked: it waits on something the hub cannot see.
- `work.md`'s wake rule (`ticket:` wake) and the next-ticket walk also accept `done`, so a woken ticket the hub dispatches is not parked again by the worker.

## Done 2026-12-21

- `holds()` and the `woken` rule in `plugin/hub/hub.mjs`; tests "a dead, old run-file entry no longer holds its repo..." and "a blocked ticket whose dependencies are all done is ready..." in `plugin/hub/hub.test.mjs`.
