---
id: AV-162
title: Widget hub view: chicks, owed bell, hawk mark, Jump to /peep:hub
status: todo
depends: [AV-156, AV-157, AV-161]
---

# AV-162 — Widget hub view

**What to build:** AV-160's decisions in the widget, in AV-161's picked look.

- [ ] Rust: read the hub config; watch `.peep/hub-run.json`, `owed.json` and Hawk's `site/summary.json`; no network. With no hub config, nothing in this ticket shows
- [ ] Chicks under the hub session's peep, one per running agent (repo, ticket); click shows current ticket and last commit; poses for done, red checks and needs you; the hub peep shows needs you when any chick does
- [ ] Owed bell with count; flyout list oldest first, flagged after 14 days; click opens the ticket hub row; Jump copies `/peep:hub go <id>` and focuses the hub session's terminal
- [ ] Hawk mark lit on new Highs or a failed 07:30 run; flyout line with N Highs, last run, auto pushes today, opening the Hawk page; hidden when the config has no Hawk path
- [ ] No toast or sound
- [ ] Tests for the file readers on fixtures (missing, malformed, empty); live check with peep:shoot on a fixture hub-run.json
