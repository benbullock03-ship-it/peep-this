---
id: AV-211
title: Workers edit and test only; heavy jobs go to one queue
status: open
depends: [AV-206]
---

# AV-211: Workers never run long builds themselves

**Why:** owner decision 11, 21 Dec 2026: "workers edit and test only. Heavy jobs go to one queue (the lock), run by the orchestrator or the server." A sweep agent ran a full suite for over 1h45 holding the machine lock (see AV-200).

**What to build:**
- Update the briefs in `~/.claude/skills/batch/SKILL.md` and `~/.claude/skills/ticket/SKILL.md`, and `plugin/skills/ticket/SKILL.md` and `plugin/skills/hub/SKILL.md`: a worker edits and runs only its fast, diff-scoped check; any build, full suite, re-ingest or record build is requested through the lock queue (`hub/lock.mjs`) and run by the orchestrator or, for data jobs, by the Hawk server (HK-72). The worker records the request in its report and moves on.
- Give `lock.mjs` a `request` entry (queue a named job with its command and repo) that the orchestrator drains one at a time.

**Done when:**
- Both skill briefs and the plugin skills carry the rule in one short paragraph each.
- A worker can queue a heavy job and finish; the orchestrator runs it under the lock and writes the result to the worker's report.
- A test covers the queue entry and ordering; `scripts/check.sh` passes.

**May touch:** `~/.claude/skills/batch/SKILL.md`, `~/.claude/skills/ticket/SKILL.md`, `plugin/skills/hub/SKILL.md`, `plugin/skills/ticket/SKILL.md`, `plugin/hub/lock.mjs`, tests.

**Depends:** AV-206. Links: HK-72, AV-213.
