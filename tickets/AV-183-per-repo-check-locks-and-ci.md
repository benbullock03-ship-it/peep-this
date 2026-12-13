---
id: AV-183
title: Per-repo check locks instead of one machine-wide lock; full checks go to CI
status: done
depends: []
---

> Done by AV-185 (commit 0789540): per-repo `.peep/checks.lock` with pid and stale clearing. "Full checks go to CI" is carried by each repo's own check-split tickets (S-323, T-77, W-110). This file shares the id AV-183 with the overnight ticket; refer to it as AV-185.

# AV-183 — Per-repo check locks, full checks on CI

From the vault's lessons log (`Concepts/Lessons.md`, second hit, 13 Dec 2026): the single machine-wide checks lock queued full runs for 40-45 min, so datamapuk S-321 and Siambr T-76 never ran. An earlier ownerless stale lock had already blocked every agent once.

Owner decision D1 (13 Dec 2026): replace the machine-wide lock with per-repo locks, and send full checks to CI.

**Done when:** two repos' checks run at the same time, a stale or ownerless lock is detected and cleared by its repo's own run, and the hub brief points full checks at CI instead of the local lock.

**Self-check:** `npm test`

**May touch:** `plugin/skills/hub/`, `plugin/skills/ticket/`, `plugin/hooks/`, `plugin/pack.test.mjs`

**Stops at:** no CI workflow added in other repos without the owner's yes; no push.

**Signs off:** Claude for the lock change (test); owner for CI workflows per repo.

- [ ] Lock path is per repo (under that repo, git-ignored), not machine-wide
- [ ] A lock records its owner (pid, start time); a lock whose owner is gone is cleared with a note
- [ ] Hub brief: full checks run on CI where a workflow exists; the local lock covers fast checks only
- [ ] Test over the skill text and the lock logic

## Progress

- 13 Dec: cut from the lessons log by the vault (SB-25). Not started.
