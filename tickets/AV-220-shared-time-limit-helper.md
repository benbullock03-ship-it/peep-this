---
id: AV-220
title: A shared time-limit helper every repo's checks use
status: done
depends: []
---

# AV-220: One time-limit helper for all repos

**Why:** owner decision 1, 21 Dec 2026: "Every check enforces its own time limit ... Over the limit, it fails loudly and names its 10 slowest tests. Only the owner may raise a limit." Decision 12: limits go in each repo as it is done. pollmap, Siambr and Hawk each have a private kill switch and datamap.uk's `--budget` docstring disagrees with its default.

**What to build:** a small stdlib-only helper in the plugin (`plugin/bin/`, Node, and a Python twin for the Python repos, or one CLI wrapper `time-limit.mjs <tier> -- <cmd>`) that runs a check under its tier's limit, prints one line and exits non-zero when over, lists the 10 slowest tests when the runner can report them (pytest `--durations=10`, vitest reporter), and appends `{tier, tests, seconds}` to `.peep/check-times.jsonl`. Limits come from a repo-level config (stop check 60 s, fast check 5 min, CI job 10 min, commit to live 15 min, poll to live 60 min). Only the owner edits that file; the helper refuses a `--limit` override.

**Done when:**
- Tests show an over-limit run fails with the one line, an under-limit run passes, and a row is appended each time.
- The helper's usage is documented for the repos' tickets (pollmapuk 113, datamapuk S-339 and S-345, datamap.cymru W-127, Siambr T-93, Hawk HK-75).
- `bash scripts/check.sh` passes.

**Accuracy kept:** measures time only; it never skips, samples or quarantines a check, and an overrun fails the run.

**May touch:** `plugin/bin/`, `plugin/hub/` config example, `plugin/skills/`, tests, `CLAUDE.md`.

**Depends:** none. Links: AV-205 (check-gate stamp), AV-210, AV-219, AV-214.

## Decisions taken without a ruling

- One Node CLI, `plugin/bin/time-limit.mjs <tier> -- <cmd>`, no Python twin: the Python repos call it as a wrapper.
- One limits file for every repo, `plugin/hub/time-limits.json`, not a per-repo copy, because the hub and the helper must agree and a copy could be raised quietly.
- An overrun is judged after the check finishes; the helper never kills a check, because that would skip tests.
- `check-gate.mjs` applies the `fast` tier itself (time of the command only, not the lock wait) and writes `ok: false` on an overrun. The Stop hook (`stop` tier) is not wired yet; it is for the next ticket that touches the hook.
- `tests` is the passed count parsed from the output, null when the runner prints none.

## Done 2026-12-21

- `plugin/bin/time-limit.mjs`, `plugin/hub/time-limits.json`, `check-gate.mjs` uses `judge("fast")`; usage in `plugin/README.md` "Time limits" and `CLAUDE.md`.
- Tests: `plugin/bin/time-limit.test.mjs` (over fails with one line and slowest tests, under passes, a row each run, `--limit` refused). `bash scripts/check.sh`: all legs passed (349 tests).
