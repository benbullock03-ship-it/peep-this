---
id: AV-159
title: Hub agents flag clashes with peep:tweet
status: todo
depends: [AV-157]
---

# AV-159 — Tweets between hub agents

**What to build:** hub agents post to a repo's `.peep/tweets.md` when they hit a clash (a file another session is changing, an uncommitted hunk not theirs, a worktree in use) instead of waiting for the orchestrator to relay. Owner grill 4 Dec 2026 (vault SB-10).

- [ ] The `/peep:hub` agent brief tells each agent to read and post tweets per the peep:tweet skill
- [ ] Close-out lists tweets posted during the run
- [ ] Welsh Labour Strategy tweets stay in that repo and hold ids only
