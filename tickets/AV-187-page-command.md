---
id: AV-187
title: A page regeneration command: hub.mjs page
status: done
depends: [AV-180, AV-179]
---

# AV-187 — `hub.mjs page`

Owner goal, 13 Dec 2026: go-all, the vault refresh and the tickets hook all call one command.

**Done when:** `node "<plugin>/hub/hub.mjs" page` regenerates the page without arguments from the vault, and go-all calls it at the start, after each agent and at close-out.
**Self-check:** `npx vitest run plugin/hub plugin/pack.test.mjs`
**May touch:** `plugin/hub/hub.mjs`, `plugin/hub/hub.test.mjs`, hub `SKILL.md`, `plugin/pack.test.mjs`
**Stops at:** hooking it into the vault's refresh and tickets hook is the vault's (owner, below)
**Signs off:** the owner

- [x] `page [config]`: config from the argument, else `PEEP_HUB_JSON`, else `.peep/hub.json`; the older bare `hub.mjs <config.json>` still works
- [x] `--no-gh` skips PR and branch-protection lookups (the fast form for hooks)
- [x] go-all: full form at the start and at close-out, `--no-gh` after each agent
- [x] Tests: argument parsing and fallbacks

## Progress

- 13 Dec: `parseArgs` in `hub.mjs`, section 7 in the skill, tests.

## Done 2026-12-13

`plugin/hub/hub.mjs` (`parseArgs`, CLI), `plugin/hub/hub.test.mjs` "parses the page command", `plugin/skills/hub/SKILL.md` section 7, `plugin/pack.test.mjs`.

## Owed before done

Vault step for the owner (listed in AV-178 step 10): the exact command is
`node "C:/Projects/agentview widget/plugin/hub/hub.mjs" page "C:/Projects/Bens Second Brain/.peep/hub.json" --no-gh`
for `_tools/refresh.py` and `~/.claude/hooks/tickets_html.py` to run (after the plugin install, the path is the plugin's `hub/hub.mjs` in the Claude plugin cache; the repo path works meanwhile).

## Decisions taken without a ruling

- The page is written to the config's `out` (`.peep/Tickets.html` in the vault today).
