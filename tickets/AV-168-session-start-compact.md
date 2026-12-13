---
id: AV-168
title: SessionStart (compact) re-injects the current ticket
status: todo
depends: [AV-158]
---

# AV-168 — Re-inject the ticket after compaction

- [ ] `plugin/hooks/session-start.mjs`, exec form, matcher `compact`: prints the path of the ticket with `status: doing` and its INDEX line as additional context
- [ ] Nothing printed when no ticket is doing or no tickets folder
- [ ] Test over a fixture repo
