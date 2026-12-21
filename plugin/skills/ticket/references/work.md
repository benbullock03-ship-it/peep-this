# /peep:ticket <id>: work one ticket

## 1. Read

1. Read the whole ticket. It must state the five unattended answers (formats §2): `**Done when:**`, `**Self-check:**`, `**May touch:**`, `**Stops at:**`, `**Signs off:**`. Any missing: change nothing, reply `refused: ticket lacks <the missing labels>`, and ask the orchestrator (or the owner) to fill them in, then stop.
   - `closed`: say so and stop.
   - `done`: it waits for the owner; say `/peep:ticket close <id>` closes it, and stop unless the owner asked for rework in this session.
   - `blocked` or `deferred`: if the wake-up condition is met (`ticket:` that ticket is `done` or `closed`; `date:` that date has passed) or the owner says it is, delete `reason` and `wake`, set `open`, and go on. Otherwise print its `reason` and `wake`, and stop.
2. Read each ticket in `depends` (live folder, then the archive by that id only). Any that is not `done` or `closed` blocks this one (`done` satisfies a dependency; `closed` stays the owner's sign-off): park it per `park.md` with `status: blocked`, `reason: waiting on <dep>`, `wake: ticket:<dep>` (the first such dep), name the next ticket (below) in the report's `next` line, report, and stop. Never start the next ticket: one per run.

   **Next ticket.** Walk the depends tree depth-first in `depends` order, reading each id once (live, then archive by id; an archived ticket is `closed`). At each dep:
   - `done` or `closed`: satisfied, skip.
   - `open` with every one of its own `depends` `done` or `closed`: stop the walk; `next: /peep:ticket <dep>`.
   - `open` with a dep not `done` or `closed`, `blocked` or `deferred`: walk into its `depends`.
   - `doing`: in hand elsewhere; note it, skip.

   Walk ends with no hit: `next: none unblocked; nearest wake <dep> <wake>`, from the parked deps in the tree: the earliest `date:`, else the first `ticket:` in walk order, else the first free text. No parked dep, only `doing`: `next: none unblocked; <dep> is doing`.
3. `git status --short` and `git log --oneline -1`. Uncommitted files that are not yours belong to another session. If the ticket must change one, park it `blocked` (reason names the file, wake is free text) and stop.
4. Area note: from the paths the ticket names, or the files you expect to touch, pick the one area (SKILL.md §2) and read `kb/<area>.md`. No match or no note: go on without one.
5. Tweet board: read `.peep/tweets.md` (F§7) if there is one. For each tweet touching the files you expect to touch, read it before building: an open `clash` with your plan gets a reply or a tweet of your own (`/peep:tweet`); never wait on one.

## 2. Start

One edit to the ticket, before any other file changes:
1. Set `status: doing`.
2. Add an empty `## Progress` section, then `## Checks` at the end: the ticket's "Done when" (and any checklist item that can be tested) as a numbered list of pass/fail checks, each `<n>. open: <check>; evidence: <test name, command or shot path>`. Banned: "works", "looks right" with nothing named.

Then print the same list in a reply line that starts `Checks:`, and set `/goal <the ticket's "Done when" in one line>` so the session keeps going until it is met. Do not commit yet.

## 3. Build

- Do what the ticket's checklist says, nothing beyond it.
- A bug fix goes red then green: write the failing test first, run it and see it fail, then fix, and run it again to see it pass. Note both runs in the ticket.
- Keep `## Progress` in the ticket current: one line per step done and what is next, so a restarted session picks up from it.
- A reader or parser starts from a real file: save one as a fixture, write one test against it, run that test alone, then wire the reader in.
- A test with a loop or random input carries a timeout and a fixed seed.
- Run the tests of every module touched, and any test that greps a string you changed, before the setup's `build`.
- Run the setup's `build` after each meaningful step. Fix what you broke; name what was already broken, do not fix it.
- UI changed and the setup has a `url`: run `/peep:shoot` on what changed before calling it done.

## 4. Check

Checks print a few lines and one `ERROR` line; send the full output to a log file (`.peep/logs/<command>.log`) and read the log only on a failure. Start the setup's `test` once, in the background, through the one machine lock at `~/.peep/checks.lock` (`node "${CLAUDE_PLUGIN_ROOT}/hub/lock.mjs" run "${PEEP_LOCK_HOME:-$HOME}" --cwd <repo> --owner <ticket id> -- <test>`: the lock the Stop hook, `check-gate` and the hub's heavy jobs take, so one heavy job runs on the machine), when the build is finished; keep on with ticket notes meanwhile. One watcher per background job: wait for its completion notice instead of polling, and stop any poll loop you started when the job ends. Name each failure as one of:
- new (yours): fix it;
- known: fails the same way on a clean `HEAD`;
- another session's: caused by an uncommitted file that is not yours; name the file, do not fix it.

A proof that rests on what the owner sees (a prompt, a page in their browser) is not proven by a command returning. First try it without the owner (fetch the live page, drive it with the Playwright MCP); only what is left goes under owed, as exact steps.

## 5. Finish

1. Tick the checklist items that are actually done; leave the rest.
2. Answer each check under `## Checks` in place: replace `open` with `pass`, `fail` or `owed to the owner`, and the evidence with what answered it: the command, its decisive output line, and screenshot paths for UI. "It works" with nothing named is not evidence. A check added after the work started is marked `(added)`.
3. No check is `fail` and "Done when" fully met: add `## Done <YYYY-MM-DD>` naming what in the tree proves it (file, test, command), then set `status: done`.
   Any `fail`, or not fully met: add `## Owed before done` with exactly what is missing, and leave `status: doing`. `owed to the owner` checks go under `## Owed before done` too, and each owner step also becomes a ticket owed to the owner: a new ticket (or an update to the one already open for it) with `owed: you` in its frontmatter, holding the exact command, so the hub's "Owed to you" is the one list. Name its id in `## Owed before done`.
4. Review your own diff before committing: run `/code-review` on it (it reads the repo's `REVIEW.md`; template `${CLAUDE_PLUGIN_ROOT}/references/REVIEW.md`), then `/simplify`. Advisory: fix what they find, or note it in the ticket under `## Review`; it never blocks the commit.
5. Run the setup's `index` command, if any. If the generated index already holds another session's uncommitted changes, do not run it: leave the file and say in the commit body and the report that the index drifts on this ticket's row until that session regenerates.
6. Stage only this ticket's files by name, plus the ticket and the index file. Check `git log --oneline -1` again; if the branch moved, look at what landed first.
7. Commit `<id>: <short summary>`.
