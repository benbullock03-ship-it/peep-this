---
id: AV-169
title: disable-model-invocation on hub, bigpeep and coderot
status: done
depends: [AV-158]
---

# AV-169 — Owner-only skills

- [x] `disable-model-invocation: true` in the frontmatter of `hub`, `bigpeep` and `coderot` (the latter two already had it; `hub` did not)
- [x] A test fails when any of the three loses it

## Progress

- 13 Dec: added to `plugin/skills/hub/SKILL.md`; `test.each` in `plugin/pack.test.mjs` over the three frontmatters.

## Done 2026-12-13

`plugin/skills/hub/SKILL.md` frontmatter; `plugin/pack.test.mjs` "is owner-invoked only" (3 cases).

## Decisions taken without a ruling

Recommended; owner may overrule.
- The other `disable-model-invocation` skills (ducks, goose, qt, sneak, walk) are left as they were; only the three named are guarded by the test.
