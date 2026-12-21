---
id: AV-206
title: End-of-turn hook takes the heavy-job lock; the lock is memory-aware and shows its holder
status: done
depends: [AV-199]
---

# AV-206: Stop hook through the lock, memory-aware lock

**Why:** owner decision 6, 21 Dec 2026: "Peep: the end-of-turn hook takes the heavy-job lock. The lock is memory-aware (no start below about 3 GB free) and shows its holder." `stop-check` spawns `check.sh` directly, so three repo sessions stopping together run three heavy checks at once on a 16 GB laptop (the out-of-memory kill). Research P2 and P5.

**What to build:**
- `plugin/hooks/stop-check.mjs` runs its check through `hub/lock.mjs` (queue, never parallel). A repo whose check is slow declares `stopCheck: off` or a timeout in setup and defers to `check-gate` (AV-205) instead of failing open silently.
- `hub/lock.mjs` refuses to start a job while `os.freemem()` is under a floor (setup key, default 3 GB) and queues it.
- `checks.lock` records the holder and start time (for example "datamap/W-112, 4 min"); the hub page shows it.
- A stale-lock timeout for a hung child, beside the dead-pid rule (AV-199).

**Done when:**
- Two stop checks started together run one after the other; a job under the memory floor waits and says why.
- The hub page shows the holder and its age.
- Tests cover queueing, the floor (injected freemem), the holder record and the stale timeout; `scripts/check.sh` passes.

**May touch:** `plugin/hooks/stop-check.mjs`, `plugin/hub/lock.mjs`, the hub page generator, `plugin/README.md`, tests.

**Depends:** AV-199. Links: AV-205, AV-211.

## Progress

- 21 Dec: `stop-check` runs `scripts/check.sh` via `node hub/lock.mjs run <lock home> --owner <repo>/stop-check --cwd <repo>` (`lockedArgs`), so stop checks queue on one machine-wide lock. Setup `stopCheck: off` skips it, `stopCheck: <s>` sets the wait; a green check-gate stamp skips it; a run with no result now returns a systemMessage pointing at check-gate. `lock.mjs`: `{owner, pid, since}` holder record, `holder()`, memory floor (`floor` GB, default 3, `--floor`, setup `lock.floor`) that waits and says why, stale limit (120 min, `--stale`). The hub page header shows `heavy job: <owner>, <n> min`; the hub brief and page brief lock the machine lock home, not the vault home. README and `references/formats.md` document the keys.

## Decisions taken without a ruling

- One lock home for hooks, check-gate and hub briefs: `PEEP_LOCK_HOME`, else the user's home folder. The hub brief moved from `<home>` (the vault) to it so the queue is truly machine-wide.
- Stale limit 120 minutes: longer than any full suite seen; past it the lock is cleared even with a live pid, and the hung child is not killed.
- The floor is read from the repo's setup (`lock.floor`) by stop-check and check-gate; `lock.mjs` itself takes `--floor`, so it has no setup dependency.
- `stopCheck: off` skips silently, because the repo chose it; only an unfinished run speaks.

## Checks

- `scripts/check.sh`: all legs passed (plugin tests 308 pass, 21 files), 21 Dec. `lock.test.mjs`: two CLI jobs started together run start/end/start/end, memory floor wait and message (injected freemem), holder record and age, stale timeout. `stop-check.test.mjs`: real run goes through the lock home, `lockedArgs`, `stopCheck` off/seconds, gated skip, no-result message. `hub.test.mjs`: heavy-job line shown and absent.
