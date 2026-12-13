---
id: AV-175
title: Hub runs at most 3 repo agents at once, the rest queued
status: done
depends: [AV-158, AV-173]
---

# AV-175 — Hub concurrency cap

Owner grill 13 Dec 2026; owner confirmed `maxConcurrent` 3 (grill 4).

- [x] `maxConcurrent` in `.peep/hub.json`, default 3, read by `loadConfig`; in `hub.config.example.json`
- [x] `/peep:hub` spawn step: no more than `maxConcurrent` repo agents running; the rest wait and start as one reports (state `queued` in `hub-run.json`)
- [x] The ticket hub model carries `maxConcurrent`; `hub-run.json` entries with `queued` count as busy repos
- [x] Test: config default and override; a queued entry keeps its repo busy

## Progress

- 13 Dec: `hub.mjs` default and model field; page maps `queued` to the idle peep pose; skill text; example config; test in `hub.test.mjs`.

## Done 2026-12-13

`plugin/hub/hub.mjs`, `page.mjs`, `hub.config.example.json`, `plugin/skills/hub/SKILL.md` (config and spawn steps), test "defaults maxConcurrent to 3 and keeps a queued repo busy".

## Decisions taken without a ruling

- Decided by the owner: 3. The vault's `.peep/hub.json` need not set it (default applies).
- The widget shows a queued chick with the working pose and "queued" in its detail line; no new art (churn rule).
