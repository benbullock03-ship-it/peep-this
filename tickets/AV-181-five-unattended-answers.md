---
id: AV-181
title: Every ticket states five unattended answers; ticket refuses one without them
status: done
depends: [AV-158]
---

# AV-181 — Five answers per ticket

Owner grill 13 Dec 2026 (decided).

- [x] Ticket format (formats §2) names `**Done when:**`, `**Self-check:**` (command), `**May touch:**` (paths), `**Stops at:**` (owner steps, caps), `**Signs off:**`
- [x] `/peep:ticket` refuses a ticket missing any, with `refused: ticket lacks <labels>`, and asks the orchestrator to fill them in
- [x] `/peep:qt` drafting and the ticket template include them
- [x] `/peep:hub go-all` fills them in for a pick that lacks them before dispatch
- [x] Test over the skill text

## Progress

- 13 Dec: formats.md §2, qt drafting.md, ticket work.md §1.1, hub go-all step 2; test in `plugin/pack.test.mjs`.

## Done 2026-12-13

Files above; test "tickets state five unattended answers".

## Decisions taken without a ruling

- The refusal applies to attended runs too, as the owner asked ("refuses a ticket missing any"). Existing tickets without the lines are refused until filled in; `go-all` fills them with recommended defaults and records that.
- This repo's older tickets are not backfilled.
