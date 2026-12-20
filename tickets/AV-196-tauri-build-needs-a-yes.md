---
id: AV-196
title: npm run tauri build asks before it runs
status: open
depends: []
---

# AV-196 — Release builds ask first

Found 20 Dec 2026 (setup cleanup): CLAUDE.md said "Never publish without an explicit yes" next to `npm run tauri build`. The global rule now covers releases, so the line went; the build itself (5+ minutes, a release artefact) should prompt rather than rely on that sentence.

**Done when:** `npm run tauri build` (and `npx tauri build`) prompts for the owner's yes in this repo, through an `ask` rule in `.claude/settings.json` or the peep push guard; `npm run tauri dev` does not prompt.
**Self-check:** a fresh session asked to run `npm run tauri build` shows a permission prompt; `npm run tauri dev` starts without one
**May touch:** `.claude/settings.json`, or `plugin/hooks/push-guard.mjs` and its test
**Stops at:** user-level settings (the owner's)
**Signs off:** the owner

- [ ] Ask rule or guard case added
- [ ] Both commands tried in a fresh session
