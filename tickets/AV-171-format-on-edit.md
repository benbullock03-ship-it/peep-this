---
id: AV-171
title: PostToolUse format-on-edit hook
status: done
depends: [AV-158]
---

# AV-171 — Format on edit

Owner grill round 3, 13 Dec 2026.

- [x] `plugin/hooks/format-edit.mjs`, exec form, PostToolUse on Edit|Write|MultiEdit: `ruff format <file>` for `.py`, `prettier --write <file>` for `.js .ts .svelte` (and `.mjs .jsx .tsx`), edited file only
- [x] Only when the repo configures the formatter (`ruff.toml`, `.ruff.toml` or `[tool.ruff]` in `pyproject.toml`; a prettier config file or `prettier` key in `package.json`)
- [x] Fast (2s timeout) and never blocks: always exit 0
- [x] Tests: detection of config, command chosen per extension (command runner injected)

## Progress

- 13 Dec: hook and tests existed from the stopped run; registered under `PostToolUse`; registration test added.

## Done 2026-12-13

`plugin/hooks/format-edit.mjs`, `format-edit.test.mjs` (3 tests), hooks.json `PostToolUse` entry, `plugin/pack.test.mjs`.

## Decisions taken without a ruling

Recommended; owner may overrule.
- Prettier runs only from the repo's own `node_modules/.bin`; no global or `npx` fallback (npx is slow and could download).
- Ruff runs from PATH; a missing `ruff` is swallowed, never an error.
