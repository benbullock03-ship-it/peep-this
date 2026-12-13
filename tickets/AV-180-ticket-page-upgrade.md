---
id: AV-180
title: Ticket page: agent board, gates, progress, done this week, copy buttons, auto-refresh
status: done
depends: [AV-156, AV-164, AV-173, AV-179]
---

# AV-180 — Ticket page upgrade (vault SB-22)

Owner, 13 Dec 2026: "use peep designs to design the ticket page to make it visually slick". Requirements are vault `tickets/SB-22-ticket-page-upgrade.md`. Built on `design/hub-view` (Shelf look: panels, planks, chicks) and `design/make-it-yours` tokens; no new look.

- [x] Agent board from `<home>/Runs/agents/<repo>.md` (first line `<ticket> | <status> | <time> | <last line>`) merged with `hub-run.json`: chick pose per agent, state chip, age, last line, running vs queued vs cap; "No agent running" empty state
- [x] Gates per repo: last check-fast and check-full from `<repo>/.peep/logs/check-fast.log` and `check-full.log`, open PRs with CI state, branch protection on/off, Dependabot count (`gh`, read-only; skipped for no remote, Welsh Labour and Hawk)
- [x] Progress excerpts (last 3 lines of `## Progress`) for in-progress tickets, stale flag after 3 days untouched
- [x] Done this week: tickets with a commit `<ID>:` in the last 7 days that are done or closed, with hashes
- [x] The vault's SB tickets are a project in the vault's `hub.json`
- [x] Copy buttons for owner commands (fenced blocks and inline runner commands in tickets owed to you) and a Jump per ticket
- [x] Auto-refresh from `file://`: the generator writes `<page>.stamp.js`; the page re-reads it by script tag every 15 s and reloads when it changed, keeping theme, search, chips and open projects
- [x] Filters by project and owed-to-you apply to the new panels
- [x] Welsh Labour Strategy: ids, titles, status only (no progress, commands, report last line, hashes, gates)
- [x] Polish: panels step in (4 frames over 160 ms, staggered; none on a refresh or with reduced motion), row hover, empty states, 4K zoom, light and dark
- [x] Tests: `plugin/hub/extras.test.mjs` (report line, progress, commands, check logs, gh gate, done list, board, a full render with a private repo)
- [x] Shoot check, light and dark at 1920x1080 and 3840x2160

## Progress

- 13 Dec: `plugin/hub/extras.mjs`, `hub.mjs`, `page.mjs`, `hub.css`, `client.js` edited; demo fixture rendered and shot through the Playwright MCP; vault `.peep/hub.json` got the Second Brain project (vault f29dbfc).

## Done 2026-12-13

Tests: `npx vitest run plugin/hub` passes (extras.test.mjs and hub.test.mjs). Questions and verdicts (DOM facts first):

| element | theme/width | question | verdict | reason |
|---|---|---|---|---|
| #agents rows | dark 1920 | 4 rows, each with chick, ticket, repo, chip, time, last line; nothing clipped | pass | `agentRows 4`, `chicksInRows 4`, `clipped []` |
| new panels | dark | 2px border, panel token | pass | `border 2px`, `panelBg rgb(27,25,33)` |
| Welsh Labour | dark | no progress text or commands | pass | `wlsPrivateText false`; no `.cmd` under W-12 |
| gates | dark | red full check uses the error token; protection tag visible | pass | `gateRed rgb(255,122,122)` = `--st-error #FF7A7A`; tags "protection on/off" |
| owed commands | dark | each command has a Copy button | pass | `cmdButtons 2` |
| page | 1920 and 3840, both themes | no horizontal scroll | pass | `overflowX false` at 1920 and 3840 (zoom 2 at 4K) |
| muted text | light | contrast 4.5 or more | pass | ln 6.2, red 5.48, green 5.25, stale 4.93, working 5.29 |
| empty state | dark | "No agent running" and "Nothing owed" shown | pass | `empty-1080-dark.png` |

Shots (in the vault's scratch folder, not committed): `C:\Projects\Bens Second Brain\.playwright-mcp\hub-page\` holds `1080-dark.png`, `1080-light.png`, `4k-dark.png`, `4k-light.png`, `empty-1080-dark.png` (1080 = 1920x1080 full page, 4k = 3840x2160 viewport).

## Owed before done

- None for the page. Vault side (SB-22): `_tools/tickets_html.py` is not retired and the page is written to `.peep/Tickets.html` (hub.json `out`), not the vault root `Tickets.html`; pointing `out` at `../Tickets.html` is the vault step once the owner likes the page, then keep `tickets_html.py` only for `Tickets.md`.
- Gates need the agents to write `.peep/logs/check-fast.log` and `check-full.log` (the briefs say to log full output there); a repo with none shows "no run".

## Decisions taken without a ruling

Recommended; owner may overrule.
- Check results come from `.peep/logs/check-fast.log` and `check-full.log`: red when a line starts with `ERROR`, else pass; time is the file's mtime.
- "Done this week" uses commit subjects starting with `<ID>:` over 7 days; a ticket not found in the live folder (archived) counts as done.
- `gh` runs only from the CLI (about 30 s for 9 repos, 8 s timeout per call); tests and library calls skip it.
- Branch protection is read from `main` only.
- Owner commands are fenced blocks plus inline code that starts with claude, setx, npm, npx, node, python, py, git, gh, cd, uv, cargo, schtasks, powershell, bash, wrangler or curl.
- At 2400 px and wider the page is zoomed 2x instead of widening the 1120 px column.
- The shelf's old "hub N agents running" caption was replaced by the Agents panel.
