---
id: AV-199
title: The check lock treats a reused pid as a live holder
status: done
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

- [x] Liveness compares pid plus start time (or image name)
- [x] Reused-pid test, red then green
- [x] Queue entries use the same check

## Progress

- 22 Dec: `isHolder(pid, since)` in `lock.mjs` replaces the bare pid check in `acquire`, `holder` and `readQueue`. A process that started after the entry's `since` only reuses the pid. The start time comes from `Win32_Process` (cached 60 s), which also answers for `svchost`.
- The liveness check now takes 1 to 2 s, so `acquire` re-reads the lock before deleting it and never removes one another waiter has just taken.
- Follow-up the same night: on a busy laptop the PowerShell lookup pushed three tests past 5 s (they passed when rerun alone). An entry under a minute old now skips the lookup, since it cannot fail it, and the hub page tests no longer read this machine's real lock.
- Built in a worktree, landed as one commit, because the main checkout's `plugin/` is live.

## Decisions taken without a ruling

- No new field in the lock or queue file: `since` already bounds the holder's start, so locks and entries written by the old code are judged correctly too.
- An unknown start time, or an entry with no `since`, counts as the holder. A start up to 60 s after `since` also does, to allow for a clock correction.
- Windows only; elsewhere the check stays "is the pid alive".
- The abandoned 20 Dec attempt in `C:/Projects/agentview-av198` (adds a `start` field, predates AV-206) was not used and is untouched.

## Checks

1. pass: a lock or queue entry is live only if its pid is the process that took it; evidence: "a reused pid (alive, started after the entry was written) holds neither the lock nor a queue place", red (3 failed, 13 passed) then green
2. pass: a lock taken by another waiter during the check survives; evidence: "does not delete a lock another process took while the old holder was being checked", red then green
3. pass: a real Windows start time is read; evidence: "reads a real process's start time from Windows"
4. pass: callers unbroken; evidence: `npx vitest run` on the lock, check-gate, stop-check and hub tests, 51 passed

## Done 2026-12-22

`plugin/hub/lock.mjs` and `plugin/hub/lock.test.mjs`. Revert: `git revert` the commit titled "AV-199: ...".
