---
id: AV-182
title: An agent keeps one watcher per background job and kills its own on exit
status: done
depends: []
---

> Done by AV-186 (commit b8a3808): one watcher per background job, stopped when the job ends. This file shares the id AV-182 with the push-guard ticket; refer to it as AV-186.

# AV-182 — One watcher per background job

From the vault's lessons log (`Concepts/Lessons.md`, second hit, 13 Dec 2026): duplicate watcher loops piled up and left 24 dead processes.

**Done when:** the agent brief and `/peep:hub` agent prompts state the rule, and a check fails when two live watchers share one background job id.

**Self-check:** `npm test`

**May touch:** `plugin/skills/hub/`, `plugin/skills/ticket/`, `plugin/pack.test.mjs`

**Stops at:** no change to how background jobs are launched; no process killing beyond the agent's own watchers.

**Signs off:** Claude (test over the skill text).

- [ ] Rule in the hub agent brief and ticket skill: one watcher per background job; reuse it, never start a second for the same job
- [ ] A watcher an agent started is stopped by that agent before it finishes (by task or process id, never by name)
- [ ] Test over the skill text for both lines

## Progress

- 13 Dec: cut from the lessons log by the vault (SB-25). Not started.
