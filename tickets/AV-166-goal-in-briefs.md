---
id: AV-166
title: Ticket and bigpeep briefs use /goal with the done condition
status: done
depends: [AV-158]
---

# AV-166 — /goal in briefs

- [x] `/peep:ticket` work.md and `/peep:bigpeep` little-peep briefs open with `/goal <the ticket's Done when>`
- [x] `plugin/README.md` documents `CLAUDE_CODE_GOAL_CHECKIN_MINUTES=10`
- [x] Test over the skill text

## Progress

- 13 Dec: work.md §2 sets the goal after the `Checks:` line; brief.md's first line is the goal; README "Goals" section; test in `plugin/pack.test.mjs`.

## Done 2026-12-13

`plugin/skills/ticket/references/work.md` §2, `plugin/skills/bigpeep/references/brief.md`, `plugin/README.md` "Goals", test "briefs open with /goal". Setting the variable is the owner's step (AV-178).

## Decisions taken without a ruling

Recommended; owner may overrule.
- In `/peep:ticket` the goal is set after `status: doing` and the `## Checks` list (not as the very first line), because the skill is the session's prompt, not a brief.
