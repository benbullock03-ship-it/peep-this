---
id: AV-176
title: Document headless permissions and CLAUDE_CODE_RETRY_WATCHDOG
status: todo
depends: [AV-158]
---

# AV-176 — Headless run settings

Owner grill 13 Dec 2026.

- [ ] `plugin/README.md` "Headless and unattended runs": `permissions.denyInsteadOfPrompting` (a request that would prompt is denied, so the run reports it instead of hanging), `--permission-prompts none` for `claude -p`, and `CLAUDE_CODE_RETRY_WATCHDOG`
- [ ] Each entry says what it does, where to set it, and that it applies to unattended runs only
- [ ] Settings are documented, not applied: `~/.claude/settings.json` stays the owner's (AV-178)
- [ ] Test over the README text
