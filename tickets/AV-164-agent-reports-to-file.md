---
id: AV-164
title: Hub and bigpeep agents write their report to a file
status: done
depends: [AV-158]
---

# AV-164 — Reports survive a dropped hand-back

**What to build:** owner grill 13 Dec 2026 (D3-D6, vault `Concepts/Working faster research 2026-12-13.md`). Each agent writes its final report to a file before handing back, so a dropped hand-back loses nothing.

- [x] `/peep:hub` brief: the agent writes its report to `Runs/agents/<repo>.md` in the hub's vault (`<home>/Runs/agents/`), the orchestrator reads it at close-out
- [x] `/peep:bigpeep` little-peep brief: the report goes to `.peep/reports/<ticket>.md` in the repo (never committed)
- [x] Close-out reads the file when the hand-back is missing
- [x] Welsh Labour Strategy reports hold ids, status and hashes only
- [x] Eval or test over the brief text
- [x] Line-oriented (owner, 13 Dec; the vault's ticket page SB-22 reads it): first line `<ticket> | <status> | <time> | <last line>`

## Progress

- 13 Dec: hub brief and close-out, bigpeep brief and review step edited; `.peep/reports/` gitignored; `plugin/pack.test.mjs` greps the text.

## Done 2026-12-13

`plugin/skills/hub/SKILL.md` (brief line and close-out line), `plugin/skills/bigpeep/references/brief.md` and `SKILL.md` step 3.1, `.gitignore`; test `plugin/pack.test.mjs` "agents write their report to a file".

## Decisions taken without a ruling

Recommended; owner may overrule.
- The file is written before the hand-back and holds the same text, so either one is enough.
- The private-project rule reuses the hub's existing wording (ids, status, hashes only), not a separate WLS clause.
- A text test, not a headless eval: the lines are prose, with no fixed output to assert.
