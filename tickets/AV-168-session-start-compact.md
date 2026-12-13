---
id: AV-168
title: SessionStart (compact) re-injects the current ticket
status: done
depends: [AV-158]
---

# AV-168 — Re-inject the ticket after compaction

- [x] `plugin/hooks/session-start.mjs`, exec form, matcher `compact`: prints the path of the ticket with `status: doing` and its INDEX line as additional context
- [x] Nothing printed when no ticket is doing or no tickets folder
- [x] Test over a fixture repo

## Progress

- 13 Dec: hook and test existed from the stopped run; registered under `SessionStart` with matcher `compact`; registration test added.

## Done 2026-12-13

`plugin/hooks/session-start.mjs` and `session-start.test.mjs` (2 tests), hooks.json `SessionStart` entry, `plugin/pack.test.mjs`.

## Decisions taken without a ruling

Recommended; owner may overrule.
- The tickets folder comes from `tickets:` in `.peep/setup.md`, default `tickets`; every `doing` ticket is listed, not just the first.
- stdout is the injected context (SessionStart stdout is added as context); the hook always exits 0.
