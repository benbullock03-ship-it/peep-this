---
id: AV-217
title: Transient failures retry with backoff; deterministic failures stop at once
status: done
depends: [AV-206]
---

# AV-217: Retry only what can succeed on a retry

**Why:** owner decision 19, 21 Dec 2026: "transient failures (429, timeout, network, memory kill) retry with backoff; deterministic failures stop at once." Today a worker or lock job that hits a rate limit or an out-of-memory kill is treated like a red check, and a real red check is sometimes rerun.

**What to build:** in `hub/lock.mjs` jobs and the hub's worker runner, classify an exit as transient (HTTP 429 or 5xx, timeout, network reset or DNS error, an out-of-memory kill or low-memory refusal from AV-206) or deterministic (a failing test, lint, type or gate result, a refused guard). Retry transient ones up to 3 times with exponential backoff (for example 1, 4, 16 minutes with jitter, memory kills waiting for the free-memory floor); stop deterministic ones at once. The report (AV-216) records each retry and the final cause in one line.

**Done when:**
- Tests with injected failures show each transient kind retries and then succeeds or gives up after 3, and that a failing test stops with no retry.
- The retry count and cause appear in the run report.
- `scripts/check.sh` passes.

**May touch:** `plugin/hub/lock.mjs`, the worker runner, a small classifier module, `plugin/skills/hub/SKILL.md`, tests.

**Depends:** AV-206. Links: AV-216.

## Decisions taken without a ruling

- 3 retries after the first try (so at most 4 runs), waiting 1, 4 and 16 minutes plus up to 25% jitter; a memory kill also waits for the lock's free-memory floor.
- Deterministic patterns (failing test, type error, refused guard) are checked before transient ones, so a red test named "network retries" is not retried. Exit 137 / SIGKILL is a memory kill, 124 a timeout; an unknown exit is deterministic.
- The worker runner is the hub skill's `claude -p` sessions: the hub classifies a failed session's output with `retry.mjs classify` and resumes transient ones; lock jobs retry through `lock.mjs run --retry`. The lock is released during each backoff.

## Done 2026-12-21

- `plugin/hub/retry.mjs` (`classify`, `withRetry`, `formatRetry`, CLI `classify`); `plugin/hub/lock.mjs` `runJob` keeps the last 8 KB of output, `runWithRetry`, `--retry`; `drain` writes the retry line into the worker's report; the summary (AV-216) carries each agent's `retry` line. Hub skill step 7 describes it.
- Tests: `retry.test.mjs` (each of five transient kinds retries then succeeds, or gives up after 3 with 1/4/16 min waits; a failing test stops with no retry; memory waits for the floor), `lock.test.mjs` drain test shows the retry line in the report. `bash scripts/check.sh`: all legs passed (333 tests).
