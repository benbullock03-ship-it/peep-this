---
id: AV-207
title: Guard asks only when absolutely necessary, never on a green push; headless ask becomes a parked owner step
status: done
depends: [AV-205]
---

# AV-207: Fewer asks, and no ask nobody can answer

**Why:** owner decision 7, 21 Dec 2026: "Only ask if absolutely necessary and never on a green push." Research P6: in `claude -p` runs an `ask` nobody can answer ends the run after repeated denials, with a silent block.

**What to build:**
- Audit every `ask` in `plugin/hooks/push-guard.mjs` and `pre-tool.mjs`; keep an ask only where the action is destructive or unrecoverable (force, delete, bulk push, non-auto `gh pr merge`, publisher revisions). A push to main with a green check-gate stamp (AV-205) never asks.
- In headless runs (detect via `CLAUDE_CODE_ENTRYPOINT` or the permission-mode field) an `ask` becomes a deny whose reason names the one exact command to run. The hub files it as a ticket with `owed: you` (see AV-212) instead of a silent block.

**Done when:**
- A green-stamped push to main never asks, interactive or headless.
- A headless ask returns a deny naming the exact command, and a test shows the hub's owed entry is written.
- The audit list (each remaining ask and why) is in Progress; tests cover each; `scripts/check.sh` passes.

**May touch:** `plugin/hooks/push-guard.mjs`, `plugin/hooks/pre-tool.mjs`, hub skill, tests.

**Depends:** AV-205. Links: AV-208, AV-212.

## Progress

- 21 Dec: `push-guard` collects findings per call (any deny wins over an ask). `pre-tool` turns an ask into a deny in headless runs (`CLAUDE_CODE_ENTRYPOINT` starting `sdk`), naming the exact command, and appends `{at, session, reason, command}` to `<repo>/.peep/asks.jsonl`; the hub skill (step 7) files each line as an `owed: you` step line and empties the file. README updated.
- Audit, every decision that was or is an ask or deny:
  - Push of HEAD to main with a green check-gate or stop-check stamp: allow, interactive and headless (tested).
  - Push to main without a green stamp, or of a non-HEAD ref: was ask, now deny naming `check-gate` (an agent can fix it, so no ask).
  - Forced, deleting and bulk pushes (`--force*`, `-f`, `--delete`, `-d`, `--mirror`, `--all`, `--prune`, `--tags`, `+ref`): was deny, now ask. Destructive, owner's call.
  - `gh pr merge` without `--auto`, merges through `gh api`: was deny, now ask. Unrecoverable, owner's call.
  - Release ref pushes and release or `push_data` scripts without a green release-gate stamp: deny naming `release-gate` (agent-fixable).
  - `gh release`, `wrangler deploy|publish`, `fly deploy`: deny (AV-208 adds the green-gate route).
  - MCP tools that push, merge or deploy: deny, unchanged; they go around the checks and the shell route exists.
  - Publisher revisions: no command to catch; they stay owner-only through the repos' own gates (AV-208).

## Decisions taken without a ruling

- Headless means `CLAUDE_CODE_ENTRYPOINT` starts with `sdk` (`claude -p` sets `sdk-cli`); the permission-mode field is not used, because interactive sessions run in auto mode too.
- The hook does not write tickets itself (it does not know the prefix or numbering); it files the ask in `.peep/asks.jsonl` and the hub turns that into the `owed: you` step, so AV-212's one owner list stays the tickets.
- The asks the ticket lists (force, delete, bulk, merge by hand) were denies; they become asks so an attended owner can say yes in place, and stay denies when headless.

## Checks

- `scripts/check.sh`: all legs passed (plugin tests 311 pass, 21 files), 21 Dec. `push-guard.test.mjs` covers each remaining ask, the denies and deny-over-ask; `pre-tool.test.mjs` covers the headless deny naming the command, the `asks.jsonl` entry, the interactive ask, and a green-stamped push passing in both modes.
