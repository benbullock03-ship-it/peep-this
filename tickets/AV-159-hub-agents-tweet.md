---
id: AV-159
title: Hub agents flag clashes with peep:tweet
status: done
depends: [AV-157]
---

# AV-159 — Tweets between hub agents

**What to build:** hub agents post to a repo's `.peep/tweets.md` when they hit a clash (a file another session is changing, an uncommitted hunk not theirs, a worktree in use) instead of waiting for the orchestrator to relay. Owner grill 4 Dec 2026 (vault SB-10).

- [x] The `/peep:hub` agent brief tells each agent to read and post tweets per the peep:tweet skill
- [x] Close-out lists tweets posted during the run
- [x] Welsh Labour Strategy tweets stay in that repo and hold ids only

## Done 13 Dec

- `plugin/skills/hub/SKILL.md`: the agent brief tells each agent to read `.peep/tweets.md` and post per `peep:tweet` on a clash; close-out step 2 prints `Tweets this run:` (repo, n, kind, ticket, status; `none` when empty); the private-project brief line keeps tweets in that repo with ids and paths only, and the close-out shows count and ids only for private projects.
- Check: `npm run evals -- --case hub-triage` passes.
- Not exercised live: a real clash between two hub agents (needs a `/peep:hub go` run, owed under AV-157).

## Decisions taken without a ruling

- Tweets in a run are matched to it by ticket id, since the board carries no run id.
- Built against the skill text and config; the dependency on AV-157 is only its remaining live run.
