---
id: AV-199
title: The check lock treats a reused pid as a live holder
status: open
depends: []
---

# AV-199 — A stale lock survives when Windows reuses its pid

Found 20 Dec 2026 by the hub. The vault's `.peep/checks.lock` read `{"owner":"58","pid":8716}`, but pid 8716 was `svchost.exe` (the clipboard service, started 11:47), so `lock.mjs` judged the holder alive and queued every new job behind it. The queue had the same fault: W-114's entry, pid 15008, was now `chrome-native-host.exe`, which blocked every entry after it. Later the same day datamapuk's lock still named S-321's pid 7252 after that run was stopped. The hub cleared all three by hand.

(Recreated by the hub on 20 Dec at 17:56: the first copy, never committed, disappeared when a session was cut off by a usage limit.)

**Done when:** a lock or queue entry counts as live only if its pid is alive and is the same process that took it. For example, store the process start time (or the command name) beside the pid and compare it on the liveness check. A test covers a reused pid (alive, different start time) being cleared.
**Self-check:** `npx vitest run plugin/hub/lock.test.mjs`
**May touch:** `plugin/hub/lock.mjs`, `plugin/hub/lock.test.mjs`
**Stops at:** check scripts.
**Signs off:** the owner.

- [ ] Liveness compares pid plus start time (or image name)
- [ ] Reused-pid test, red then green
- [ ] Queue entries use the same check
