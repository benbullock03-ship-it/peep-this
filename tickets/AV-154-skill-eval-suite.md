---
id: AV-154
title: Eval suite for the pack's skills (claude plugin eval)
status: todo
depends: []
---

# AV-154 — Skill evals

**What to build:** a repeatable check that the skills still do what they say, so a skill edit can't silently drop a step line or an output line (Ducks missing step lines, AV-138's first-run line outside the fixed output, AV-123's two failed live checks).

- [ ] Read Claude Code's `claude plugin eval` docs first and use it if it fits; otherwise a headless `claude -p` runner (`--output-format stream-json`) in `scripts/`
- [ ] Fixture repos under `plugin/evals/fixtures/` (a small git repo with a tickets folder, a handoff, a dirty tree)
- [ ] One eval per skill that has a fixed output: ducks, walk, ticket (close and park), packup, tweet. Each asserts the fixed lines and the files written, not free prose
- [ ] An npm script (`npm run evals`) and a line in `CLAUDE.md` saying when to run it (any edit under `plugin/skills/`)
- [ ] Cost note in the ticket: tokens per full run

**Done when:** `npm run evals` passes on main, and breaking one fixed line in `ducks` makes it fail with the skill and line named.

## Notes
- Insights report 4 Dec 2026: skill bugs mostly surfaced only on live runs; headless runs already sidestepped trust prompts in earlier sessions.
