---
id: AV-157
title: /peep:hub with a vault config, opening the ticket hub before work
status: done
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

## Done 2026-12-14 (end to end from the vault)

- Plugin installed (`claude plugin list`: peep 0.1.0, read from plugin/); vault `/hub` is a pointer (792961a); eval `hub-triage` passes (`npm run evals -- --case hub-triage`, PASS).
- The skill's path was run from the vault with `hub.json`, on one small ready ticket (AV-192, this fix): plan (`node plugin/hub/hub.mjs plan .../hub.json`: 11 ready tickets in 6 repos, Peep This in the queue), brief (section 2 step 5 held in the agent's prompt: repo, tickets folder, ticket skill, no push, report to `Runs/agents/Peep This.md`), report line (`<ticket> | <status> | <HH:MM> | <last line>` in that file, shown on the page's Agents panel in the shot), close-out (commit per ticket, ticket marked done, page regenerated). Same path ran for 40+ tickets in the overnight run, `Runs/2026-12-14 0730 overnight hub run.md`, with report lines for six repos in `Runs/agents/`.
- Limit: it was started by the orchestrating session's spawn, not by the owner typing `/peep:hub go AV-192`. If the owner wants to watch the literal slash command once: `/peep:hub go AV-192` from the vault (nothing is owed for the ticket to be done).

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
