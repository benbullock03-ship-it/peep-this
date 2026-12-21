---
id: AV-218
title: A fresh orchestrator session each day; pack up each evening
status: open
depends: [AV-216]
---

# AV-218: Daily orchestrator, evening pack-up, morning handoff start

**Why:** owner decision 20, 21 Dec 2026: "a fresh orchestrator session each day. Pack up each evening; the morning session starts from the handoff." A day-long orchestrator context fills and drifts (the 21 Dec run).

**What to build:** an evening step (scheduled, or the last hub pass) that runs `/peep:packup` for the orchestrator: writes `.peep/handoff.md` with open workers, queued lock jobs, owed items and the next picks, and a Runs note with a final `## Handoff` whose `Start:` line the SessionStart hook prints. A morning scheduled task starts a new orchestrator session that reads only the handoff, `Now.md` and the run summary (AV-216), and says what it picked up. The previous session is not resumed.

**Done when:**
- After an evening pack-up, a new session starts from the handoff alone and names the same open items, with no `--resume`.
- The Runs note follows `.claude/rules/runs.md` (frontmatter `date`, `projects`, `tickets`; final `## Handoff`).
- A test checks the handoff holds the required sections; `scripts/check.sh` passes.

**May touch:** `plugin/skills/packup/SKILL.md`, `plugin/skills/hub/SKILL.md`, the scheduled task definition, the vault's Runs template, tests.

**Depends:** AV-216. Links: AV-212.
