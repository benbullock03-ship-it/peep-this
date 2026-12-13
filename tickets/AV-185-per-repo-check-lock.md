---
id: AV-185
title: Per-repo check lock replaces the machine-wide one in every brief
status: done
depends: [AV-179]
---

# AV-185 — Per-repo lock

Owner goal, 13 Dec 2026 (the vault lessons-log hit-2 item).

**Done when:** every brief runs the full suite through `<repo>/.peep/checks.lock`; agents in different repos never wait on each other; a dead owner's lock clears itself.
**Self-check:** `npx vitest run plugin/hub/lock.test.mjs plugin/pack.test.mjs`
**May touch:** `plugin/hub/lock.mjs`, its test, the hub skill, bigpeep `brief.md`, ticket `work.md`, `plugin/pack.test.mjs`
**Stops at:** nothing owed
**Signs off:** the owner

- [x] `plugin/hub/lock.mjs run <repo> --owner <who> -- <command>`: `.peep/checks.lock` holds `{ owner, pid }`, waits only while a live pid holds it, clears a dead or garbled lock, releases on exit
- [x] Hub brief, little-peep brief and `/peep:ticket` work.md §4 use it; no machine-wide lock
- [x] Tests: held, dead pid, garbled file, per-repo independence, wait then run, CLI exit code

## Progress

- 13 Dec: `lock.mjs`, `lock.test.mjs` (4 pass), three briefs, pack test.

## Done 2026-12-13

`plugin/hub/lock.mjs`, `plugin/hub/lock.test.mjs`, `plugin/skills/hub/SKILL.md`, `plugin/skills/bigpeep/references/brief.md`, `plugin/skills/ticket/references/work.md`, `plugin/pack.test.mjs`.

## Decisions taken without a ruling

- `.peep/checks.lock` is not committed: add `.peep/checks.lock` to a repo's gitignore if it tracks `.peep/` (this repo does not track it).
- The lock's pid is the `lock.mjs` process, which lives as long as the command, so a killed run frees the lock by the dead-pid rule.
- My own session's run lock in this tool (the scratchpad `checks.lock` the owner's machine used) is a different, older thing and is not touched.
