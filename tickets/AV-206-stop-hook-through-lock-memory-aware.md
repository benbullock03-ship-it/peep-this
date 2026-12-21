---
id: AV-206
title: End-of-turn hook takes the heavy-job lock; the lock is memory-aware and shows its holder
status: open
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
