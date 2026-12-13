---
id: AV-190
title: Owner steps as parsed ticket lines, Owed to you on the page, and /peep:hub owed
status: done
depends: [AV-189]
---

# AV-190 — Owed steps

Owner goal, 13 Dec 2026: every owner step visible under Owed to you, and one prompt that opens every page they need.

**Done when:** `- [ ] <what> | open: <url> | run: \`<cmd>\` | as: owner|claude | check: \`<cmd>\`` lines are parsed, shown with Open and Copy buttons, and `/peep:hub owed` walks them.
**Self-check:** `npx vitest run plugin`
**May touch:** `plugin/hub/hub.mjs`, `plugin/hub/extras.mjs`, `plugin/hub/page.mjs`, their tests, hub `SKILL.md`, `plugin/pack.test.mjs`
**Stops at:** the walk-through itself is run by the owner (`/peep:hub owed`); existing tickets' owner steps are converted to the line format by their repos' agents as they touch them
**Signs off:** the owner

- [x] `parseOwnerSteps`, `groupSteps` (GitHub, Cloudflare, Obsidian, Windows, Accounts)
- [x] Any ticket with an unchecked step line is owed; the page shows its steps with Open links (http only) and Copy buttons (`! <cmd>` for `as: owner`)
- [x] Partial tickets: Claude work left (unchecked boxes that are not step lines) keeps the ticket resumable; only a ticket with nothing but owner steps is skipped as owed by the plan
- [x] `hub.mjs owed [--json]` lists steps numbered by place; hub skill section 8 is the walk-through (open all URLs, one AskUserQuestion for the `as: claude` batch, numbered `! <cmd>` list, run checks, tick, close; no secrets; Welsh Labour titles only)
- [x] Tests

## Progress

- 13 Dec: parser, page, partial rule, CLI, skill section 8, tests.

## Done 2026-12-13

`plugin/hub/extras.mjs` (`parseOwnerSteps`, `groupSteps`), `plugin/hub/hub.mjs` (`partial`, `owedSteps`, `formatOwed`, `owed` CLI), `plugin/hub/page.mjs` (`stepRow`), `plugin/skills/hub/SKILL.md` section 8, tests in `extras.test.mjs` and `pack.test.mjs`.

## Decisions taken without a ruling

- Places are guessed from the url and command text; an unmatched step falls under Accounts.
- A private repo's steps show as bare numbered "(private)" lines with no url, command or check.
