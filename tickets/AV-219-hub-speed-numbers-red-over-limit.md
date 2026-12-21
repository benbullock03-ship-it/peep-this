---
id: AV-219
title: Hub shows per-repo speed numbers, red when over their limit
status: done
depends: [AV-220]
---

# AV-219: Per-repo speed numbers on the hub

**Why:** owner decision 11, 21 Dec 2026: "The hub shows per-repo speed numbers that turn red over their limit." Checks grow with the corpus and nothing pushes back; budgets were raised instead of enforced (pollmap's 3,600 s to 14,400 s).

**What to build:** each check run appends `{tier, tests, seconds}` to the repo's `.peep/check-times.jsonl` (AV-220 does the writing); each release prints commit, gate and live timestamps on its `live:` line. The hub reads both per repo and shows: median edit-to-live time, fast-check seconds, and for pollmap seconds per new poll and warm record-build seconds. The limits (stop check 60 s, fast check 5 min, CI job 10 min, commit to live 15 min, poll to live 60 min) come from one config; a number over its limit, or a fast check that grew 20 % in a week, shows red, with a weekly trend. A repo with no data shows "no data", never a guess.

**Done when:**
- The hub page lists the numbers per repo and a test shows over-limit goes red, within-limit does not, and missing data is flagged.
- Limits are read from one config; `CLAUDE.md`/the hub skill says only the owner raises them.
- `bash scripts/check.sh` passes.

**Accuracy kept:** display only; it changes no gate. A red number never skips or quarantines a check (accuracy checks always block, decision 5).

**May touch:** `plugin/hub/` model and page, `plugin/skills/hub/SKILL.md`, example config, tests, the vault's `.peep/hub.json` limits.

**Depends:** AV-220. Links: AV-214, pollmapuk 112 and 113, datamapuk S-339 and S-341, datamap.cymru W-126.

## Decisions taken without a ruling

- Limits come from `plugin/hub/time-limits.json` (AV-220), not from the vault's `.peep/hub.json`: one config, owner-only.
- A release's `live:` line carries `commit <ISO> gate <ISO> live <ISO>`; edit to live is the median of commit-to-live over the repo's `.peep/reports/*.md` and its `Runs/agents/<repo>.md`.
- pollmap's poll-to-live is the `poll` tier row; warm record-build seconds is a `build` tier row, shown with no limit. Seconds per new poll waits for pollmapuk 113 to write a row.
- Red also when the week's median fast check grew 20 % on the week before; only the fast check, as the ticket says.

## Done 2026-12-21

- `plugin/hub/speed.mjs`, `speedLine` in `plugin/hub/page.mjs` (project header), `.sl .bad` in `hub.css`; `plugin/skills/hub/SKILL.md` says only the owner raises a limit.
- Tests: `plugin/hub/speed.test.mjs` (over-limit red, within-limit not, missing "no data", 20 % growth, median edit to live). `bash scripts/check.sh`: all legs passed (349 tests).
