---
id: AV-189
title: Plan resumes orphaned in-progress tickets first; owed detected in the vault's body format
status: done
depends: [AV-188]
---

# AV-189 — Resume and owed detection

Owner goal, 13 Dec 2026, from the first live `plan` run.

**Done when:** an in-progress ticket with no live agent leads the plan as "resume"; a repo with live-agent evidence is skipped; `**Status:** open, owed to you` in the body counts as owed.
**Self-check:** `npx vitest run plugin/hub`
**May touch:** `plugin/hub/hub.mjs`, `plugin/hub/extras.mjs`, `plugin/hub/hub.test.mjs`
**Stops at:** nothing owed
**Signs off:** the owner

- [x] Live evidence per repo: `<repo>/.peep/checks.lock` with a live pid, a `Runs/agents/<repo>.md` written in the last 30 minutes, or a `working` agent in `hub-run.json`
- [x] No evidence: in-progress tickets are `resume`, first in their repo's list, and repos with a resume start first
- [x] Evidence: the repo's in-progress tickets are skipped as "a live agent is on it" and the repo's ready tickets wait
- [x] Owed also read from `**Status:** ... owed to you|the owner` and `**Owed:** you|owner`
- [x] Test: resume, live, vault-format owed

## Progress

- 13 Dec: `repoLive`, plan changes, `bodyOwed`; the live plan now shows resumes first and SB-19..21 under owed.

## Done 2026-12-13

`plugin/hub/extras.mjs` `repoLive`, `plugin/hub/hub.mjs` (`bodyOwed`, `plan`), `plugin/hub/hub.test.mjs`.

## Decisions taken without a ruling

- A resumed ticket skips the five-answers warning: it already has its brief in the ticket's Progress.
- A fresh report line (30 minutes) is the only evidence for an agent started outside `hub-run.json`; agents should write their first report line at the start of a ticket.
