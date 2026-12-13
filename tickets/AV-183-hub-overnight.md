---
id: AV-183
title: Hub overnight mode: report-only agents in the last 15 minutes of a sitting
status: done
depends: [AV-179, AV-164]
---

# AV-183 — Overnight

Owner grill 13 Dec 2026 (decided).

**Done when:** `/peep:hub go-all` ends by starting capped, report-only agents whose reports the vault's morning brief can read.
**Self-check:** `npx vitest run plugin/pack.test.mjs`
**May touch:** `plugin/skills/hub/SKILL.md`, `plugin/hub/hub.config.example.json`, `plugin/pack.test.mjs`
**Stops at:** reading the reports in the morning brief is a vault step (owner, below); no agent applies a proposal
**Signs off:** the owner

- [x] Section 6 of the hub skill: in the last 15 minutes of a sitting (`go-all until HH:MM`, else `overnight.until`, default 22:30) start report-only agents (triage and research), at most `maxConcurrent`, with caps
- [x] Report-only: Edit or Write for exactly one file, `Runs/overnight/<repo>.md`; no git write, push, install or task app; private projects ids and marks only
- [x] Config key `overnight` in the example config
- [x] Test over the skill text

## Progress

- 13 Dec: section 6, config example, test.

## Done 2026-12-13

`plugin/skills/hub/SKILL.md` section 6; `plugin/pack.test.mjs` "hub overnight starts report-only agents with caps".

## Owed before done

Vault step for the owner (AV-178 step 8): `C:\Projects\Bens Second Brain\_tools\morning_brief.py` `build_prompt` should add: "Also read the first line of each file in Runs/overnight/ and list them in the task notes, one per line." Its allowed tools already include Read. Update `_tools/test_morning_brief.py` for the changed prompt. Not done here: the vault's script is another session's.

## Decisions taken without a ruling

- Report-only is enforced by the brief, not a hook: a hook cannot tell an overnight agent from the owner's own session, and a marker file would block the owner's edits while it exists.
- Agents start after close-out so the vault is written first; the run does not wait for them.
- Caps: the `go-all` caps with `maxTurns` halved.
