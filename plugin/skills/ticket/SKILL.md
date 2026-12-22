---
name: ticket
description: "Ticket: work one ticket end to end (build, check, commit only its hunks, mark done), or close or park one. Use when the user runs /peep:ticket <id>, /peep:ticket close <id> or /peep:ticket park <id>, or says 'work AV-12'."
argument-hint: "<id> | close <id> | park <id> [blocked|deferred] <reason> wake <condition>"
label: Ticket
steps: [read, start, build, check, finish, report]
---

# /peep:ticket

One ticket per run. "F§1" to "F§7" below cite the pack's shared file `${CLAUDE_PLUGIN_ROOT}/references/formats.md`. Files in `references/` beside this file are read only when their sub-command runs.

## 0. Repo setup

1. Preamble `${CLAUDE_PLUGIN_ROOT}/references/preamble.md` (setup, `skills.off`, self-setup, run count). Never use a command, folder or prefix the owner has not said yes to.
2. A bare number is an id: `57` means `<prefix>-57`. Ticket file: `<tickets><id>-*.md` (F§2). Not there: look in `<archive>` for that one id only. Never list or read the rest of the archive.

## 1. Sub-command

| Arguments | Do | Detail |
|---|---|---|
| `<id>` | work it: `open` to `doing` to `done` | `references/work.md` |
| `close <id>` | `done` to `closed`, archive, area note, index | `references/close.md` |
| `park <id> ...` | to `blocked` or `deferred` with `reason` and `wake` | `references/park.md` |
| none or other | print the argument hint above and stop | |

Read the detail file before acting, then follow it. **As each step starts, before its first tool call, print `peep step: <name>` on a line of its own; never save them up for the end.** Steps: §0 is `read`; work.md's five sections are `read`, `start`, `build`, `check`, `finish`; close.md and park.md are `read` (their §1) and `finish` (the rest); §3 here is `report`.

## 2. Rules for every sub-command

- File changes by Edit or Write only. Frontmatter stays flat; keys not yours (e.g. `attended`) are kept.
- Never set `closed` without the owner's yes (see `close.md`). Never park without a reason and a wake-up condition.
- The area note: at most one, `kb/<area>.md`, the first `area.<name>` whose prefix matches the paths in play (F§1). Read it before building; rewrite it only on close (F§3). A tweet fold on close may edit a second one.
- After any status change, run the setup's `index` command if it has one.
- Stage files by name, never `git add -A` or `.`. Leave other sessions' uncommitted files alone. Commit as `<id>: <summary>`. Never push unless the brief or the owner allows it; then commit, run `node "${CLAUDE_PLUGIN_ROOT}/bin/check-gate.mjs"` (or `-- <the repo's fast check>`), and push.
- In a hub worktree (AV-213; the folder holds `.peep-worktree.json`): commit on its `peep/<id>` branch and never push or merge; the orchestrator lands it. Linked folders (`data/`, `node_modules/`, `venv/`) are the main checkout's: do not write to them.
- Full check in CI (AV-210): when the repo's `fullCheck` in the hub's `hub.json` is `ci:<workflow>`, "done" rests on CI, never a local suite: after the push, `node "${CLAUDE_PLUGIN_ROOT}/bin/ci-check.mjs" "<workflow>"` must print green for HEAD; red is a failing check, pending leaves the ticket `doing` with the wait under `## Owed before done`, unknown is never green. A local full suite runs only for a repo with no CI gate, and only through the lock with its time cap (20 minutes on the machine lock; `TIMEOUT after N min` is a failing check, not one to rerun).
- Heavy jobs (AV-211): run only the setup's fast, diff-scoped check. A build, full suite, re-ingest or record build is queued, not run: `node "${CLAUDE_PLUGIN_ROOT}/hub/lock.mjs" request <repo> --name <job> --owner <repo>/<id> --report .peep/reports/<id>.md -- <command>`. Name it in the report and move on; the orchestrator (or the Hawk server for data jobs) runs it under the lock and writes the result into that report.
- Decisions without a ruling: take the ticket's recommendation or the obvious default and add one line under `## Decisions taken without a ruling` in the ticket. Ask only about something that cannot be undone, in one batch, each with a recommended answer.

## 3. Report

The final reply is these five lines and nothing else: no recap before or after (detail belongs in the ticket, the answered checks under `## Checks`).

```
peep ticket: <id> <old status> -> <new status>
commit: <short hash, or none>
checks: build <ok|fail|none>, test <ok|fail|none>[; failures: <new/known/other session, named>]
owed: <what is owed, decided without a ruling, or blocking> | none
next: <command> | clear to proceed
```

`next`: `done` gives `/peep:ticket close <id>`; still `doing` gives `/peep:ticket <id>`; parked by work.md gives its next ticket (work.md §1.2); close and park give `/peep:ducks`.

Session ending or context filling up: suggest `/peep:packup`.

## 4. Last step: run count

Per the preamble, just before the `next` line: `Why: one ticket finished beats three half-built.`
