---
id: AV-156
title: Peep ticket hub: generator and Peep-styled page for every open ticket
status: todo
depends: []
---

# AV-156 — Peep ticket hub

**What to build:** the open-tickets page as a Peep page. Owner grill, 4 Dec 2026 (vault SB-10, decision 10).

- [ ] Generator in the plugin (`plugin/hub/`, Node like `scripts/ticket-index.mjs`): reads a config naming project repos and their tickets folders; writes one static HTML page to the path the config gives
- [ ] Same content as the vault's `_tools/tickets_html.py` today: in progress first, owed to you (oldest first, flagged after 14 days), age, depends, per project in priority order
- [ ] Triage marks: do / park / drop from a `triage:` frontmatter field (written by `/hub triage`, vault SB-11); untriaged tickets flagged
- [ ] Running agents: tickets an agent is on now and commits as they land, read from a run file the hub writes (`.peep/hub-run.json` in the config's home)
- [ ] Peep design system from `design/`: tokens, type, mascot, light and dark; checked with peep:shoot at 360 and 1280
- [ ] Also writes `owed.json` beside the page (id, title, repo, age, ticket hub anchor) for the widget (AV-162)
- [ ] A test over a fixture config with two repos; Welsh Labour Strategy rows hold id, title and status only

## Workflow (owner grill, 4 Dec 2026)

The page's main job is picking the next slot's work before `/peep:hub`.
- [ ] "Next up" strip at the top: 3 ready picks sized to the slot (weekday evening 1 repo and 2 tickets, Saturday 3 repos), in the config's priority order, with one Jump for the whole batch
- [ ] Every row has a small Jump (copies `/peep:hub go <id>`), and a checkbox; a sticky bar shows "Jump N: /peep:hub go <ids>" and warns when the batch is bigger than the slot or puts two agents in one repo
- [ ] Triage marks cycle do / park / drop on click; a "Triage N" bar copies `/peep:hub triage apply <id>=<mark> ...`. The page never writes files (AV-157 handles `triage apply`)
- [ ] Search box (id, title) plus chips: ready only, owed, untriaged, in progress, per project. Keys: `/` search, `j`/`k` move, `x` tick, Enter Jump
- [ ] Ready vs blocked: a row whose depends are open is dimmed with "waits on <id>"; ready rows get a READY tag
- [ ] Reference look: `.peep/sneak/ticket-hub/` preview (Shelf header, owed first, collapsible projects with count bars), kept as `design/ticket-hub/` (static preview with invented ages and marks; the workflow items above are not in it yet)

**Done when:** the vault's Tickets.html is built by this generator with the vault config, matches today's ticket set, and `_tools/tickets_html.py` can be retired (vault side follow-up).
