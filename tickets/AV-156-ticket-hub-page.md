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

**Done when:** the vault's Tickets.html is built by this generator with the vault config, matches today's ticket set, and `_tools/tickets_html.py` can be retired (vault side follow-up).
