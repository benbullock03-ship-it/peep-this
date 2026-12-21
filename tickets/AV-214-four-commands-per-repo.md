---
id: AV-214
title: Every repo declares the same four commands in the hub's setup file
status: open
depends: []
---

# AV-214: check-fast, check-full, release, smoke in one file

**Why:** owner decision 16, 21 Dec 2026: "every repo declares the same four commands, check-fast, check-full, release and smoke, in one file the hub reads (extend the existing .peep setup config if there is one)." Today the hub reads `fastCheck` and `fullCheck` per project in the vault's `.peep/hub.json`, while `release` and `smoke` live in each repo's CLAUDE.md prose and `.peep/release-gate.json`, so briefs and guards disagree.

**What to build:** extend each `projects[]` entry in `hub.json` (and `plugin/hub/hub.config.example.json`) with `release` and `smoke`, alongside `fastCheck` and `fullCheck` (value `"none"` allowed, `"ci:<workflow>"` for AV-210). The hub brief, `check-gate` (AV-205), `release-gate` and the ticket skill read these four instead of CLAUDE.md prose. A repo missing a key shows as "undeclared" on the hub page, never guessed.

**Done when:**
- The schema, example config and hub skill name the four keys; the hub page lists each repo's four commands and flags undeclared ones.
- A test shows a missing key is reported and a declared one is used.
- `scripts/check.sh` passes.
- The agentview entry itself is filled in here (fast `npm run build`, full as today, release `none`, smoke `none`); other repos are filled by their own tickets (pollmapuk 109, S-344, W-124, HK-73).

**May touch:** `plugin/hub/` config reader and example, `plugin/skills/hub/SKILL.md`, `plugin/bin/release-gate.mjs`, hub page generator, tests, the vault's `.peep/hub.json` for the agentview entry only.

**Depends:** none. Links: AV-205, AV-210, pollmapuk 109, datamapuk S-344, datamap.cymru W-124, HK-73.
