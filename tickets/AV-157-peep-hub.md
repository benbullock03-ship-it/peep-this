---
id: AV-157
title: /peep:hub with a vault config, opening the ticket hub before work
status: todo
depends: [AV-156]
---

# AV-157 — /peep:hub

**What to build:** the vault's `/hub` skill as a generic Peep skill; the vault keeps only config. Tracked from Hawk as HK-21; owner grill 4 Dec 2026 (vault SB-10).

- [ ] `plugin/skills/hub/SKILL.md`: status, run, go, triage and close-out as in `F:/Projects/Bens Second Brain/.claude/skills/hub/SKILL.md`; one Sonnet agent per repo; status from facts; the immediate rerun rule; fast check per ticket and full check at close-out (vault SB-12)
- [ ] Config file in the vault: projects and paths, priorities, budget slots, TickTick format, repo rules (Welsh Labour Strategy never leaves the machine)
- [ ] Before working: regenerate the ticket hub (AV-156), open it in the browser, then ask in chat which tickets to run with the next ready ones recommended
- [ ] Writes `.peep/hub-run.json` in the vault while agents run (per agent: repo, ticket, state working / done / red / needs you, last commit) and clears it at close-out; read by the ticket hub and the widget (AV-162)
- [ ] `/peep:hub triage apply <id>=do|park|drop ...`: writes the marks the ticket hub page copied (AV-156) into each repo's tickets, same rules as vault SB-11
- [ ] An eval case in `npm run evals` (AV-154) for its fixed output lines
- [ ] The vault's `/hub` becomes a one-line pointer to `/peep:hub`

**Done when:** a `/peep:hub go` run from the vault works one real ticket end to end and the eval passes.
