# Architecture and speed review, 22 December 2026

Read-only review at commit `b3dacf0`. No code, test, ticket or setting was changed.

**Reviewed:** `src-tauri/`, `plugin/hub/`, `plugin/hooks/`, `plugin/bin/`, `scripts/`, tests and the build.
**Skipped, because they are being replaced:** the plugin's skills, the widget front end in `src/`, and the look of the ticket page.

## Summary

- **Fix before the new skills land:** the edit hook imports a file from the `goose` skill. Remove or move that skill and the hook crashes on every Edit and Write, and it is set to block on failure (finding 1).
- **Slowest avoidable hook step:** each widget hook starts Git Bash only to start the relay. The project's own figures put that at 45 to 60 ms, twice per tool call (finding 2).
- **The lock is fair, but slow to hand over:** 8 empty jobs took 18.2 s at the current 3 s poll and 3.2 s at 0.5 s (finding 3).
- **A dead owner does not block the lock on Windows.** Three other cases do go wrong: a dead owner whose job is still running, a frozen waiter at the front, and a check-gate with no time cap (findings 4, 5 and 9).
- **The Stop check can skip a real change:** a second edit to an already changed file is not checked again (finding 6).
- **Light checks could run beside a heavy job**, under the conditions in finding 10.

## How this was measured

Linux container, 4 cores, 15 GB, Node 22.24, on a scratch clone with a scratch lock folder. Every number is from this run unless a source is named.

What differs on Windows:

- Starting a process costs more, so hook times here are a lower limit.
- `startedAt` in `lock.mjs` starts PowerShell on Windows and returns null elsewhere. AV-199 records 1 to 2 s per lookup.
- Stopping a job uses `taskkill /T` there and process groups here.
- 7 of 646 plugin and front-end tests fail on Linux (finding 12).

**Rust was not built or tested.** The crate downloads had not finished when this was written, so the Rust findings come from reading the source.

### Hook time per call

40 runs each, in ms. The last column is the time above starting Node with an empty script.

| Case | Median | 95th percentile | Above bare Node |
|---|---|---|---|
| Node, empty script | 26.7 | 31.8 | 0 |
| `pre-tool`, Bash `ls` | 43.3 | 51.5 | 16.6 |
| `pre-tool`, push of a branch | 44.8 | 54.1 | 18.1 |
| `pre-tool`, push to main (denied) | 56.4 | 69.0 | 29.7 |
| `pre-tool`, Edit, 2 MB transcript | 44.2 | 53.6 | 17.5 |
| `format-edit`, no formatter set up | 36.9 | 48.0 | 10.2 |
| `stop-check`, repo with no `check.sh` | 42.0 | 51.7 | 15.3 |
| `session-start` (compact only) | 49.4 | 62.7 | 22.7 |

An edit starts two Node processes, one before and one after: about 81 ms here. Most of each hook's time is Node starting, so trimming the hook code gains little. AV-223 records 19 timeouts at the old 5 s limit on the Windows laptop, so a busy machine costs far more than these medians.

### Tests and build

| Step | Time |
|---|---|
| `npm test` (646 tests) | 10.0 s |
| `npm run build` | 2.8 s |
| `scripts/check.sh` with a `plugin/` change (red here, from the 7 failures in finding 12) | 7.9 s, about 9.7 s of CPU |
| Peak memory of the plugin tests, summed over processes | 418 MB (shared pages counted more than once) |

Two files hold 12.5 s of the 17.8 s of summed test time: `lock.test.mjs` (7.0 s) and `stop-check.test.mjs` (5.5 s).

## Findings, ranked by time saved against risk

Size: S is under half a day, M is a day or two, L is more.

### 1. The edit hook depends on a skill that is being replaced (S, do first)

- **Evidence:** `plugin/hooks/tweet-nudge.mjs:5` imports `editedFiles` from `../skills/goose/scripts/map.mjs`. In a scratch copy without `skills/goose`, `pre-tool.mjs` exits 1 with `ERR_MODULE_NOT_FOUND` on an Edit event; a Bash event still exits 0. The import runs before the `try` in `liveNudge`, so nothing catches it. `hooks.json` sets `onFailure: block`, and `.claude/rules/plugin.md` says the main checkout's plugin is live in every session.
- **Expected gain:** avoids blocking every Edit and Write in every session after the merge. The block itself was not tested in a live Claude Code session.
- **Change:** move `editedFiles` and its `readTail` helper into `plugin/hooks/` or `plugin/hub/`, and have `map.mjs` import it from there while it exists.
- **Risk:** low.
- **Proof:** the existing `tweet-nudge` and `map` tests pass unchanged. Add a test that no file in `hooks/`, `hub/` or `bin/` imports from `skills/`, and one that runs `pre-tool.mjs` with `skills/` absent.
- **Overlap:** none found.

### 2. Every widget hook goes through a shell (M)

- **Evidence:** `src-tauri/src/ingest/hooks.rs:31-45` writes a shell command, `"<relay>" hook <Event>`, for 11 events, including `PreToolUse` and `PostToolUse`. AV-73 records that this relies on Git Bash, and that the `args` form was avoided because no minimum Claude Code version was documented. The plugin's own `hooks.json` now uses `args` for every hook (AV-170).
- **Expected gain:** the project's Windows figures for one extra Git Bash layer are about 45 ms (`peepthis-statusline.rs`, comment on `run_original`) and about 60 ms (AV-07). That suggests about 45 to 60 ms after each tool call, and the same before calls such as Read that have no plugin hook. Before a Bash or Edit call the plugin's Node hook may take longer anyway, so less is saved. On Linux the shell layer costs 1.8 ms.
- **Change:** write `command` plus `args`. Install, uninstall and the "outdated" check must recognise the old http, old shell and new forms.
- **Risk:** medium. It edits the user's settings file, and an old Claude Code version could ignore `args`. Gate it on a tested version.
- **Proof:** extend the install round-trip tests in `install.rs` with the shell form as input. On Windows, time 30 runs of each form, then check states and one inline approval live.
- **Overlap:** follows on from AV-73 and AV-170.

### 3. The lock hands over slowly (S)

- **Evidence:** `lock.mjs:186` polls every 3 s. With 8 empty jobs started together, the whole queue took 18.2 s at `poll: 3000` and 3.2 s at `poll: 500`. Through the command line, 12 empty jobs took 27.2 s.
- **Expected gain:** about 2 s per queued job, and about 2 s off `lock.test.mjs`.
- **Change:** poll every 500 ms for the first waiter and leave the others at 3 s. Start times are cached for a minute, so this adds no PowerShell starts.
- **Risk:** low. It adds small file reads for one process.
- **Proof:** the existing "two jobs started together" and ordering tests, plus a test that a second job starts within 1 s of the first one ending.
- **Overlap:** AV-194 built the queue.

### 4. `check-gate` holds the machine lock with no time cap (S)

- **Evidence:** the 20 minute cap is applied only by the `lock.mjs` command line (`lock.mjs:284`) and `drain`. `check-gate.mjs:14-21` calls `runJob` directly, and its own `exec` drops the `maxMinutes` argument. A hung check therefore holds the lock until the 120 minute stale limit. After that `acquire` removes the lock while the job is still running, so two heavy jobs overlap. The 300 s `fast` limit is judged only after the command ends.
- **Expected gain:** up to 100 minutes of blocked work per hang. No such hang was found in the history.
- **Change:** pass the existing `CAP_MINUTES` through to `spawnJob`. This tightens a limit and changes none.
- **Risk:** low. A check over 20 minutes already fails the 5 minute limit.
- **Proof:** a test with a small cap and a sleeping command: exit 1, stamp `ok: false`, lock free, no child left.
- **Overlap:** completes AV-200.

### 5. A dead owner's job can keep running outside the lock (M)

- **Evidence:** reproduced. With the `lock.mjs` process killed outright, its child was still alive and a second job started at once. The lock records only the wrapper's pid (`lock.mjs:55`), so the child is invisible to it.
- **Expected gain:** prevents two heavy jobs at once, the out-of-memory case AV-206 was written for.
- **Change:** add the child's pid and start time to the lock after the spawn. Treat the lock as held while either process is alive, up to the job's cap, then stop the leftover child before taking the lock.
- **Risk:** medium. A reused child pid must go through the same start-time check, or it would block the lock.
- **Proof:** a test that kills the wrapper and checks the second job waits. Keep the AV-199 tests, and add a reused child pid.
- **Overlap:** AV-199, AV-206, AV-222.

### 6. The Stop check misses later edits to the same file (S to M)

- **Evidence:** `treeHash` (`stop-check.mjs:21-26`) hashes HEAD and `git status --porcelain`, which lists file names, not contents. In a scratch repo, three changes in a row (an edit, a second edit to the same file, then a new untracked file) ran the check once. The two later changes returned early as already green.
- **Expected gain:** correctness, not speed. A break added after one green stop is reported at that stop instead of at check-gate. Expect more Stop checks, about 8 s each for a plugin change here.
- **Not affected:** a push to main. `greenAt` also needs a clean tracked tree.
- **Change:** add the output of `git diff HEAD` to the hash. Keep a separate Stop-only value for untracked files, because AV-204 left those out of the push rule on purpose.
- **Risk:** low to medium. More runs also means more deferrals on a busy lock.
- **Proof:** the scratch sequence above as a test, expecting three runs. The push-guard tests must pass unchanged.
- **Overlap:** AV-165, AV-204.

### 7. The hub page fetches data it never shows (S)

- **Evidence:** `buildModel` returns `gates`, `progress`, `doneWeek`, `board` and `picks`. `page.mjs` and `client.js` read none of them; only tests do. `gates` costs one `git` and two `gh` calls per repo (`extras.mjs:111-134`), and `doneWeek` one `git log` per repo. AV-226 already notes that the page does not show gate detail.
- **Expected gain:** about 4 s of a 10 s page. AV-226 measured about 10 s with `gh` and about 6 s with `--no-gh`.
- **Change:** drop the `gh` calls first, then the unused fields. Check `picks` against the new hub skill, because the current text still points at the page's picks.
- **Risk:** low.
- **Proof:** generate the page before and after from one fixture and a fixed `--now`. The HTML, `owed.json`, `owed.md` and `ticktick.json` must be byte-identical.
- **Overlap:** AV-226, AV-180.

### 8. Slow tests are mostly fixed waits (S)

- **Evidence:** the plugin suite can be no faster than `lock.test.mjs` at 7.0 s. Three tests account for 11.5 s: the killed check tree (5.0 s, a fixed 4 s wait), two jobs in turn (3.5 s, one lock poll) and the job cap (3.0 s).
- **Expected gain:** about 3 s off an 8 s Stop check. This is an estimate.
- **Change:** do finding 3, split `lock.test.mjs` into fast logic and real-process files, and shorten the delayed marker and its wait together, keeping the same margin.
- **Risk:** medium for the timing tests. AV-199 notes timeouts on a busy laptop.
- **Proof:** the same test names and assertions. Break `killTree` on purpose and check that both kill tests still fail. Run them 20 times on Windows under load.
- **Overlap:** AV-199, AV-222.

### 9. A frozen waiter blocks the whole queue (M)

- **Evidence:** reproduced. With the first waiter suspended and the lock free, the next job had not run after 9 s; it ran once the waiter died. `readQueue` keeps any live entry, with no age limit. Outside Windows, `startedAt` returns null, so a three-day-old entry whose pid had been reused still counted as live. The first waiter also blocks everyone while it waits for memory, even a job with a lower floor.
- **Expected gain:** rare, but it needs a manual clear when it happens. It matters more for the planned macOS version.
- **Change:** have each waiter refresh a heartbeat and skip an entry whose heartbeat is over a minute old. Read the start time from `ps` on macOS and Linux.
- **Risk:** medium. After the laptop sleeps, every heartbeat looks old, so a skipped waiter must rejoin and `acquire` must stay the only way to take the lock.
- **Proof:** tests for a suspended waiter, a sleep and wake, and a reused pid off Windows. The first-come order test must pass unchanged.
- **Overlap:** AV-194, AV-199.

### 10. Let light checks run beside a heavy job (M, trial first)

- **Evidence:** since AV-222 a Stop check that meets a busy lock is put off, not queued, and it also gives way to any waiting job (`stop-check.mjs:79`). That ended the waiting (213 runs and 54 minutes in about 3 days, per AV-222). The cost is that Stop checks do not run while the queue is busy. This repo's check peaks near 418 MB and lasts 8 s.
- **Expected gain:** checks that are skipped today would run. It saves little waiting.
- **Safe only if all of these hold:**
  1. One light slot with its own lock file, so at most one light and one heavy job run.
  2. The repo opts in. A check that builds, writes a shared database or uses a fixed port stays heavy.
  3. Never in the repo where the heavy job is running.
  4. Free memory is at least the current floor plus a set allowance for the light job. The floor is not lowered.
  5. A hard stop at the existing 60 s `stop` limit, killing the whole process tree.
  6. `check-gate` and everything that stamps a push stay on the heavy lock.
- **Risk:** medium. Memory can still run short if the heavy job grows after the light one starts.
- **Proof:** tests that a second light job, a same-repo job and a low-memory start are all put off. Then a week's trial in one repo, recording deferrals, peak memory and heavy-job times.
- **Overlap:** changes the one-job rule of AV-206, so it needs the owner's ruling. Do findings 3 to 5 first.

### 11. Parallel branches always clash on `tickets/INDEX.md` (S)

- **Evidence:** 219 of 494 commits touch it, and 54 of the 93 since 13 December. Two scratch branches that each added one ticket and regenerated the index gave a merge conflict. `land` in `worktree.mjs` rebases with no `--abort` on failure, so a conflict leaves the worktree mid-rebase. Two ticket numbers, AV-182 and AV-183, are each used twice.
- **Expected gain:** removes a near-certain conflict for each pair of branches that add tickets.
- **Change:** worker branches leave the index alone, and the landing step regenerates it once. `ticket-index.mjs` fails on a new duplicate number, with the two existing pairs listed as known. `land` aborts a failed rebase and reports it.
- **Risk:** low. The index is generated, and the widget reads the ticket files directly.
- **Proof:** the two-branch case as a test; the regenerated index is byte-identical to today's; a forced conflict leaves a clean worktree.
- **Overlap:** AV-213.

### 12. Seven tests fail off Windows, and one shows a real bug (S)

- **Evidence:** five expect `C:/` paths to resolve as absolute. The job-cap test counts dead but unreaped processes as alive; both leftovers were zombies in this container. The seventh is a real fault: `release-gate.mjs:11` quotes only spaces and double quotes, so `node -e process.exit(0)` is a syntax error in `sh` and the gate exits 2.
- **Expected gain:** a suite that can be trusted on macOS, the next platform.
- **Change:** use `commandLine` from `lock.mjs` with a POSIX shell in `release-gate`, and give the path tests a platform-neutral root. Do not skip them.
- **Risk:** low for the tests, medium for the quoting. Keep the single-string form as it is.
- **Proof:** the full suite on Windows and Linux. Run a table of arguments (spaces, quotes, brackets, `$`) through the real shell on both.
- **Overlap:** the macOS tickets AV-141 to AV-143.

### 13. A closed widget may still cost up to 200 ms per hook (S, measure first)

- **Evidence:** the relay reads `endpoint.json`, then tries to connect for up to 200 ms (`peepthis-statusline.rs:19,201-208`). Nothing marks the file on exit (`server.rs:216-221`, and the exit handler in `lib.rs`). Windows often retries a refused local connection instead of failing at once. This was not measured. AV-07's closed-port figure covers the status line only, which stops waiting after 25 ms.
- **Expected gain:** up to 200 ms per hook event while the widget is closed, if the Windows behaviour is confirmed.
- **Change:** on a clean exit, write port 0 and keep the token. The relay already treats port 0 as "no endpoint".
- **Risk:** low. Do not delete the file: the token is reused from it, and the widget download offer checks that it exists.
- **Proof:** time the relay on Windows with the widget open, closed and never run. Test that a restart keeps the token and restores the port.
- **Overlap:** AV-73.

### 14. The queued-jobs file has no protection (S)

- **Evidence:** two `drain` commands started together ran one queued job twice. `dropJob` (`lock.mjs:241`) reads the whole file and rewrites it, so a `request` landing between the two is lost for good. The check queue has the same gap, but its waiters notice and rejoin, at the back.
- **Expected gain:** prevents duplicated and lost heavy jobs. The double run was reproduced; the lost request is from reading the code.
- **Change:** one file per job, claimed by an atomic rename.
- **Risk:** low to medium. Read the old file once during the changeover, and decide what happens to a claimed job whose drainer dies.
- **Proof:** tests with two drains and one job, and with 50 requests during a drain. The arrival-order test must pass unchanged.
- **Overlap:** AV-211.

### 15. PowerShell lookups grow with the queue (S)

- **Evidence:** `readQueue` checks every entry, and each one over a minute old can start PowerShell (`lock.mjs:89-100`, 1 to 2 s each per AV-199). The Stop hook only asks whether the queue is empty, but it is a new process every time, so its cache is always cold.
- **Expected gain:** on Windows, about 1 to 2 s for each extra old entry whenever a turn ends behind a queue. Not measured here.
- **Change:** in the Stop hook, look at the lock first and stop at the first live entry. In waiters, look up all pids in one PowerShell call.
- **Risk:** low.
- **Proof:** count lookups with the injectable `started` function; the results must match the current code for the same queue.
- **Overlap:** AV-199, AV-222.

### 16. Small helpers are copied between files (S)

- **Evidence:** the walk up to the repo root appears four times (`stop-check`, `tweet-nudge`, `session-start`, `pre-tool`); `setupKey`, `killTree` and `frontmatter` twice each; `check-gate` and `release-gate` share most of their shape. `push-guard` loads the whole of `stop-check` and `lock.mjs` for four small functions.
- **Expected gain:** mainly fewer places to fix. A trial split saved 1.8 ms per shell call here (42.2 to 40.4 ms), so do not do it for speed.
- **Change:** one small `plugin/hooks/repo.mjs`, combined with finding 1.
- **Risk:** low, but it touches guard imports. The two `setupKey` versions differ slightly, so keep the `stop-check` one.
- **Proof:** the guard tests pass with no edits to them.
- **Overlap:** none found.

### 17. Move tests out of the largest Rust file (S, low priority)

- **Evidence:** `state.rs` has 2,250 lines, of which about 1,150 are tests. `lib.rs` is the Rust file changed most often (52 commits), because each feature adds a module line, a command and some wiring.
- **Expected gain:** easier reading and fewer clashes. No run-time gain.
- **Change:** move the `state.rs` tests to `state/tests.rs`. Leave `lib.rs` until the front-end redesign lands.
- **Risk:** low.
- **Proof:** the same `cargo test` names and count before and after.
- **Overlap:** none found.

## The machine-wide lock: direct answers

| Question | Answer |
|---|---|
| Is it fair? | Yes among waiters: first come, first served. The Stop check never queues and always gives way. A retried job goes to the back. |
| Can a dead owner block it? | On Windows, no: a dead or reused pid is cleared (AV-199). Elsewhere, a reused pid can hold the lock for up to 120 minutes and a queue place for as long as that process lives. |
| Can a live owner block it? | Yes: a hung `check-gate` for up to 120 minutes (finding 4), or a frozen first waiter with no limit (finding 9). |
| Can two heavy jobs overlap? | Yes: after the owner is killed outright (finding 5), or when the stale limit passes on a live job (finding 4). |
| Can light checks run beside a heavy one? | Yes, under the six conditions in finding 10. |

## Parts that keep breaking

The history starts on 13 November, so 60 days covers all of it. Commit messages rarely say "fix", so the counts below are all commits, with the repairs identified from their subjects.

| File | Commits | What kept needing repair |
|---|---|---|
| `plugin/hub/lock.mjs` | 9 in 10 days | command quoting (AV-185), order (AV-194), pid reuse (AV-199, twice), cap (AV-200) |
| `plugin/hooks/push-guard.mjs` | 8 in 9 days | directory tracking (AV-204, AV-209), quoted pipes (AV-223) |
| `plugin/hooks/stop-check.mjs` | 7 in 9 days | timeouts (AV-165, twice), waiting and leftover processes (AV-222) |
| `src-tauri/src/window.rs` | 15, none after 15 November | resize timing (AV-39); now settled |
| `src-tauri/src/ingest/server.rs` | 23 | mostly new features, not repairs |

The lock's faults share one cause: "is the owner alive?" is worked out from a pid. Findings 4, 5 and 9 deal with what remains without a rewrite.

`plugin/pack.test.mjs` (29 commits) mixes hook registration checks with checks on skill wording. When the skills change, keep the hook checks and move them to their own file.

## CLAUDE.md

It is not too long: 36 lines, 505 words, 2,976 bytes, with path-specific rules already in `.claude/rules/`. Leave it.

One stale line elsewhere: the "Stop check" section of `plugin/README.md` says stops in several repos queue. Since AV-222 they are put off instead.

## Leave alone

- **One `pre-tool` process per call**, loading only the modules it needs, with the compile cache on.
- **The guards fail closed.** Keep `onFailure: block` and the 15 s timeout.
- **`risk.rs`.** It is long, but it is a pure permission classifier with its own tests. Do not split it for size.
- **`acquire`**: an atomic create, then a second read before clearing an old lock.
- **Deferring the Stop check** instead of waiting, and killing the whole process tree on timeout.
- **`time-limits.json`** and the refusal of `--limit`.
- **The Rust layout:** Claude's file formats behind `AgentSource`, a pure state engine, and snapshots sent at most every 100 ms.
- **The relay's short timeouts** and its silence on failure.
- **`addDates`**: one `git log` per ticket folder, from AV-226.
- **`npm run build`** at 2.8 s.

## Suggested order

1. Finding 1, before or with the new skills.
2. Findings 3, 4 and 7: small and low risk.
3. Findings 6, 11 and 12.
4. Finding 2, after timing both forms on Windows. Measure finding 13 in the same session.
5. Findings 5, 9, 14 and 15 as one piece of lock work, then the owner's ruling on finding 10.
6. Findings 8, 16 and 17 when those files are next open.
