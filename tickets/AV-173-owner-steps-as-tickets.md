---
id: AV-173
title: Owner steps become tickets owed to the owner
status: done
depends: [AV-158]
---

# AV-173 — One list of owner steps

Owner decision 13 Dec 2026: "Owed to you" on the hub's tickets page is the one list.

- [x] `/peep:hub` agent brief and `/peep:ticket` work.md: an agent that stops at an owner step writes or updates a ticket with `owed: you` (the field the hub reads; the repo's equivalent where it has one) holding the exact command, not only the report
- [x] The hub generator reads the slots as numbers (checked against the vault config: weekday 3 repos, Saturday 9)
- [x] Test over the skill text, and a hub test with the new slot sizes

## Progress

- 13 Dec: `picks` now spreads the weekday slot across `slots.weekday.repos` repos (it took one repo before); `owed: owner` is read as well as `you`; the page's weekday chip reads the slot instead of the fixed "Evening: 1 repo"; hub and work.md text; AV-178 is the first such ticket (the owner's install steps).

## Done 2026-12-13

`plugin/hub/hub.mjs` (`picks`, `readTickets`), `plugin/hub/page.mjs`, `plugin/hub/hub.test.mjs` "sizes picks from numeric slots across repos, and reads owed: owner", `plugin/skills/hub/SKILL.md`, `plugin/skills/ticket/references/work.md` §5.3, `plugin/pack.test.mjs`. Vault config values (weekday 3 repos, Saturday 9) loaded earlier through `loadConfig` (AV-157).

## Decisions taken without a ruling

Recommended; owner may overrule.
- Saturday picks stay at one ticket per repo, as before; the vault's `saturday.tickets: 3` is shown on the page but not used for picking.
- `owed: owner` is accepted as a synonym of `owed: you`.
