---
id: AV-192
title: Ticket page: long agent status overflowed its pill
status: done
depends: []
---

# AV-192 — Agents panel status pill

Bug from an owner screenshot, 14 Dec: statuses such as "in-progress (no site contract on origin/main; owner pushes owed)" ran over the time and last-line columns of the AGENTS panel.

- [x] Pill shows the status up to the first "(", ";" or ":" and at most one word ("needs you" and "in progress" keep two); the full status is the `title` tooltip
- [x] `.stt` capped with `max-width:100%`, overflow hidden, ellipsis
- [x] Test in `plugin/hub/hub.test.mjs`

## Done 2026-12-14

- `pill()` in `plugin/hub/page.mjs`, `.stt` in `plugin/hub/hub.css`; test "shows the first word of a long agent status as the pill and the rest in a tooltip" passes (`npx vitest run plugin/hub`).
- Page regenerated; shot at 1440 wide with Playwright over http: `C:\Projects\Bens Second Brain\.playwright-mcp\av-ticket-agents-pill-1440.png`. DOM check: every `#agents .stt` right edge is left of the time column; "dropped (superseded by AV-157/185)" shows as DROPPED with the full text on hover.
- Seen, not fixed: some agent status files carry a free-text first field (row "1 pollmapuk 47" over "Owed sweep"); that is the agent writing a non-ticket in the ticket column, not the pill.
