---
id: AV-223
title: Pre-tool hook - 15 s timeout, and a quoted pipe is not a command separator
status: done
depends: []
---

# AV-223: Pre-tool timeout and quoted pipes

**Why:** audit of 21 Dec (vault `Runs/2026-12-21 2015 uninterrupted runs grill.md`, items 16 and 18); owner decision 9. The PreToolUse hook had a 5 s timeout with `onFailure: block` (19 timeouts since 14 Dec, each a blocked tool call), and `push-guard.mjs` split commands on every `|`, so a read-only `grep -E "bundle|deploy|release"` was judged a release.

**What to build:**
- `plugin/hooks/hooks.json`: PreToolUse timeout 5 s to 15 s; `onFailure: block` stays.
- `plugin/hooks/push-guard.mjs`: split on `| ; &` and newlines only outside quotes (`segments`).

**Done when:** a test shows `grep -E "bundle|deploy|release"` is allowed while `bash -c "cd x && ./release.sh"` and `pwsh -c '...; git push origin main'` are still held; `bash scripts/check.sh` passes.

**Self-check:** `npx vitest run plugin/hooks/push-guard.test.mjs`.

**May touch:** `plugin/hooks/hooks.json`, `plugin/hooks/push-guard.mjs`, `plugin/hooks/push-guard.test.mjs`.

**Stops at:** any other change to what the push guard or release gate refuses.

**Signs off:** the owner.

## Decisions taken without a ruling

- A quoted argument in a segment that runs a shell or ssh (`bash`, `sh`, `zsh`, `pwsh`, `powershell`, `cmd`, `ssh`, `eval`, `wsl`) is split as commands of its own, so the guard still sees a release or push inside `bash -c "..."`; quoted text for any other program is data. A `cd` inside such a quoted command does not move the guard's directory, as before.
- Side effect: `ssh box "./release.sh | tee log"` is now held like a local `./release.sh`; the old split glued the script to the `ssh` prefix and missed it. No declared release command is affected (Hawk's `sh ~/hawk/deploy/pollmap-release.sh` does not match the release-script pattern, before or after).

## Done 2026-12-21

- `segments()` in `plugin/hooks/push-guard.mjs`, used by `decide` and `pushDecision`; test "a | inside quotes is not a separator, but a quoted command for a shell or ssh is still read (AV-223)" in `plugin/hooks/push-guard.test.mjs`. `hooks.json` parses.
