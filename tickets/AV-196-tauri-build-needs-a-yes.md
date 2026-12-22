---
id: AV-196
title: npm run tauri build asks before it runs
status: done
depends: []
---

# AV-196 — Release builds ask first

Found 20 Dec 2026 (setup cleanup): CLAUDE.md said "Never publish without an explicit yes" next to `npm run tauri build`. The global rule now covers releases, so the line went; the build itself (5+ minutes, a release artefact) should prompt rather than rely on that sentence.

**Done when:** `npm run tauri build` (and `npx tauri build`) prompts for the owner's yes in this repo, through an `ask` rule in `.claude/settings.json` or the peep push guard; `npm run tauri dev` does not prompt.
**Self-check:** a fresh session asked to run `npm run tauri build` shows a permission prompt; `npm run tauri dev` starts without one
**May touch:** `.claude/settings.json`, or `plugin/hooks/push-guard.mjs` and its test
**Stops at:** user-level settings (the owner's)
**Signs off:** the owner

- [x] Ask rule or guard case added
- [x] Both commands tried in a fresh session (in a scratch folder, see Checks)

## Progress

- 22 Dec: `.claude/settings.json` gains `permissions.ask` for `npm run tauri build*`, `npm run tauri -- build*` and `npx tauri build*`, for Bash and PowerShell.

## Decisions taken without a ruling

- Tried in a scratch folder holding this same settings file and a dummy `tauri` script, so a rule that failed to match could not start a real release build. Headless, a prompt shows as a permission request that is refused, so an unattended session cannot build either.

## Checks

1. pass: `npm run tauri build` and `npx tauri build` ask; evidence: fresh `claude -p --allowedTools Bash` session, both in `permission_denials` ("Claude requested permissions to use Bash"), neither in the dummy's `ran.log`
2. pass: `npm run tauri dev` does not ask; evidence: same session, it ran and `ran.log` holds `dev`
3. not tried live: the PowerShell rules (same patterns, other tool name)

## Done 2026-12-22

`permissions.ask` in `.claude/settings.json`. Revert: `git revert` the commit titled "AV-196: ...".
