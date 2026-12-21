---
id: AV-205
title: Explicit check-gate stamp, written by the repo's check through a wrapper
status: done
depends: [AV-204]
---

# AV-205: check-gate stamp

**Why:** owner decision 5, 21 Dec 2026: "Peep: an explicit check-gate stamp, written by any run of the repo's check through a wrapper, which the guard reads." Today only the Stop hook writes `.peep/stop-check.json`, so a commit-and-push in one turn, a hub session pushing another repo, and a check slower than the 170 s timeout (fails open as "unknown") all leave a stale stamp and the guard asks. Research P1.

**What to build:** `plugin/bin/check-gate.mjs`, a twin of `release-gate.mjs`: it runs the repo's fast check through the lock (`hub/lock.mjs`) and writes `{head, ok}` for HEAD. `push-guard` accepts that stamp for a push to main, with the clean-tree test limited to tracked files outside `.peep/` plus a configurable ignore list for generated files (`Tickets.md` and similar). Hub, ticket and batch briefs say: commit, run `check-gate`, push.

**Done when:**
- Commit, `check-gate`, push passes the guard with no ask in one turn, in the session's repo and in another repo.
- A red or stale stamp (HEAD moved, tracked change) still asks or denies.
- Tests in `push-guard.test.mjs` and a new `check-gate.test.mjs` cover green, red, stale and ignore-list cases; `scripts/check.sh` passes.

**May touch:** `plugin/bin/check-gate.mjs`, `plugin/hooks/push-guard.mjs`, `plugin/hooks/stop-check.mjs` (shared stamp helpers), `plugin/skills/hub/SKILL.md`, `plugin/skills/ticket/SKILL.md`, `plugin/README.md`, tests.

**Depends:** AV-204. Links: AV-207 (guard asks), datamapuk S-339 (the fast check it wraps).

## Progress

- 21 Dec: `bin/check-gate.mjs` runs `scripts/check.sh` (or `-- <cmd>`) through `hub/lock.mjs` in the machine lock home and stamps `.peep/check-gate.json {head, ok, at}`; a red run stamps `ok: false`. `stop-check.mjs` gained the shared helpers `setupKey`, `gateIgnore`, `trackedClean`, `gatedAt`; `push-guard` passes a push of HEAD to main on `gatedAt || greenAt` and its ask names check-gate. Hub skill brief, page brief (`page.mjs`), ticket skill rule and README say commit, check-gate, push.

## Decisions taken without a ruling

- The stamp lives in `.peep/check-gate.json`, separate from stop-check's state, so either green route passes.
- The ignore list is the setup key `gate.ignore` (comma-separated paths), empty by default; `.peep/` is always excluded.
- The machine-wide lock home is `PEEP_LOCK_HOME`, else the user's home folder (`~/.peep/checks.lock`), exported as `machineLockHome` from `hub/lock.mjs`.
- No `batch` skill exists in this plugin; the batch brief is the owner's own skill, so it is not edited here.

## Checks

- `scripts/check.sh`: all legs passed (plugin tests 301 pass, 21 files), 21 Dec. `check-gate.test.mjs` covers green (session repo and `cd` from another repo), red, stale (new commit, tracked change) and the ignore list; `push-guard.test.mjs` covers `gatedAt` and the ask text.
