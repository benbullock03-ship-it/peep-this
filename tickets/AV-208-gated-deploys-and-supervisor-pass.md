---
id: AV-208
title: Gated deploys and releases pass on a green stamp; hub supervisor pass every 25 minutes
status: done
depends: [AV-205, AV-207]
---

# AV-208: Green-gate deploys, supervisor pass

**Why:** owner decision 8, 21 Dec 2026: "Peep: deploys and releases with a green release-gate stamp go through. A hub supervisor pass looks for stuck, red or silent workers every 25 minutes, with one notification per run." The guard hard-denies `gh release`, `wrangler deploy` and `fly deploy` with no green route, against the owner's 20 Dec rule (release on your own once check-fast and the dry run are green); the hub brief repeats the contradiction. Research P3 and P7.

**What to build:**
- Allow `gh release`, `wrangler deploy`, `fly deploy` and the repos' release scripts (`scripts/release.sh`, `release.py`) when `.peep/release-gate.json` is green for HEAD; deny otherwise. Forced, deleting and bulk pushes, non-auto `gh pr merge` and publisher revisions stay owner-only (repo list in setup). Update the hub brief and close-out text to the 20 Dec rule.
- A supervisor pass every 25 minutes during a run: live agents with no report change (stuck), red reports, silent workers. One notification per run (Remote Control push or the TickTick task), at close-out or when something needs the owner, never per agent.

**Done when:**
- A green-gated deploy or release passes; a red, missing or stale gate denies with the command to fix it.
- A run with a stuck worker produces exactly one notification; tests cover stuck, red and silent detection and the one-notification rule.
- Hub skill text matches the rule; `scripts/check.sh` passes.

**May touch:** `plugin/hooks/push-guard.mjs`, `plugin/bin/release-gate.mjs`, `plugin/skills/hub/SKILL.md`, hub scheduler code, setup schema, tests.

**Depends:** AV-205, AV-207. Links: HK-71 (releases moving to CI).

## Progress

- 21 Dec: `push-guard` checks deploys (`wrangler deploy|publish`, `fly deploy`), `gh release create|edit|upload`, release scripts and release-ref pushes per segment, following `cd`, through one `releaseGate`: green `release-gate.json` for HEAD passes, otherwise deny naming `bin/release-gate.mjs`. `gh release delete` asks. Setup `release: owner` makes them ask even on a green gate. New `hub/supervisor.mjs` (`supervise`, `shouldNotify`, `pass`, `formatPass`) and `hub.mjs supervise [--close]`: stuck, red and silent workers from `hub-run.json` and `<repo>/.peep/reports/<id>.md`, with `notified` recorded in the run file so a run notifies once. Hub skill (brief, step 4 `started`, step 6 supervisor pass, close-out) and the page brief now state the 20 Dec rule. README and `references/formats.md` updated.

## Decisions taken without a ruling

- The owner-only repo list is per repo, the setup key `release: owner`, rather than a list in the hub config, so the guard (which knows only the repo) can read it.
- Publisher revisions have no command the guard can catch; they stay owner-only in prose (brief, close-out) and through the repos' own gates.
- `gh release delete` asks rather than taking the gate route, because deleting a release cannot be undone.
- Stuck = working with a report unchanged 25 minutes; silent = working with no report 25 minutes after `started` (else the run file's time); red = state red or a red/failed/blocked report status. The pass is one wake-up per run, never per agent.
- The notification itself (TickTick or Remote Control) is sent by the hub session when `supervise` prints `notify: yes`; the code decides once-per-run and records it.

## Checks

- `scripts/check.sh`: all legs passed (plugin tests 316 pass, 22 files), 21 Dec. `push-guard.test.mjs`: green-gated deploys and releases pass, red/missing deny with the release-gate command, `cd` picks the gate's repo, `release: owner` asks, `gh release delete` asks. `supervisor.test.mjs`: stuck, red and silent detection, the once-per-run rule, and a stuck worker giving exactly one notification across three passes.
