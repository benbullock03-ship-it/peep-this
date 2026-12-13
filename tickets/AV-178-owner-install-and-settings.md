---
id: AV-178
title: Owner steps: install the plugin, settings, user-level skill pointers
status: todo
owed: you
depends: [AV-158, AV-165, AV-167, AV-176, AV-177]
---

# AV-178 — Owed to you

Every command here is for the owner to run; no agent touches `~/.claude`.

Sources: AV-157, AV-158, AV-167, AV-176, AV-177.

## Progress

- 13 Dec: written; nothing run.

## Steps

Run from `C:\Projects\agentview widget` in Git Bash unless noted.

1. Install the plugin from the working tree, replacing any older copy:
   `claude plugin marketplace add "C:/Projects/agentview widget/plugin"` then `claude plugin install peep@peep-this`
2. Check hooks load with Claude Code 2.1.341 and Windows paths (AV-167): start `claude --plugin-dir "C:/Projects/agentview widget/plugin"`, run `dir C:\Windows` (must run unchanged), then ask it to run `git push` (must be refused by the push guard). If it rejects the `onFailure` key, remove it from `plugin/hooks/hooks.json`.
3. Git Bash path for hooks (AV-170), once, in PowerShell: `setx CLAUDE_CODE_GIT_BASH_PATH "C:\Program Files\Git\bin\bash.exe"`
4. Goal check-ins (AV-166): `setx CLAUDE_CODE_GOAL_CHECKIN_MINUTES 10`
5. Headless runs only (AV-176): in the unattended script's environment or the project `.claude/settings.json` (not the user-level file), set `permissions.denyInsteadOfPrompting` to `true`; add `--permission-prompts none` to `claude -p` calls; set `CLAUDE_CODE_RETRY_WATCHDOG` as `plugin/README.md` says.
6. Vault `/hub` pointer (AV-157, AV-158), after one real `/peep:hub go <id>` run from the vault: replace `C:/Projects/Bens Second Brain/.claude/skills/hub/SKILL.md` with one line saying `Use /peep:hub.` Then do the same for `~/.claude/skills/{ticket,shoot,handoff}/SKILL.md` (pointing at `/peep:ticket`, `/peep:shoot`, `/peep:packup`), and delete them after a week of runs.
7. Pin the private marketplace (AV-177) once the commit is pushed by you: `claude plugin validate .` and `claude plugin validate plugin`.
