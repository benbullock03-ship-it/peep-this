---
id: AV-197
title: Record a green fast check so the push guard can allow a push to main
status: closed
depends: []
---

**Archived 21 Dec 2026 (owner sign-off):** done in commits `7ef5e29` and `915ab06` (one PreToolUse hook, green and release stamps, push guard reads the stamp). The push guard itself stays off until one clean push proves the stamp (owner decision 9 of 21 Dec); that is not this ticket's job.

# AV-197 — The push guard knows when the fast check is green

Found 20 Dec 2026 (setup cleanup): the global rule allows a push to main once the repo's fast check is green, but Peep keeps no record of a fast-check result (`.peep/logs/` names are ad hoc). The push guard therefore asks before every push to main, and a headless hub session (`claude -p --permission-mode auto`) cannot answer that prompt.

**Done when:** `hub/lock.mjs` (or the fast-check wrapper) writes `<repo>/.peep/fast-check.json` with the command, exit code, HEAD and a hash of `git status --porcelain`; the push guard allows a push to main when the latest record is green for the current HEAD and a clean tree, and asks otherwise.
**Self-check:** `npx vitest run plugin/hooks/push-guard.test.mjs plugin/hub/lock.test.mjs`
**May touch:** `plugin/hub/lock.mjs`, `plugin/hooks/push-guard.mjs` and their tests, `plugin/skills/hub/SKILL.md`
**Stops at:** repo check scripts (off limits to agents)
**Signs off:** the owner

- [ ] Record written on every locked fast check
- [ ] Guard allows on a matching green record, asks otherwise
