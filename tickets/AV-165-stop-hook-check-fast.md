---
id: AV-165
title: Stop hook runs the repo's scripts/check-fast
status: done
depends: [AV-158]
---

# AV-165 — Stop hook: check-fast

**What to build:** `plugin/hooks/stop-check.mjs`, exec form. On Stop, run the repo's `scripts/check-fast` when it exists; exit 2 with the output on failure so the session keeps going.

- [x] No `scripts/check-fast` (or `.cmd`/`.mjs`/`.sh`): do nothing
- [x] `stop_hook_active` true: allow the stop after the cap of 8 blocks (counted per session in the temp dir)
- [x] A test over a fixture repo: passes, fails with exit 2, absent, `stop_hook_active` cap
- [x] Never blocks on a hook error of its own (fails open)
- [x] Registered under `Stop` in `plugin/hooks/hooks.json`, exec form

## Progress

- 13 Dec: hook and test existed from the stopped run; reviewed, registered in hooks.json, registration test added to `plugin/pack.test.mjs`.

## Done 2026-12-13

`plugin/hooks/stop-check.mjs` and `stop-check.test.mjs` (4 tests, one runs a real node script), hooks.json `Stop` entry, `plugin/pack.test.mjs`. `npx vitest run plugin` passes.

## Decisions taken without a ruling

Recommended; owner may overrule.
- The cap is counted in the temp dir per session and resets on a pass; the cap applies whether or not `stop_hook_active` is set, so a flapping check cannot hold a session forever.
- The script is found by walking up to the repo root; run through bash, node or cmd by extension.
- The hook has a 120 s timeout; the script's own run is cut at 110 s and then fails the check.
- This repo has no `scripts/check-fast`, so the hook is a no-op here.
