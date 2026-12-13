---
id: AV-186
title: One watcher per background job, killed when the job ends
status: done
depends: [AV-179]
---

# AV-186 — Watchers

Owner goal, 13 Dec 2026 (duplicate watcher loops were found running machine-wide).

**Done when:** the hub, bigpeep and ticket skills each say one watcher per background job and to stop it when the job ends.
**Self-check:** `npx vitest run plugin/pack.test.mjs`
**May touch:** hub `SKILL.md`, bigpeep `watch.md`, ticket `work.md`, `plugin/pack.test.mjs`
**Stops at:** nothing owed
**Signs off:** the owner

- [x] Hub run: a single timer or poll for the run, stopped at the job's end; close-out lists and stops any left
- [x] Bigpeep: one timer per wave, stopped when the wave ends
- [x] Ticket: wait for the completion notice instead of polling; stop any poll loop you started
- [x] Test over the skill text

## Progress

- 13 Dec: three skill edits and a test.

## Done 2026-12-13

`plugin/skills/hub/SKILL.md` section 2 step 6, `plugin/skills/bigpeep/references/watch.md`, `plugin/skills/ticket/references/work.md` §4, `plugin/pack.test.mjs` "one watcher per background job". `plugin/hub/lock.mjs` already releases its lock on exit.

## Decisions taken without a ruling

- Prose rules only: a skill cannot enforce process hygiene, and the lock file's dead-pid rule already covers the one shared resource.
