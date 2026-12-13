---
id: AV-176
title: Document headless permissions and CLAUDE_CODE_RETRY_WATCHDOG
status: done
depends: [AV-158]
---

# AV-176 — Headless run settings

Owner grill 13 Dec 2026.

- [x] `plugin/README.md` "Headless and unattended runs": `permissions.denyInsteadOfPrompting` (a request that would prompt is denied, so the run reports it instead of hanging), `--permission-prompts none` for `claude -p`, and `CLAUDE_CODE_RETRY_WATCHDOG`
- [x] Each entry says what it does, where to set it, and that it applies to unattended runs only
- [x] Settings are documented, not applied: `~/.claude/settings.json` stays the owner's (AV-178)
- [x] Test over the README text

## Progress

- 13 Dec: README section and test written.

## Done 2026-12-13

`plugin/README.md` "Headless and unattended runs"; `plugin/pack.test.mjs` "documents headless settings".

## Decisions taken without a ruling

Recommended; owner may overrule.
- Not verified against Claude Code docs here (offline); the README says to check the watchdog's value and defaults for the installed version, and `HARNESS-REVIEW.md` (AV-177) re-tests it each model generation.
