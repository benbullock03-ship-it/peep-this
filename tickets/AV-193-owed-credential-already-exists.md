---
id: AV-193
title: The owed list flags a credential step whose key already sits in a repo's env file
status: done
depends: []
---

# AV-193 — A key that already exists is never owed

Found 15 Dec 2026 (lessons log, hits 2): Claude asked the owner to sign up for a Stat-Xplore key that was already `STAT_PLORER_API_KEY` in datamapuk's and datamap.cymru's `.env`.

**Done when:** `hub.mjs owed` marks a step naming a `*_KEY`, `*_TOKEN`, `*_SECRET` or `*_PASSWORD` variable as `NOT OWED, already exists: <name> in <file>` when a non-private repo's `.env` or `local.env` holds that name or a spelling within 2 edits; values are never read into the output.
**Self-check:** `npx vitest run plugin/hub/hub.test.mjs`
**May touch:** `plugin/hub/hub.mjs`, `plugin/hub/hub.test.mjs`
**Stops at:** private repos' env files are not read
**Signs off:** the owner

- [x] `readEnvNames` (names only, private repos skipped) and `credentialsIn` (edit distance 2 on squashed names)
- [x] `owedSteps` attaches `found`; `formatOwed` prints it
- [x] Test: red before the change, green after (19 pass)
