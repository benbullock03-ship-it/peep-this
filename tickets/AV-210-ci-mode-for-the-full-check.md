---
id: AV-210
title: A CI mode for the full check
status: open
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
