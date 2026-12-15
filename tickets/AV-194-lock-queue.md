---
id: AV-194
title: lock.mjs waiters queue first-come-first-served
status: done
depends: []
---

# AV-194 — The check lock has a queue

Found 15 Dec 2026 (lessons log): every waiter polled every 3 s and the first to poll won, so datamap.cymru's release lost the race 3 times to jobs submitted after it.

**Done when:** `lock.mjs run` appends `{owner, pid, since}` to `<repo>/.peep/checks.queue` while waiting, prints its queue position, takes the lock only as the first live entry, prunes dead pids and removes its own entry when done. A lock held by an old-style process (never in the queue) is still respected, and queue entries from processes that never joined are tolerated.
