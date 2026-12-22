---
id: AV-200
title: Full checks run in CI, never as a long laptop job
status: done
depends: []
---

# AV-200 — No laptop full suite when CI already runs it

Owner, 20 Dec 2026: "I cannot be pissing about waiting for it". A sweep agent ran datamapuk's `check-full` on the laptop for over 1h45 (budget 12000 s, about 9 GB of the 16), holding the machine lock, so every other repo's builds and checks waited behind it. Yet datamapuk's `check-full.yml` already runs the full gate in GitHub Actions on every push to main and nightly (S-323, S-326), and the S-321 CI run 50573075978 had passed.

**Done when:**
1. `hub.json` projects can declare `"ciFull": "<workflow name>"`. For those repos the hub's close-out and the `/peep:ticket` "done" rule read the latest CI run for HEAD (`gh run list --workflow <name> --commit <sha>`, then `gh run view`) instead of running `fullCheck` locally. When no run exists for HEAD, they push the green fast check (the push rule already allows it) and wait for CI, with no laptop run.
2. `lock.mjs run` takes `--max-minutes N` (default 20 for the hub's home lock). A job past it is stopped, together with its child processes, and reported as `TIMEOUT after N min`, so a long job can't hold the machine lock for hours.
3. The hub skill (`plugin/skills/hub/SKILL.md`) and the ticket skill say: a local full suite runs only for a repo with no CI gate, and only through the lock with its time cap.
4. The vault's `hub.json` gains `ciFull` for datamap.uk (`Check full`) and datamap.cymru and Siambr if they have a CI full gate. This is a one-line change per project, made by the hub, not by this session (other repo).

5. Real-database sweeps (datamapuk `check-full --budget 12000` for S-321, which CI's slice-DB gate does not cover) run only as a scheduled overnight job (Hawk or a Windows task at night), never in the hub's working loop. The hub reads that job's last result.

6. The hub runs a watchdog for the whole sitting. It is the hub's one watcher, started at dispatch and stopped at close-out. Every 60 s it reads every `.peep/checks.lock`, in the hub home and in each repo. A lock held past the cap is reported as an ALERT, and again every 10 minutes after. Every 10 minutes a heartbeat line gives the lock holders, free memory and the age of each running repo's last commit. On an alert the hub stops the job straight away, or asks its session why, rather than waiting. The prototype is `hub-watchdog.sh` from the 20 Dec run; port it into `hub.mjs watch`.

**Self-check:** `npx vitest run plugin/hub/lock.test.mjs plugin/hub/hub.test.mjs` (tests for: a timeout kills the child and frees the lock; a repo with `ciFull` reads the CI run rather than spawning the full check).
**May touch:** `plugin/hub/lock.mjs`, `plugin/hub/hub.mjs`, `plugin/skills/hub/SKILL.md`, `plugin/skills/ticket/SKILL.md`, their tests.
**Stops at:** repo check scripts, workflow files in other repos.
**Signs off:** the owner.

- [x] `ciFull` read from hub.json; close-out reads CI for HEAD rather than running locally (as `fullCheck: "ci:<workflow>"`, AV-210)
- [x] `--max-minutes` on lock.mjs, kills the whole process tree, frees the lock
- [x] Hub and ticket skills updated
- [x] Tests, red then green

## Progress

- 22 Dec: points 1 and 4 were already met by AV-210: `fullCheck: "ci:<workflow>"` and `bin/ci-check.mjs`. The vault's `hub.json` declares it for datamap.uk, datamap.cymru and Siambr.
- `lock.mjs`: `--max-minutes N`, 20 by default on the machine lock and in `drain`, none on a repo's own lock. Past it the process tree is killed, the lock freed, and the result is `TIMEOUT after N min` with exit 1.
- `hub.mjs watch`: the watchdog of point 6. `hub-watchdog.sh` was not found in the vault, so it is built from this ticket's description.
- Hub skill: watchdog at dispatch, the local full suite rule, and real-database sweeps only as a night job. Ticket skill: the same local full suite rule.

## Decisions taken without a ruling

- `ciFull` was not added as a second key, because `fullCheck: "ci:<workflow>"` already says the same thing.
- A capped job is never retried, so it cannot take the lock for another 20 minutes three times over.
- `check-gate` and the Stop hook call the lock directly and get no cap; both files are off limits to this run. The watchdog alerts on them.
- Point 5 is a rule in the skill only. Whether datamapuk has a night sweep scheduled was not checked (other repo).

## Checks

1. pass: a repo with a CI gate reads the CI run and runs nothing locally; evidence: `plugin/bin/ci-check.test.mjs` (AV-210), in the 51 passed below
2. pass: a job past the cap is stopped with its children, reported and frees the lock; evidence: "a job past --max-minutes is stopped with its children, reported as TIMEOUT, and frees the lock", red (ran 60 s) then green, both pids dead
3. pass: the default is 20 on the machine lock; evidence: "caps jobs on the machine lock at 20 minutes by default, and no other lock"
4. pass: the watchdog alerts, repeats and beats; evidence: "watch alerts on a lock held past the cap...", red then green, and one live pass on the vault's config: `heartbeat: locks machine datamapuk/stop-check 0 min; 6.1 GB free; last commit pollmapuk 3 min ago, ...`
5. pass: the skills say so; evidence: `pack.test.mjs` "a local full suite is capped and the hub runs one watchdog (AV-200)"

## Done 2026-12-22

`npx vitest run plugin/hub/lock.test.mjs plugin/hub/hub.test.mjs plugin/bin`: 51 passed. Revert: `git revert` the commit titled "AV-200: ...".
