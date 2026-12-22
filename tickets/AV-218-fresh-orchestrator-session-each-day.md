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

- 22 Dec: `handoff.mjs run evening|morning <hub.json>` is the command the scheduled tasks call, so no wrapper is needed. Each starts a new `claude -p --permission-mode auto` in the hub's home. The evening one exits 1, so the task shows as failed, unless this run wrote a complete handoff and Runs note.
- The first live evening run found a bug: this machine sets `PEEP_HUB_JSON` to the vault, so a pack-up in a scratch home regenerated the vault's ticket page files (`Tickets.html`, `Tickets.stamp.js`, `owed.json`, `owed.md`, `ticktick.json`, all generated, without GitHub results). `run` now sets `PEEP_HUB_JSON` to its own config; test red then green.

- Live proof in a scratch home (one owed ticket, one worker, one queued job): `run evening` ended `evening: handoff complete`, exit 0. A fresh `claude -p` given only `handoff.mjs morning` read the handoff and the Runs note, then named the same three: T-1 owed, T-2's worker, the queued `npm test`. No `--resume`. It named them in its closing report, not in its first reply as the prompt asks.
- That morning session found `hub.mjs summary` crashing: summaries went to a folder `.peep/runs`, but `/peep:packup` writes its run count to a file of that name, so the evening step would have broken the next summary. Summaries now go to `.peep/summaries/`; test red then green. The vault had no `.peep/runs` yet, so nothing needs moving.

## Checks

1. pass: a new session starts from the evening handoff alone and names the same open items, no `--resume`; evidence: the scratch-home run above. Not yet seen with the real vault (second agent step).
2. pass: the Runs note follows `runs.md`; evidence: `handoff.mjs check` said `handoff complete` on the live note
3. pass: a test checks the required sections; evidence: `handoff.test.mjs`, 4 passed

## Agent steps

- [ ] Register the two tasks from PowerShell. This run was told not to touch scheduled tasks. The definitions were built in memory without error, not registered.

```powershell
$node = 'C:\Program Files\nodejs\node.exe'
$vault = 'C:\Projects\Bens Second Brain'
$script = '"C:/Projects/agentview widget/plugin/hub/handoff.mjs"'
Register-ScheduledTask -TaskName 'Peep hub evening' `
  -Action (New-ScheduledTaskAction -Execute $node -Argument "$script run evening .peep/hub.json" -WorkingDirectory $vault) `
  -Trigger (New-ScheduledTaskTrigger -Daily -At 21:30) `
  -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1))
Register-ScheduledTask -TaskName 'Peep hub morning' `
  -Action (New-ScheduledTaskAction -Execute $node -Argument "$script run morning .peep/hub.json" -WorkingDirectory $vault) `
  -Trigger (New-ScheduledTaskTrigger -Daily -At 08:30) `
  -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 13))
```

  Check: `Get-ScheduledTask -TaskName 'Peep hub*'`. Undo: `Unregister-ScheduledTask -TaskName 'Peep hub evening','Peep hub morning' -Confirm:$false`.

- [ ] After the first real night, read both tasks' `LastTaskResult` (`Get-ScheduledTaskInfo`) and confirm the morning session named the evening's open items.

## Owed before done

- The two agent steps above.
