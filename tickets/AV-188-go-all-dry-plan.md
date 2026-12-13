---
id: AV-188
title: go-all --dry prints the plan without dispatching
status: done
depends: [AV-184, AV-187]
---

# AV-188 — go-all plan

Owner goal, 13 Dec 2026: check tomorrow's run against the live hub.json before the owner starts it.

**Done when:** `node "<plugin>/hub/hub.mjs" plan` prints the ready tickets in order, the skipped owner items and the agent waves from the live vault config; `/peep:hub go-all --dry` prints only that.
**Self-check:** `npx vitest run plugin/hub/hub.test.mjs plugin/pack.test.mjs`
**May touch:** `plugin/hub/hub.mjs`, its test, hub `SKILL.md`, `plugin/pack.test.mjs`
**Stops at:** nothing owed
**Signs off:** the owner

- [x] `plan(model, { all })` and `formatPlan`: ready tickets per repo in priority order; waves (up to `maxConcurrent` start now, the rest queue); skipped owed, blocked by an owner step, doing elsewhere, parked or dropped, repo busy; later tickets; tickets missing the five answers; private repos ids only
- [x] CLI `plan [config] [--all|--slot]`; all mode when `auto` is true
- [x] `go-all --dry` in the skill: prints the command's output, dispatches and writes nothing
- [x] Tests: a fixture plan with an owner step, a blocked ticket, a doing ticket and a private repo

## Progress

- 13 Dec: code, tests, skill text. Run against the vault's live `.peep/hub.json`; output sent to the coordinator.

## Done 2026-12-13

`plugin/hub/hub.mjs` (`plan`, `formatPlan`, CLI), `plugin/hub/hub.test.mjs` "plans the go-all work list", `plugin/skills/hub/SKILL.md` section 7, `plugin/pack.test.mjs`. Live run: 18 ready tickets in 6 repos, three agents start, the rest queue.

## Decisions taken without a ruling

- A ticket `doing` is never picked (the ticket skill treats it as in hand elsewhere), even if no agent is on it; the plan lists them so the owner can spot stale ones.
- A ticket whose dependency is an owed ticket is "blocked by an owner step"; one waiting on an ordinary open ticket is "later".
- Slot mode also caps repos to `slots.weekday.repos`.
