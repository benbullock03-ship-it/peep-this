---
id: AV-175
title: Hub runs at most 3 repo agents at once, the rest queued
status: todo
depends: [AV-158, AV-173]
---

# AV-175 — Hub concurrency cap

Owner grill 13 Dec 2026.

- [ ] `maxConcurrent` in `.peep/hub.json`, default 3, read by `loadConfig`; in `hub.config.example.json`
- [ ] `/peep:hub` spawn step: no more than `maxConcurrent` repo agents running; the rest wait and start as one reports (state `queued` in `hub-run.json`)
- [ ] The ticket hub model carries `maxConcurrent`; `hub-run.json` entries with `queued` count as busy repos
- [ ] Test: config default and override; a queued entry keeps its repo busy
