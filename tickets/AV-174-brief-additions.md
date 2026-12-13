---
id: AV-174
title: Brief additions: red/green, Progress, evidence, caps for unattended runs
status: todo
depends: [AV-158, AV-166]
---

# AV-174 — Briefs: red/green, Progress, evidence, caps

Owner grill 13 Dec 2026.

- [ ] `/peep:ticket` work.md: a bug fix starts with a failing test (red), then the fix (green); the ticket records both runs
- [ ] work.md: the agent keeps a `## Progress` section in the ticket, updated at each step, so a restart picks up where it stopped
- [ ] Reports carry evidence: the command, its decisive line, and screenshot paths; "it works" with nothing named is not a report
- [ ] The hub brief and the little-peep brief ask for the same three things
- [ ] Caps (`--max-turns`, a goal timeout) are documented for unattended or headless runs only (`plugin/README.md`); attended sessions get none
- [ ] Test over the skill text and README
