---
id: AV-170
title: Document CLAUDE_CODE_GIT_BASH_PATH for Windows hooks
status: done
depends: [AV-158]
---

# AV-170 — CLAUDE_CODE_GIT_BASH_PATH

- [x] `plugin/README.md`: a Windows hooks section naming `CLAUDE_CODE_GIT_BASH_PATH` (path to `bash.exe`), why (hooks and Bash tool need Git Bash), and why the plugin's hooks use the exec form

## Progress

- 13 Dec: "Hooks on Windows" section added with a one-line list of the five hooks; text test added.

## Done 2026-12-13

`plugin/README.md` "Hooks on Windows"; `plugin/pack.test.mjs` "the README documents Windows hooks". Setting the variable is the owner's step (AV-178 step 3).

## Decisions taken without a ruling

Recommended; owner may overrule.
- The section lists all five hooks, including `format-edit`, which AV-171 registers next.
