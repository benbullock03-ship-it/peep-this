---
id: AV-222
title: Stop check defers at once on a busy lock and kills its whole tree on timeout
status: done
depends: [AV-206]
---

# AV-222: Stop check, no waiting and no orphans

**Why:** audit of 21 Dec (vault `Runs/2026-12-21 2015 uninterrupted runs grill.md`, item 7); owner decision 9. The Stop hook waited for the machine lock at every turn end (213 runs, 54 min since 18 Dec, 4 at the 170 s limit), and its timeout killed only the lock wrapper, leaving `check.sh` running outside the lock.

**What to build:** `plugin/hooks/stop-check.mjs` tries the machine lock once; busy, queued or under the memory floor returns at once as deferred (no wait, no green stamp, no block). On its own timeout it kills the whole child tree (`taskkill /T /F /PID` on Windows, the process group elsewhere) before letting the lock go.

**Done when:** tests show a busy lock defers at once with no stamp and no run, and a timed-out check leaves no grandchild running; `bash scripts/check.sh` passes.

**Self-check:** `npx vitest run plugin/hooks/stop-check.test.mjs`.

**May touch:** `plugin/hooks/stop-check.mjs`, `plugin/hooks/stop-check.test.mjs`.

**Stops at:** any change to what the push guard or release gate refuses.

**Signs off:** the owner.

## Decisions taken without a ruling

- The hook takes the lock itself (`acquire` from `hub/lock.mjs`) instead of spawning `lock.mjs run`, so there is no waiting loop and the hook owns the child it may have to kill. A live queue entry or memory under `lock.floor` counts as busy, so the hook never jumps the queue or the AV-206 floor.
- `check()` is now async; its only caller is the hook's `main`.

## Done 2026-12-21

- `plugin/hooks/stop-check.mjs` (`defaultRun`, `killTree`); tests "a busy machine lock defers at once..." and "on its timeout the whole check tree is killed, not just bash" in `plugin/hooks/stop-check.test.mjs`. A plain `child.kill()` of bash was confirmed to leave the grandchild running, so the second test tells the two apart.
