---
id: AV-158
title: One skill set: peep:ticket, peep:shoot and peep:packup replace the user-level copies
status: done
depends: [AV-157]
---

# AV-158 — One skill set

**What to build:** the user-level `ticket`, `shoot` and `handoff` skills (`~/.claude/skills/`) retire in favour of the Peep ones, so the two never drift. Owner grill 4 Dec 2026 (vault SB-10).

- [x] Diff each pair; carry into the Peep skill anything the user-level one has that it lacks (datamap repo checks, the handoff's under-25-lines rule)
- [x] Hub briefs name the Peep skills
- [ ] The user-level skills become one-line pointers, then are removed after a week of runs
- [x] Evals cover any line carried over (decided 13 Dec: no new case, the lines are prose rules; `packup` and `ticket-close` still pass)

## Progress

- 15 Dec: all agent work is done. Left is owner-only: the pointer swap and removal under `~/.claude/skills/`, exact commands in AV-178 step 6 (`owed: you`). `npm run build && npm test` green (54 files, 475 tests).

## Owed before done

- Done 13 Dec: the vault's `/hub` is a pointer to `/peep:hub` reading `C:/Projects/Bens Second Brain/.peep/hub.json` (vault commit 792961a); Peep is the canonical hub.
- Still owed to the owner (AV-178 step 6, `~/.claude` is not touched by agents): turn `~/.claude/skills/{ticket,shoot,handoff}/SKILL.md` into one-line pointers, and remove them after a week of runs.
- Evals: `packup` and `ticket-close` still pass with the carried lines. No new case: the carried lines are prose rules (fixture-first readers, index drift, background test run), with no fixed output line to assert. Add one if the owner wants them guarded.

## Done 13 Dec (diff and carry-over)

- Diffed each pair. `peep:shoot` already covers everything in the user-level `shoot` (DOM facts, contrast, matrix, review, housekeeping) and adds the no-url, webview and `--scrub` paths: nothing carried.
- Carried into `plugin/skills/ticket/references/work.md`: fixture-first readers, timeout and fixed seed on looping tests, touched-module tests before the build, full test in the background, try live checks without the owner before listing them as owed, index-drift rule when another session's index changes are uncommitted.
- Carried into `plugin/skills/packup/references/note.md`: the `Load:` line from the user-level `handoff` (the under-25-lines rule and the none-not-dropped rule were already there).
- Repo-specific commands (datamap `run_checks` and similar) stay in each repo's setup, not in the pack.
- `plugin/skills/hub/SKILL.md` brief now says to follow `/peep:ticket <id>`, `/peep:shoot` and `/peep:packup`.

## Decisions taken without a ruling

- Did not touch `~/.claude/skills/` (user config, in live use tonight); the pointer swap is owed above.
- No new eval case for the carried prose lines.
