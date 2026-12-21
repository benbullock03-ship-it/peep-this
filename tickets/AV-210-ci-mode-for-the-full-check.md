---
id: AV-210
title: A CI mode for the full check
status: done
depends: [AV-200]
---

# AV-210: `fullCheck` can be a CI workflow

**Why:** research P8 (21 Dec 2026, "Recommended: yes for repos with suites over 2 minutes"), following the owner's decision 3: "The full suite becomes CI's gate." Extends AV-200 (`ciFull` in `hub.json`) so the declaration lives in the repo's setup and the run can trigger CI, not only read it.

**What to build:** `fullCheck` may name a CI workflow instead of a local command. The close-out and `/peep:ticket` done rule run `gh workflow run <name>` on the pushed HEAD, watch it with `gh run watch`, and read the verdict, running nothing heavy locally. No run for HEAD means push the green fast check (the push rule already allows it) and wait.

**Done when:**
- A repo declaring a CI `fullCheck` closes out on CI's verdict with no local suite.
- Tests cover a green run, a red run, no run for HEAD and a `gh` failure (reported as "unknown", never green).
- The hub and ticket skills describe it; `scripts/check.sh` passes.

**May touch:** `plugin/skills/hub/SKILL.md`, `plugin/skills/ticket/SKILL.md`, hub setup schema, a small `plugin/bin/` helper, tests.

**Depends:** AV-200. Links: datamapuk S-339.

## Decisions taken without a ruling

- CI mode is declared as `fullCheck: "ci:<workflow>"` (AV-214's four keys), replacing AV-200's separate `ciFull` key; no hub.json entry used `ciFull`.
- No run for HEAD: `ci-check` tries `gh workflow run <wf> --ref <branch>` and reports pending; if dispatch fails (not pushed, no `workflow_dispatch`) it says to push the green fast check and wait. Exit codes: 0 green, 1 red, 2 unknown, 3 pending.
- Which repos declare a CI full check is left to their own fill-in tickets (pollmapuk 109, S-344, W-124, HK-73).

## Done 2026-12-21

- `plugin/bin/ci-check.mjs` (`ciWorkflow`, `ciVerdict`, CLI). The page's copy prompt for a `ci:` repo says "run no suite locally" and closes on `ci-check`'s verdict; hub skill close-out step 1 and the ticket skill's done rule describe it.
- Tests: `ci-check.test.mjs` (green after watching an in-progress run, red, no run for HEAD starts one or says to push, `gh` failure is unknown); `hub.test.mjs` "a repo whose fullCheck is ci:<workflow> closes out on CI's verdict, with no local suite in its brief (AV-210)". `bash scripts/check.sh`: all legs passed (345 tests).
