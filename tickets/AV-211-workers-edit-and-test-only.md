---
id: AV-211
title: Workers edit and test only; heavy jobs go to one queue
status: done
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

## Decisions taken without a ruling

- The queue is `<lock home>/.peep/jobs.queue` (JSON lines), beside the machine lock; `lock.mjs request` only appends, `lock.mjs drain` runs jobs in arrival order through the lock with AV-217's retries, appends one result line to the job's `--report` file and removes the entry. `lock.mjs jobs` lists the queue.
- The ticket skill in `~/.claude/skills/ticket/SKILL.md` is a pointer, so the paragraph sits under the pointer line.
- Folded in from the coordinator (live bug, 21 Dec): `lock.mjs run datamapuk ...` took the bare name as a folder and spawned through cmd.exe, so `-m scripts.x` and `./venv/Scripts/python.exe` failed. Now a bare name resolves through hub.json (`PEEP_HUB_JSON`, else `./.peep/hub.json`, by project name or repo folder), then `PEEP_PROJECTS_DIR` (default `C:/Projects`); on Windows commands run through Git Bash when present, else a leading `./` path is made native for cmd.

## Done 2026-12-21

- `plugin/hub/lock.mjs`: `request`, `readJobs`, `drain`, `runJob`/`spawnJob`, `resolveRepo`, `bashPath`, `commandLine`; CLI `request`, `drain`, `jobs`.
- Briefs, one paragraph each: `~/.claude/skills/batch/SKILL.md`, `~/.claude/skills/ticket/SKILL.md`, `plugin/skills/ticket/SKILL.md`, `plugin/skills/hub/SKILL.md` (worker brief and orchestrator drain); the page's copy prompt says the same.
- Tests in `lock.test.mjs`: queue order and report lines; the CLI queues and returns; a real request then `drain` runs under the lock and writes "green" into the report; bare-name resolution; bash and `./` handling. `pack.test.mjs` AV-185 test updated to the new brief. `bash scripts/check.sh`: all legs passed.
