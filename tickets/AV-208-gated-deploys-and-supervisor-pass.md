---
id: AV-208
title: Gated deploys and releases pass on a green stamp; hub supervisor pass every 25 minutes
status: open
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
