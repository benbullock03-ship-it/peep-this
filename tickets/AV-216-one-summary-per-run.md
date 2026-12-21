---
id: AV-216
title: One summary per hub run: landed, failed, needs you
status: done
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

## Decisions taken without a ruling

- The summary page is Markdown, `<home>/.peep/runs/<YYYY-MM-DD HHMM> summary.md`; the ticket page header links the newest one.
- The single-send rule is a `summarySent` stamp in `hub-run.json`, so close-out must run `summary` before clearing the run file (the skill orders it so).
- The supervisor's mid-run `notify: yes` is no longer sent; its findings are acted on and land in the summary, so a run sends exactly one notification. The supervisor code is unchanged.
- Hub skill now says: send the summary's `notify` text as the one push (Remote Control, else the task app).

## Done 2026-12-21

- `plugin/hub/summary.mjs` (`buildSummary`, `renderSummary`, `closeRun`, `latestSummary`); `node plugin/hub/hub.mjs summary`; page link in `page.mjs`; hub skill sections 2.6 and 3.1.
- Tests: `summary.test.mjs` (1 landed / 1 failed / 1 owed gives one page and one notification "1 landed, 1 failed, 1 needs you"; a second close sends none; an all-landed run still sends one; private repos keep ids only). `bash scripts/check.sh`: all legs passed (333 tests).
