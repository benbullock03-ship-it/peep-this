---
id: AV-212
title: One owner-steps list the hub reads; the other lists are generated
status: in-progress
depends: []
---

# AV-212: One list of what the owner must do

**Why:** owner decision 12, 21 Dec 2026: one owner-steps file the hub reads; "tickets hold the work, and the other lists are generated." Four lists exist today and drift: the Runs plan's "At the computer" section (`Runs/2026-12-21 plan.md`), TickTick tasks, `Now.md` (generated from `Canvas/Loose ends.canvas`), and the push log. The hub skill already says the ticket hub's "Owed to you" (tickets with `owed: you` in frontmatter) is "the one list".

**What to build:** make tickets with `owed: you` the single source. A generator writes from them: the vault's "At the computer" block in the run plan, the TickTick tasks (title "Project: issue", details only the exact command), and the `Now.md`/canvas owed entries. The push log stays a log of what was pushed, and parked pushes appear as owed tickets, not log lines. Remove hand-written owner lists from plans and briefs; the hub's headless-ask handling (AV-207) writes into this list.

**Done when:**
- Closing an owed ticket removes its line from every generated list on the next refresh; adding one adds it.
- No hand-edited owner list remains in the run plan template or hub skill.
- A test covers generation from two sample tickets; `scripts/check.sh` passes in each repo touched.

**May touch:** `plugin/` hub generator and skills, the vault's `_tools/` (generated files only through their generator) and `Runs/` plan template, this ticket. Not the generated vault files by hand.

**Depends:** none. Links: AV-207.

## Progress

- Plugin side built: every `hub.mjs page` run (so every vault refresh) writes `owed.md` ("## At the computer") and `ticktick.json` beside the page, from `owed: you` tickets only (`owedLists` in `plugin/hub/hub.mjs`). Private repos give ids only.
- Hub skill: the `run` Owner column and the task-app step read the generated lists; parked pushes become owed tickets, never push-log or plan lines.
- Test: `hub.test.mjs` "generates the owner lists from owed tickets only, and a closed one drops out on the next run (AV-212)". `bash scripts/check.sh`: all legs passed (334 tests).

## Decisions taken without a ruling

- The generated lists sit beside the ticket page (the vault's `.peep/`), not as new vault notes, so no new generated file appears in the vault without its owner deciding where.
- No run plan template exists in the vault (`Runs/2026-12-21 plan.md` is a one-off note), so there is no template to strip; the hub skill tells plans to link `owed.md` instead of keeping a list.
- The TickTick sync stays an orchestrator step reading `ticktick.json` (the plugin has no TickTick client).

## Owed before done

- Vault `_tools/now.py` (Now.md) should read `.peep/owed.md` for its owed entries instead of canvas cards; this worker was cleared to edit only the vault's `hub.json`. A vault session does it, with the vault's `bash scripts/check.sh`.
- The vault's new `.peep/owed.md` and `.peep/ticktick.json` (after the next refresh) need tracking or ignoring like `.peep/Tickets.html`.
