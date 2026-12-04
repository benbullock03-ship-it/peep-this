---
id: AV-156
title: Peep ticket hub: generator and Peep-styled page for every open ticket
status: done
depends: []
---

# AV-156 — Peep ticket hub

**What to build:** the open-tickets page as a Peep page. Owner grill, 4 Dec 2026 (vault SB-10, decision 10).

- [x] Generator in the plugin (`plugin/hub/`, Node like `scripts/ticket-index.mjs`): reads a config naming project repos and their tickets folders; writes one static HTML page to the path the config gives
- [x] Same content as the vault's `_tools/tickets_html.py` today: in progress first, owed to you (oldest first, flagged after 14 days), age, depends, per project in priority order
- [x] Triage marks: do / park / drop from a `triage:` frontmatter field (written by `/hub triage`, vault SB-11); untriaged tickets flagged
- [x] Running agents: tickets an agent is on now and commits as they land, read from a run file the hub writes (`.peep/hub-run.json` in the config's home)
- [x] Peep design system from `design/`: tokens, type, mascot, light and dark; checked with peep:shoot at 360 and 1280
- [x] Also writes `owed.json` beside the page (id, title, repo, age, ticket hub anchor) for the widget (AV-162)
- [x] A test over a fixture config with two repos; Welsh Labour Strategy rows hold id, title and status only

## Workflow (owner grill, 4 Dec 2026)

The page's main job is picking the next slot's work before `/peep:hub`.
- [x] "Next up" strip at the top: 3 ready picks sized to the slot (weekday evening 1 repo and 2 tickets, Saturday 3 repos), in the config's priority order, with one Jump for the whole batch
- [x] Every row has a small Jump (copies `/peep:hub go <id>`), and a checkbox; a sticky bar shows "Jump N: /peep:hub go <ids>" and warns when the batch is bigger than the slot or puts two agents in one repo
- [x] Triage marks cycle do / park / drop on click; a "Triage N" bar copies `/peep:hub triage apply <id>=<mark> ...`. The page never writes files (AV-157 handles `triage apply`)
- [x] Search box (id, title) plus chips: ready only, owed, untriaged, in progress, per project. Keys: `/` search, `j`/`k` move, `x` tick, Enter Jump
- [x] Ready vs blocked: a row whose depends are open is dimmed with "waits on <id>"; ready rows get a READY tag
- [x] Reference look: `.peep/sneak/ticket-hub/` preview (Shelf header, owed first, collapsible projects with count bars), kept as `design/ticket-hub/` (static preview with invented ages and marks; the workflow items above are not in it yet)

**Done when:** the vault's Tickets.html is built by this generator with the vault config, matches today's ticket set, and `_tools/tickets_html.py` can be retired (vault side follow-up).

## Done 2026-12-04

- `plugin/hub/hub.mjs` (model + CLI: `node plugin/hub/hub.mjs <config.json>`), `page.mjs`, `hub.css`, `client.js`; assets in `plugin/hub/assets/` (chick.js, two Plex Mono weights; peep.js is read from `plugin/skills/goose/assets/`). The page is one self-contained file (fonts and scripts inlined) and never writes files.
- `plugin/hub/hub.test.mjs`: fixture config with two repos, private repo rows, owed.json, picks (run with `npx vitest run plugin/hub`).
- Shot with Playwright at 1280 and 360, dark and light, over a scratch config of five real repos: no horizontal overflow, no console errors; ticking two rows gave "Jump 2: /peep:hub go TIM-30 TIM-31", a mark click gave a "Triage" bar, search, ready chip, `j`/`k`/`x`/`/` all behaved.
- Real-repo run: 19 open tickets, 3 owed (WL-133, T-70, AV-163).

## Decisions taken without a ruling

- Config is JSON (`hub.json`), paths relative to the config file; no YAML parser dependency.
- Next up: evening = the top-priority repo with ready tickets, up to 2 tickets; Saturday = top 3 repos, one ticket each. Both are built; a chip switches, default by weekday. Owed-to-you, parked and dropped tickets and repos with a running agent are never picked.
- "Two agents in one repo" warning fires when a ticked ticket's repo already has an agent in `hub-run.json`; several tickets in one repo are one agent in series and only trip the slot-size warning.
- A mark cycle returns to the ticket's current mark; the Triage bar lists only changed marks.
- Private (`private: true`) repos show id, title, status and Jump only (no age, depends or triage); their owed rows still appear in Owed and `owed.json`.

## Owed before the "Done when" is fully met

Vault side (not touched here): a vault config naming the live and building repos from `Distilled/`, then retire `_tools/tickets_html.py`. Page for the vault: `node plugin/hub/hub.mjs <vault config>`.
