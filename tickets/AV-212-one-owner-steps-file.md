---
id: AV-212
title: One owner-steps list the hub reads; the other lists are generated
status: open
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
