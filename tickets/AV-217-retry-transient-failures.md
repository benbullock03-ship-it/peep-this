---
id: AV-217
title: Transient failures retry with backoff; deterministic failures stop at once
status: open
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
