---
id: AV-157
title: /peep:hub with a vault config, opening the ticket hub before work
status: in-progress
depends: [AV-156]
---

# AV-157 — /peep:hub

**What to build:** the vault's `/hub` skill as a generic Peep skill; the vault keeps only config. Tracked from Hawk as HK-21; owner grill 4 Dec 2026 (vault SB-10).

- [x] `plugin/skills/hub/SKILL.md`: status, run, go, triage and close-out as in `F:/Projects/Bens Second Brain/.claude/skills/hub/SKILL.md`; one Sonnet agent per repo; status from facts; the immediate rerun rule; fast check per ticket and full check at close-out (vault SB-12)
- [x] Config file in the vault: projects and paths, priorities, budget slots, TickTick format, repo rules (Welsh Labour Strategy never leaves the machine)
- [x] Before working: regenerate the ticket hub (AV-156), open it in the browser, then ask in chat which tickets to run with the next ready ones recommended
- [x] Writes `.peep/hub-run.json` in the vault while agents run (per agent: repo, ticket, state working / done / red / needs you, last commit) and clears it at close-out; read by the ticket hub and the widget (AV-162)
- [x] `/peep:hub triage apply <id>=do|park|drop ...`: writes the marks the ticket hub page copied (AV-156) into each repo's tickets, same rules as vault SB-11
- [x] An eval case in `npm run evals` (AV-154) for its fixed output lines
- [x] The vault's `/hub` becomes a one-line pointer to `/peep:hub` (vault commit 792961a, 13 Dec, owner's go to run it ASAP)

**Done when:** a `/peep:hub go` run from the vault works one real ticket end to end and the eval passes.

## Owed before done

- (Done later 13 Dec: the vault's `/hub` is now a pointer, vault 792961a. It needs the plugin installed: AV-178 step 1.)
- A real `/peep:hub go <id>` run from the vault on one ticket, once the plugin with `hub` is installed there.

## Done 2026-12-04 (the plugin side)

- `plugin/skills/hub/SKILL.md`; `plugin/hub/triage.mjs` (+ `triage.test.mjs`) does the deterministic part of `triage apply`; eval case `hub-triage` in `scripts/evals.mjs` passes (`npm run evals -- --case hub-triage`); fixture config `plugin/evals/fixtures/repo/.peep/hub.json`.
- `src/bubble.test.ts` and `src/tray.test.ts` now exempt `hub` from the one-floppy-per-skill-folder tests (no art yet, churn rule).
- 13 Dec: the `PEEP_SKILLS` floppy test in `src/tray.test.ts` exempts `hub` too; it had been red since 4b081ae added `hub` to the list.

## Vault config 13 Dec

- `C:/Projects/Bens Second Brain/.peep/hub.json` committed in the vault as 910b00f. Loads with the plugin's `loadConfig` and `buildModel` (8 projects with open tickets; picks come out TIM first). Filled from the distilled notes' frontmatter (repo, tickets, index_cmd, priority, status), the 1 repo / 2 tickets weekday and 3 repo Saturday slots, the TickTick format, and Welsh Labour Strategy as `private` plus a rule line.
- `out` is `.peep/Tickets.html`, not `Tickets.html`, so it does not overwrite the vault's own generated `Tickets.html` until the pointer swap.
- `fastCheck`/`fullCheck` are `none` for repos whose CLAUDE.md names no command (Hawk, pollmapuk, lift this, WL, TIM fast); owner to correct.

## Decisions taken without a ruling

- Config lives at `.peep/hub.json` in the folder the skill runs from; `hub-run.json` goes under its `home`.
- `triage apply`: park sets `status: deferred` plus a reason; drop sets `withdrawn` and moves the file into the repo's `archive/` when present (the repo's equivalent of "dropped"); do only sets `triage: do`. All three write the `triage:` field the page reads.
- No floppy or widget art for `hub`.
