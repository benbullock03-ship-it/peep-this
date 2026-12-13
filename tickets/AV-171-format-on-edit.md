---
id: AV-171
title: PostToolUse format-on-edit hook
status: todo
depends: [AV-158]
---

# AV-171 — Format on edit

Owner grill round 3, 13 Dec 2026.

- [ ] `plugin/hooks/format-edit.mjs`, exec form, PostToolUse on Edit|Write|MultiEdit: `ruff format <file>` for `.py`, `prettier --write <file>` for `.js .ts .svelte` (and `.mjs .jsx .tsx`), edited file only
- [ ] Only when the repo configures the formatter (`ruff.toml`, `.ruff.toml` or `[tool.ruff]` in `pyproject.toml`; a prettier config file or `prettier` key in `package.json`)
- [ ] Fast (2s timeout) and never blocks: always exit 0
- [ ] Tests: detection of config, command chosen per extension (command runner injected)
