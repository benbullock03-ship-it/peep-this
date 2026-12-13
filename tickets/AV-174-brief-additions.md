---
id: AV-174
title: Brief additions: red/green, Progress, evidence, caps for unattended runs
status: done
depends: [AV-158, AV-166]
---

# AV-174 — Briefs: red/green, Progress, evidence, caps

Owner grill 13 Dec 2026.

- [x] `/peep:ticket` work.md: a bug fix starts with a failing test (red), then the fix (green); the ticket records both runs
- [x] work.md: the agent keeps a `## Progress` section in the ticket, updated at each step, so a restart picks up where it stopped
- [x] Reports carry evidence: the command, its decisive line, and screenshot paths; "it works" with nothing named is not a report
- [x] The hub brief and the little-peep brief ask for the same three things
- [x] Caps (`--max-turns`, a goal timeout) are documented for unattended or headless runs only (`plugin/README.md`); attended sessions get none
- [x] Quiet check output (owner, 13 Dec): checks print a few lines and one `ERROR` line, full output in a log file under `.peep/logs/`, read only on a failure; in work.md and both briefs
- [x] Test over the skill text and README

## Progress

- 13 Dec: work.md §2, §3 and §5.2; `brief.md`; hub brief; README "Caps for unattended runs"; test in `plugin/pack.test.mjs`.

## Done 2026-12-13

Files above; `plugin/pack.test.mjs` "briefs ask for red/green, Progress and evidence" also fails if `--max-turns` appears in a brief or work.md.

## Decisions taken without a ruling

Recommended; owner may overrule.
- Decided by the owner (grill 4): caps on unattended runs only.
- Caps live in the launching script and the README, never in a skill or brief, so an attended run cannot inherit one.
- The `## Progress` section is created empty at Start, next to `## Checks`.
