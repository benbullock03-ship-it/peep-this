---
id: AV-216
title: One summary per hub run: landed, failed, needs you
status: open
depends: [AV-208]
---

# AV-216: A single end-of-run summary

**Why:** owner decision 18, 21 Dec 2026: "one summary per run, as a single phone notification or a report page: landed / failed / needs you." Extends the one-notification rule in AV-208 from "something went wrong" to a fixed summary of every run.

**What to build:** at hub close-out, write one report (a page under `.peep/runs/` linked from the hub page) with three lists built from the workers' reports and tickets: landed (commit, ticket, live line if released), failed (ticket, one-line reason, the retry or stop from AV-217), needs you (the `owed: you` tickets from AV-212 with their exact commands). Send one phone notification (Remote Control push or the TickTick task) that carries the three counts and the report link; no per-agent pings.

**Done when:**
- A run with one landed, one failed and one owed item yields one report page and exactly one notification with counts 1/1/1.
- An all-landed run still sends one notification.
- A test covers the report builder and the single-send rule; `scripts/check.sh` passes.

**May touch:** hub close-out code, `plugin/skills/hub/SKILL.md`, hub page generator, tests.

**Depends:** AV-208. Links: AV-212, AV-217.
