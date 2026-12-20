---
id: AV-200
title: Full checks run in CI, never as a long laptop job
status: open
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

- [ ] `ciFull` read from hub.json; close-out reads CI for HEAD rather than running locally
- [ ] `--max-minutes` on lock.mjs, kills the whole process tree, frees the lock
- [ ] Hub and ticket skills updated
- [ ] Tests, red then green
