---
id: AV-173
title: Owner steps become tickets owed to the owner
status: todo
depends: [AV-158]
---

# AV-173 — One list of owner steps

Owner decision 13 Dec 2026: "Owed to you" on the hub's tickets page is the one list.

- [ ] `/peep:hub` agent brief and `/peep:ticket` work.md: an agent that stops at an owner step writes or updates a ticket with `owed: you` (the field the hub reads; the repo's equivalent where it has one) holding the exact command, not only the report
- [ ] The hub generator reads the slots as numbers (checked against the vault config: weekday 3 repos, Saturday 9)
- [ ] Test over the skill text, and a hub test with the new slot sizes
