---
id: AV-198
title: Ticket page you can read at a glance - what needs me first, repos collapsed
status: closed
depends: []
---

# AV-198 — The ticket page says what needs the owner, then gets out of the way

Owner, 20 Dec 2026: the ticket page (`plugin/hub/page.mjs`, `hub.css`, `client.js`, written to the vault's `.peep/Tickets.html` by `hub.mjs page`) "is far too dense at the moment and it's not clear what I'd actually be working from". Today it shows every open ticket (65) and the owed items (21) at once, with a tag, a jump link, a status and several marks on every row.

(Recreated by the hub on 20 Dec at 17:56: the first copy, never committed, disappeared when a session was cut off by a usage limit.)

Owner's rulings (20 Dec, AskUserQuestion):
1. **Top of page: what needs me.** Owed steps and rulings come first, each with its one command or choice. Then what the agents are doing now (from `hub-run.json` and the first lines of `Runs/agents/*.md`). Then next up.
2. **Ticket list collapsed per repo.** One row per project, with its counts and its next ticket; a click opens its tickets. Nothing is expanded by default.
3. **Row fields: id, title and status only.** Everything else (blocked-by, age, last agent result, tags, marks) is behind a click on the row.
4. **Owed items grouped by action type, oldest first:**
   - Rulings: pick an option.
   - Commands to paste: `!` lines, with a copy button.
   - Places to visit: GitHub, Cloudflare and so on, with links.

   Welsh Labour Strategy and other private projects show step titles only.

**Done when:** the page opens with a "Needs you" block grouped as in 4, then a "Running now" block, then "Next up" (at most the slot's picks), then one collapsed row per project. Ticket rows show id, title and status, and the other fields appear when a row is expanded. The triage line copy and the existing data (owed.json, the stamp reload) still work.
**Self-check:** `npm run build && npx vitest run plugin/hub/hub.test.mjs plugin/hub/extras.test.mjs`. Then `/peep:shoot` on the output of `node plugin/hub/hub.mjs page` at 1440x900 and 390x844, with these questions written first: "can I tell in 5 seconds what needs me?", "is any project expanded on load?" and "does each row show only id, title and status?".
**May touch:** `plugin/hub/page.mjs`, `plugin/hub/hub.css`, `plugin/hub/client.js`, `plugin/hub/hub.mjs` (page model only), their tests and fixtures.
**Stops at:** the vault's `_tools/tickets_html.py` (other repo), check scripts.
**Signs off:** the owner, from the screenshots.

- [ ] Needs you block, grouped by action type, oldest first, copy buttons
- [ ] Running now block from hub-run.json and Runs/agents first lines
- [ ] Next up block
- [ ] One collapsed row per project; rows show id, title and status only, the rest on expand
- [ ] Tests updated; shoot screenshots at desktop and phone width in the report

**Closed 20 Dec 2026 (owner triage):** replaced by AV-201.
