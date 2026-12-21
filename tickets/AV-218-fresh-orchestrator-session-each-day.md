---
id: AV-218
title: A fresh orchestrator session each day; pack up each evening
status: in-progress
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

## Progress

- `plugin/hub/handoff.mjs`: `checkHandoff` (handoff lines Open workers, Queued lock jobs, Owed, Next picks, Start; Runs note frontmatter `date`, `projects`, `tickets` and a final `## Handoff` with a `Start:` line, per the vault's `.claude/rules/runs.md`), `morningPrompt` (only the handoff, `Now.md`, the last run summary and the last Runs note with a handoff; says never `--resume`). CLI `check` and `morning`.
- `plugin/skills/packup/references/note.md`: "Orchestrator handoff" variant. `plugin/skills/hub/SKILL.md` section 6b: evening step, morning command, the two scheduled tasks.
- Test `handoff.test.mjs` (complete handoff passes; each missing section named; morning prompt reads only the four files). `bash scripts/check.sh`: all legs passed (339 tests).

## Decisions taken without a ruling

- Times: evening 21:30 (before the overnight tail ends at 22:30), morning 08:30 (before the 09:00 vault refresh). 
- No vault Runs template file exists; the rule file `.claude/rules/runs.md` is the template, and `handoff.mjs check` enforces it.

## Owed before done

- Register the two scheduled tasks ("Peep hub evening" 21:30, "Peep hub morning" 08:30, working folder the vault): not done here, as this worker was limited to Edit and Write. Plan: a vault session adds a small wrapper beside `_tools/morning_brief.cmd` that runs `claude -p --permission-mode auto` with the output of `node "C:/Projects/agentview widget/plugin/hub/handoff.mjs" morning`, then registers it with `schtasks /Create /TN "Peep hub morning" /SC DAILY /ST 08:30 /TR <wrapper>` (and the evening one the same way).
- The live proof: after one evening pack-up, a new session started from the handoff alone names the same open items.
