---
id: AV-204
title: Push guard honours a leading cd and ignores untracked files in the green check
status: done
depends: [AV-167]
---

# AV-204 — Push guard: cd and untracked files

**What to build:** two fixes in `plugin/hooks/push-guard.mjs` (owner approval, 21 Dec: "Yes, edit the guard").

- [x] A leading `cd <dir> &&` or `cd <dir>;` (quoted or not, either slash style) picks the repo whose `.peep/release-gate.json` and `.peep/stop-check.json` are read, for release scripts (`decide`) and pushes (`pushDecision`)
- [x] `greenAt` and stop-check's `treeHash` both use `git status --porcelain --untracked-files=no`, so untracked files no longer stop a push to main passing and the two hashes still agree

## Progress

- 21 Dec: `cdTarget` tracks the working dir across segments; `--untracked-files=no` added in both hooks; tests added to `push-guard.test.mjs` (cd cases, untracked ignored, tracked change still not green, hash equals stop-check's).

## Checks

- `scripts/check.sh`: all legs passed (plugin tests 296 pass, 20 files), 21 Dec.
