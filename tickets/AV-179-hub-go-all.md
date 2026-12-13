---
id: AV-179
title: /peep:hub go-all runs a whole sitting from the vault with no input
status: done
depends: [AV-157, AV-158, AV-164, AV-173, AV-174, AV-175]
---

# AV-179 — go-all

Owner, 13 Dec 2026: "I want the peep hub to run everything... run asap".

- [x] `/peep:hub go-all`, and `/peep:hub` with no arguments when `hub.json` has `auto: true`
- [x] Status from hub.json, repos and tickets; picks per today's slot (weekday or Saturday)
- [x] Up to `maxConcurrent` (3) repo agents, the rest queued and started as each finishes
- [x] Brief: red/green, Progress, evidence, quiet checks, `/code-review` then `/simplify`, caps for unattended runs (`caps` in hub.json, default 150 turns and 90 minutes)
- [x] Each agent writes `Runs/agents/<repo>.md`
- [x] Owner steps become tickets owed to the owner
- [x] Close-out: results table, task app, canvas lanes, distilled notes with `updated` bumped, vault refresh, Runs note, handoff of 25 lines or fewer, all from the config's `vault` block
- [x] Welsh Labour Strategy sends nothing outside; no push or deploy beyond what the push guard allows
- [x] Test over the skill text

## Progress

- 13 Dec: skill section 5, config keys `auto`, `caps`, `vault`, close-out step 4; `plugin/pack.test.mjs`. The vault's `.peep/hub.json` gets the `vault` block and `auto: true` (vault commit).

## Done 2026-12-13

`plugin/skills/hub/SKILL.md` (config, close-out step 4, section 5); test "hub go-all runs a whole sitting unattended". Not yet run live end to end: that is the first real `/peep:hub go-all` from the vault (AV-178 step 1 installs the plugin; the owner or coordinator runs it).

## Decisions taken without a ruling

Recommended; owner may overrule.
- Caps are given as a brief line to each agent (the Agent tool has no turn limit); the defaults are 150 turns and 90 minutes.
- With nothing ready, go-all lists what is owed to the owner and stops at the handoff instead of inventing work.
- Sunday uses the weekday slot.
