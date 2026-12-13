---
id: AV-172
title: Ticket and bigpeep run a local /code-review before committing
status: todo
depends: [AV-158]
---

# AV-172 — Advisory local review

- [ ] `plugin/references/REVIEW.md` template: "skip style; correctness and broken rules only"
- [ ] `/peep:ticket` work.md finish step and `/peep:bigpeep` review step run local `/code-review` on the ticket's own diff against that file before the commit or PR
- [ ] Advisory: fix the findings or note them in the ticket under `## Review`; it never gates
- [ ] Test over the skill text and template
