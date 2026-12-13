---
id: AV-184
title: go-all all mode: every ready ticket in every project, no slot limits
status: done
depends: [AV-179, AV-175]
---

# AV-184 — go-all, all mode

Owner goal, 13 Dec 2026: open the vault, run `/peep:hub go-all`, and agents work through every ready ticket in every project with no owner input.

**Done when:** with `auto: true` the hub skill loops over the whole ready list, three repo agents at a time, and closes out once with a `## Handoff` section.
**Self-check:** `npx vitest run plugin/pack.test.mjs`
**May touch:** `plugin/skills/hub/SKILL.md`, `plugin/pack.test.mjs`
**Stops at:** a live end-to-end run is the owner's first `/peep:hub go-all` (AV-178 installs the plugin)
**Signs off:** the owner

- [x] `auto: true` or the arg `all` ignores `slots`; `go-all slot` keeps them
- [x] Dispatch up to `maxConcurrent`, queue the rest, start the next ready ticket anywhere as each agent finishes, in priority order, until none is left
- [x] Owed tickets, tickets blocked by one, parked or dropped ones, and tickets doing elsewhere are skipped and listed, never waited on
- [x] Agents keep the `caps` (150 turns, 90 minutes) and move to their repo's next ready ticket in the same agent; a capped agent's next ticket goes to a fresh one
- [x] One final close-out; the handoff is a `## Handoff` section in the Runs note (the vault's SessionStart hook reads it)
- [x] Test over the skill text

## Progress

- 13 Dec: "All mode" paragraph in section 5; vault close-out step 4 adds `## Handoff`; test.

## Done 2026-12-13

`plugin/skills/hub/SKILL.md` section 5 and section 3 step 4; test "go-all all mode loops over every ready ticket and closes out once".

## Decisions taken without a ruling

- Decided by the owner: no slot limits in all mode. The `go-all slot` argument is added so a sized sitting is still possible.
- Tickets `doing` in another session are skipped (the ticket skill already treats them as in hand elsewhere).
