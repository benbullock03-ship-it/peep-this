---
id: AV-201
status: done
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

## Progress

- 20 Dec: `page.mjs` rewritten as two panels (`panelModel`, `depOrder`, `projectPrompt`, `allPrompt`); `hub.css` re-set in The Register (Lora, DM Sans, JetBrains Mono, ruled rows, light and dark); `client.js` does hash routing, the opened ticket, Copy prompt ("Copied" for 2 s) and the stamp reload. `hub.mjs` adds `ticketText` and passes repo, tickets folder, fast check, home and each ticket's file, excerpt and checks to the page. `tickets_html.py` unchanged. Not committed.

## Checks

1. Two panels at 1440, one column at 390 (projects first, a tap opens tickets): **pass**. 1440: `.cols` grid is `300px 1140px`, `AV-201-1440-pollmapuk-light.png`; 390: view `projects` with `.main` `display:none`, after tapping pollmapuk view `tickets` with `.side` `display:none`, `AV-201-390-projects.png`, `AV-201-390-tickets.png`.
2. No closed or archived ticket: **pass**. 69 rows on the page, the same 69 open tickets `buildModel` keeps; row statuses are in progress, todo, blocked, open, pilot, proposed; test "builds the page" asserts the done fixture ticket is absent.
3. Each project's Copy prompt names its open tickets in dependency order: **pass**. Clicking pollmapuk's button put the prompt on the clipboard (read back in Playwright: "1. 46 ... 7. 49 Seat projection, a later phase (after 48)"); the label read "Copied", then "Copy prompt" after 2.2 s. Test "builds each project's copy prompt" checks order, repo, rules and report.
4. Page under 100 KB: **pass**. `.peep/Tickets.html` 66,057 B (was 266,866 B).
5. `hub.test.mjs` covers the panel model and the prompt builder: **pass**. New tests "builds the two panels", "builds each project's copy prompt", "keeps the opened ticket's text short"; `bash scripts/check.sh`: 291 passed, "check.sh: all legs passed".
6. Shots at 1440 and 390: **pass**. Vault `.playwright-mcp/AV-201-1440-pollmapuk-light.png`, `AV-201-1440-ticket-light.png`, `AV-201-1440-all-dark.png`, `AV-201-390-projects.png`, `AV-201-390-tickets.png`, `AV-201-390-ticket.png`.

## Decisions taken without a ruling

- Ticket text and prompts are gzipped and base64'd into the page, and `DecompressionStream` unpacks them, because the full open-ticket text is 301 KB raw. The opened ticket shows the body without Progress and Checks, cut at about 700 characters, then the Checks list (up to 10), then a link to the whole file.
- Fonts load from Google Fonts with Georgia, Segoe UI and Consolas fallbacks, so the page stays small and still works offline from `file://`. The pixel art, IBM Plex fonts, agents, gates, progress, done, next-up, filters, triage and jump bars are gone from the page. `assets/chick.js` and the Plex files are left on disk.
- The URL holds `#<project slug>` and `#<slug>/<ticket id>` for an open ticket; Back returns to the list it came from. With no hash, 1440 shows All and 390 shows the project list.
- "Waits on" is "you" when the ticket is owed to the owner, otherwise "Claude". At 390 the status goes on a second line under the title.
- The one oxblood (gold in dark) fill is the top "Copy prompt for all"; each project's button is a ghost button.
- The all-projects prompt starts with `/peep:hub go-all` and lists each repo's ids in dependency order. A project prompt is for a session in that repo. Both carry the owner's working rules and the hub lock line.
- This supersedes AV-198's layout, which works on the same files.
