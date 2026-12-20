---
id: AV-201
status: open
---

# AV-201: The ticket page becomes two panels, with a copy-prompt button per project

**Why:** the owner, 20 Dec 2026, on `.peep/Tickets.html` (267 KB on one scroll): "too complicated… we just need to be showing tickets and then the projects… a couple panels… copy a prompt and it does everything that's recommended".

## Owner decisions (grill, 20 Dec 2026)

1. **Layout:** two panels on one screen, with no long scroll.
   - The left panel is a narrow list of projects, each with one status line: open, in progress, owed to the owner.
   - Clicking a project fills the right panel with its tickets. "All" at the top shows every open ticket.
   - The URL keeps the selected project (`#pollmapuk`).
2. **Ticket row:** one line holding id, title, status and who it waits on (Claude or you).
   - Clicking a row opens the ticket's text inside the right panel, with Back to the list.
   - Age, checks, dependencies and commands appear only in the opened ticket.
3. **Copy-prompt buttons:** one per project, plus one at the top for all projects.
   - Each copies a ready prompt for Claude Code that works every open ticket in that project in dependency order, taking the recommended answer on every open decision.
   - The prompt also names the repo, follows the working rules (one commit per ticket, check-fast green before push, the release gate) and ends with a report.
   - Copying shows "Copied" for 2 seconds.
4. **Removed:** closed and archived tickets, and every shell command and check detail on rows. The run log and jump links may stay only if they fit in a panel without adding scroll.

**Design:** follow the datamap system as the source of truth: datamap.uk's DESIGN.md "The Register" (Lora headings, DM Sans text, JetBrains Mono ids, ruled rows, no cards or pills), with light and dark modes. The page still works from a `file://` URL with no server.

**Done when:**
- the page shows two panels at 1440 and stacks to one column at 390 (projects first, a tap opens the tickets);
- it lists no closed or archived ticket;
- each project's Copy prompt holds a prompt that names that project's open tickets in dependency order;
- the page is under 100 KB;
- `hub.test.mjs` covers the panel model and the prompt builder;
- there are shots at 1440 and 390.

**May touch:** `plugin/hub/page.mjs`, `hub.css`, `client.js`, `hub.mjs` (the page command only), and tests.
**Stops at:** the hub's other commands, and the vault's `tickets_html.py` (it calls the page command and should need no change).
