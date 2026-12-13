---
id: AV-167
title: PreToolUse push guard reading the whole command
status: in-progress
depends: [AV-158]
---

# AV-167 — Push guard

**What to build:** `plugin/hooks/push-guard.mjs`, exec form, PreToolUse on Bash and MCP tools. Owner decision D2.

- [x] Blocks `git push` in any form, including `git -C <dir> push`, `gh pr merge` (not `--auto`), `wrangler deploy`/`publish`, and MCP tools named like `*push*` or `*merge*`
- [x] Allows `gh pr create` and `gh pr merge --auto`
- [x] Always blocks any command touching `C:\Projects\Welsh Labour Strategy` (either slash style) that pushes, merges, creates a PR or deploys
- [x] Reads the whole command (chains with `&&`, `;`, `|`, subshells); `-m` message text is stripped first so "push" in a commit message is not a push
- [x] Windows paths: tested with backslashes in the command; the hook never rewrites the command (it only allows or blocks), so a 2.1.341 doubled-backslash refusal cannot come from it
- [x] Tests for each case above (`plugin/hooks/push-guard.test.mjs`, 5 pass)
- [x] `onFailure: "block"` in `plugin/hooks/hooks.json` so it fails closed

## Progress

- 13 Dec: guard and tests existed from the stopped run (5 pass); hooks.json entry is `onFailure: "block"`; registration test added to `plugin/pack.test.mjs`. Left: the live 2.1.341 check, owed to the owner as AV-178 step 2.

## Owed before done

- Run against Claude Code 2.1.341 on the owner's machine (not installed here): with the plugin loaded (`claude --plugin-dir "C:/Projects/agentview widget/plugin"`), a harmless Bash command containing a Windows path (`dir C:\Windows`) must run unchanged, and `git push` must be refused. Exact commands: AV-178 step 2. The ticket stays `in-progress` until then.

## Decisions taken without a ruling

- Welsh Labour Strategy also blocks `gh pr create` (anything that sends the repo out), though `gh pr create` is allowed elsewhere.
- The `onFailure` key is as the owner's brief names it; if 2.1.341 rejects the key, drop it from `hooks.json`.
