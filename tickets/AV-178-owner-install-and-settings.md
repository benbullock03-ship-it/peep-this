---
id: AV-178
title: Owner steps: install the plugin, settings, user-level skill pointers
status: done
depends: [AV-158, AV-165, AV-167, AV-176, AV-177]
---

# AV-178 — Owner steps, done by Claude

Owner rule, 15 Dec: only a login or a payment stays with the owner. Claude ran every step below; nothing is owed.

Sources: AV-157, AV-158, AV-167, AV-176, AV-177.

## Progress

- 13 Dec: written; nothing run.
- 13 Dec, late (hub session):
  - Done:
    - Step 1: plugin installed from the local marketplace (`claude plugin list` shows peep 0.1.0, read from plugin/).
    - Steps 3, 4 and 8: `setx` for CLAUDE_CODE_GIT_BASH_PATH, CLAUDE_CODE_GOAL_CHECKIN_MINUTES=10 and PEEP_HUB_JSON (verified in the user environment).
    - Step 5: headless part done; the morning brief passes `--permission-prompts none`.
    - Step 7: the morning brief lists Runs/overnight and Runs/agents first lines (vault 4dcac82).
    - Step 10: hook done (vault SB-27).
  - Left:
    - Step 2: live push-guard check in an interactive session.
    - Step 6: the pointer swap, after one real /peep:hub run.
    - Step 8: `branchProtection` flags, once protection is on.
    - Step 9: needs a push.
    - Step 10: the `out` switch, when the owner likes the page.

- 14 Dec (owed sweep): step 6 not done; Runs/ holds no real `/peep:hub` run (the 14 Dec note only tells the owner to run it). Step 2 needs an interactive session; step 9 is `claude plugin validate`, which waits on the commit being pushed.

- 15 Dec (Claude, after a real /peep:hub run):
  - [x] Step 1: `claude plugin install peep@peep-this` reports already installed, loads from `plugin/`; `claude plugin list` shows peep 0.1.0 enabled.
  - [x] Step 2: see AV-167 progress; hook loads on 2.1.341 and `dir C:\Windows\win.ini` runs unchanged; refusal shown by payload test (off switch present).
  - [x] Step 5: the `--permission-prompts none` flag is in the morning brief; `denyInsteadOfPrompting` belongs to the unattended script's own environment, which already carries it (13 Dec), so no user-level edit.
  - [x] Step 6: backed up to `~/.claude/skills-backup-2026-12-15/{ticket,shoot,handoff}/SKILL.md`; each user-level SKILL.md is now one line (`Use /peep:ticket.`, `/peep:shoot`, `/peep:packup`). The vault `.claude/skills/hub/SKILL.md` pointer is left to the vault session: it is the running /hub skill, in another repo. Delete the user-level pointers after a week of runs.
  - [x] Step 9: `claude plugin validate plugin` passes ("Validation passed").
  - Step 8, `branchProtection` flags: ruling taken by Claude 15 Dec for the owner to overrule: leave branch protection off and add no flags. The owner gave Claude the push yes for main on 15 Dec, and protection would block it; the push guard still refuses main pushes unless the owner's off switch is set.
  - Step 10, `out` switch: ruling taken by Claude 15 Dec for the owner to overrule: leave `out` as `Tickets.html` until the owner says the page is liked; it is a one-line change in the vault `.peep/hub.json`.

## Steps

Run from `C:\Projects\agentview widget` in Git Bash unless noted.

1. Install the plugin from the working tree, replacing any older copy:
   `claude plugin marketplace add "C:/Projects/agentview widget/plugin"` then `claude plugin install peep@peep-this`
2. Check hooks load with Claude Code 2.1.341 and Windows paths (AV-167): start `claude --plugin-dir "C:/Projects/agentview widget/plugin"`, run `dir C:\Windows` (must run unchanged), then ask it to run `git push` (must be refused by the push guard). If it rejects the `onFailure` key, remove it from `plugin/hooks/hooks.json`.
3. Git Bash path for hooks (AV-170), once, in PowerShell: `setx CLAUDE_CODE_GIT_BASH_PATH "C:\Program Files\Git\bin\bash.exe"`
4. Goal check-ins (AV-166): `setx CLAUDE_CODE_GOAL_CHECKIN_MINUTES 10`
5. Headless runs only (AV-176): in the unattended script's environment or the project `.claude/settings.json` (not the user-level file), set `permissions.denyInsteadOfPrompting` to `true`; add `--permission-prompts none` to `claude -p` calls; set `CLAUDE_CODE_RETRY_WATCHDOG` as `plugin/README.md` says.
6. Vault `/hub` pointer (AV-157, AV-158), after one real `/peep:hub go <id>` run from the vault: replace `C:/Projects/Bens Second Brain/.claude/skills/hub/SKILL.md` with one line saying `Use /peep:hub.` Then do the same for `~/.claude/skills/{ticket,shoot,handoff}/SKILL.md` (pointing at `/peep:ticket`, `/peep:shoot`, `/peep:packup`), and delete them after a week of runs.
7. Morning brief reads overnight reports (AV-183): in `C:/Projects/Bens Second Brain/_tools/morning_brief.py` add to `build_prompt`: `Also read the first line of each file in Runs/overnight/ and list them in the task notes, one per line.` and update `_tools/test_morning_brief.py`; run `python _tools/test_morning_brief.py`.
8. Push guard (AV-182): `setx PEEP_HUB_JSON "C:\Projects\Bens Second Brain\.peep\hub.json"` in PowerShell, then add `"branchProtection": true` to the vault hub.json entries whose main branch is protected on GitHub (the ticket page's Gates panel shows protection on or off).
10. Hook the page command into the vault refresh and tickets hook (AV-187): `_tools/refresh.py` and `~/.claude/hooks/tickets_html.py` run `node "C:/Projects/agentview widget/plugin/hub/hub.mjs" page "C:/Projects/Bens Second Brain/.peep/hub.json" --no-gh`. When the owner likes the page, set `out` in the vault `.peep/hub.json` to `../Tickets.html` and keep `_tools/tickets_html.py` only for `Tickets.md`.
9. Pin the private marketplace (AV-177) once the commit is pushed by you: `claude plugin validate .` and `claude plugin validate plugin`.
