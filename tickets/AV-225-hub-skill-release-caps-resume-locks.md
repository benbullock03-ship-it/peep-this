---
id: AV-225
title: Hub skill - one release command, enforced caps, no resume of a live worker, one machine lock
status: done
depends: []
---

# AV-225: Hub skill and locks

**Why:** audit of 21 Dec (vault `Runs/2026-12-21 2015 uninterrupted runs grill.md`, items 3, 4, 6 and 8); owner decision 9. The brief told workers to run the release gate and the release as two commands, which the auto-mode rules deny; worker caps lived only in the brief; the supervisor called a worker silent after 25 minutes although workers report only at the end, so a live session could be resumed; close-out ran each repo's `fullCheck` on the laptop (datamap.uk's takes about 2 h 15 min); `work.md` said "never a machine-wide lock" while the Stop hook and `check-gate` take one.

**What to build:**
- `plugin/skills/hub/SKILL.md`: the release is the exact single command in the project's `release` key (gate chained before the release); the go-all spawn passes `--max-turns <caps.maxTurns>` inside `timeout <caps.minutes>m`; a stuck or silent worker is resumed only after its background task has exited; close-out runs a `fullCheck` only when it is `ci:` or short, and skips `none`.
- `plugin/hub/supervisor.mjs`: a worker with no report is silent only when its pid is not alive.
- `plugin/skills/ticket/references/work.md`: heavy jobs take the one machine lock at `~/.peep/checks.lock`.

**Done when:** a test shows a live-pid worker is not silent and a dead one is; the pack test checks the spawn line carries the caps; `bash scripts/check.sh` passes.

**Self-check:** `npx vitest run plugin/hub/supervisor.test.mjs plugin/pack.test.mjs`.

**May touch:** `plugin/skills/hub/SKILL.md`, `plugin/hub/supervisor.mjs`, `plugin/hub/supervisor.test.mjs`, `plugin/skills/ticket/references/work.md`, `plugin/pack.test.mjs`, `plugin/README.md`.

**Stops at:** any change to what the push guard or release gate refuses.

**Signs off:** the owner.

## Decisions taken without a ruling

- AV-174 kept `--max-turns` out of every skill; the owner's 21 Dec approval puts it on the hub's spawn line, so `pack.test.mjs` now keeps it out of briefs and `work.md` only and checks the spawn line, and the README's caps section says so.
- "Short" for a close-out `fullCheck` means known to finish within the fast-check limit in `plugin/hub/time-limits.json` (5 min); a long or unknown one is left to CI and named in the results table.
- The wall-clock limit is GNU `timeout -k 60` (in Git Bash on Windows); a worker it ends goes through the existing classify-and-resume step.
- `pack.test.mjs`'s AV-185 lock test now checks `work.md` for the machine lock; Big Peep's `brief.md` still names the per-repo lock and is left for its own ticket.
- `hub-run.json` entries may carry the worker's `pid` when the orchestrator knows it; without one the supervisor works as before and the prose rule (resume only after the exit notice) applies.

## Done 2026-12-21

- Test "a worker with no report is silent only once its pid has exited, never while it is alive (AV-225)" in `plugin/hub/supervisor.test.mjs`; the spawn-line check in `plugin/pack.test.mjs`.
