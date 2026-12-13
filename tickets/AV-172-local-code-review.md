---
id: AV-172
title: Ticket and bigpeep run a local /code-review before committing
status: done
depends: [AV-158]
---

# AV-172 — Advisory local review

- [x] `plugin/references/REVIEW.md` template: "skip style; correctness and broken rules only"
- [x] `/peep:ticket` work.md finish step and `/peep:bigpeep` review step run local `/code-review`, then `/simplify`, on the ticket's own diff against that file before the commit or PR
- [x] Advisory: fix the findings or note them in the ticket under `## Review`; it never gates
- [x] Test over the skill text and template

## Progress

- 13 Dec: template written; work.md §5.4 (later steps renumbered) and bigpeep §3.6 (step 8 renumbered); test in `plugin/pack.test.mjs`.

## Done 2026-12-13

`plugin/references/REVIEW.md`, `plugin/skills/ticket/references/work.md` §5, `plugin/skills/bigpeep/SKILL.md` §3, `plugin/pack.test.mjs` "review their own diff".

## Decisions taken without a ruling

Recommended; owner may overrule.
- The repo's own `REVIEW.md` is the owner's to add; the plugin ships only the template. This repo gets none until asked.
- Little peeps do not review: Big Peep reviews each diff before its commit, as it already reads the diff.
