---
id: AV-165
title: Stop hook runs the repo's scripts/check-fast
status: todo
depends: [AV-158]
---

# AV-165 — Stop hook: check-fast

**What to build:** `plugin/hooks/stop-check.mjs`, exec form. On Stop, run the repo's `scripts/check-fast` when it exists; exit 2 with the output on failure so the session keeps going.

- [ ] No `scripts/check-fast` (or `.cmd`/`.mjs`/`.sh`): do nothing
- [ ] `stop_hook_active` true: allow the stop after the cap of 8 blocks (counted per session in the temp dir)
- [ ] A test over a fixture repo: passes, fails with exit 2, absent, `stop_hook_active` cap
- [ ] Never blocks on a hook error of its own (fails open)
