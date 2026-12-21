---
name: hub
description: "Hub: run several repos from one session. Report project status, work a day's tasks, start named tickets with one agent per repo, triage open tickets, and open the ticket hub page. Use when the user runs /peep:hub, /peep:hub run, /peep:hub go <ids or project>, /peep:hub triage apply <id>=do|park|drop ..., or asks for the status of all projects."
disable-model-invocation: true
argument-hint: "[status] | owed | go-all [--dry] | run [today|tomorrow|<date>] | go <project or ticket ids> | triage apply <id>=do|park|drop ..."
steps: [config, report, spawn, close]
---

# /peep:hub

The session you run it from holds only config; each repo's work is done by a background `claude -p` session started in that repo. "F§1" cites `${CLAUDE_PLUGIN_ROOT}/references/formats.md`. Runs without a repo setup (no self-setup). **As each step starts, before its first tool call, print `peep step: <name>` on a line of its own.** Steps: reading config is `config`; status or the ticket hub is `report`; briefing agents is `spawn`; the close-out is `close`. `triage apply` has `config` only.

## 0. Config (step `config`)

1. Read `.peep/hub.json` in the current folder. Missing: reply `peep hub: no .peep/hub.json here.` and stop. Shape, with an example in `${CLAUDE_PLUGIN_ROOT}/hub/hub.config.example.json`:
   - Relative paths resolve against the folder holding `hub.json`.
   - `out`: where the ticket hub page goes; `home`: folder holding `.peep/hub-run.json`.
   - `auto`: true makes `/peep:hub` with no arguments run `go-all`, and `go-all` runs in all mode (section 5).
   - `caps`: `{ "maxTurns": 150, "minutes": 90 }`, the defaults, given to every agent in an unattended run (`go-all`); attended `go` runs get none.
   - `overnight`: `{ "enabled": true, "until": "22:30" }`, section 6.
   - `vault`: `{ "canvas", "distilled", "refresh", "runs" }`, the second brain's close-out targets (section 3, step 4).
   - `maxConcurrent`: most repo agents running at once, default 3.
   - `slots`: `weekday` (`repos`, `tickets`) and `saturday`, read as numbers; defaults 1 repo and 2 tickets, 3 repos. The owner's vault uses weekday 3 repos, Saturday 9.
   - per project: `name`, `repo`, `tickets` (folder, default `tickets`), `priority`, `status` (`live`, `building`), `private`, `indexCmd` (`hand` or none = no command), `fastCheck`, `fullCheck`.
   - `ticktick`: `{ "title": "<Project>: <issue>", "details": "only the /peep:hub prompt" }`, and `rules`: extra lines for named repos.
2. Projects with `private: true` never leave the machine: their tickets go to no outside service, artifact, web tool or task app beyond a task title and ticket id, and their report rows hold id, status and commit hash only.

## 1. status (default)

No agents; cheap reads. Step `report`.

1. Regenerate the ticket hub (section 7): `node "${CLAUDE_PLUGIN_ROOT}/hub/hub.mjs" page`.
2. Per project in priority order: branch and dirty count (`git -C <repo> status --short`, `rev-parse --abbrev-ref HEAD`), last commit, open and next ready ticket from the generated model. Report one table, then Needs you (owed to you, oldest first; the page lists them), then Drift (dirty trees, repo missing).
3. Suggested next: 3 ready picks, the page's Next up for today's slot. Then ask what to start.

## 2. run [day] and go <project or ids>

1. `run`: gather that day's undone tasks from the task app named in `ticktick` (default today). Sort each Agent (repo work with a ticket), Owner (needs a passphrase, token, dashboard or phone: list exact steps in time order), Blocked. Show one short table, then carry on unless something is irreversible. `go` with no project or ids is `go-all` in all mode (section 5): every ready ticket in every repo, resuming the last Runs note's `## Handoff` first. `go`: a project name means its next ready ticket; a ticket id is found by globbing `<ID>-*.md` under each project's tickets folder; ids run in the order given.
2. **Before spawning** (step `report`): regenerate the ticket hub as in 1.1 and open it in the browser (`start "" "<out>"` on Windows, `open` on macOS). Then ask in chat which tickets to run, the next ready ones recommended first. Skip this ask when the ids were named.
3. Step `spawn`. One session per repo, so the repo's own CLAUDE.md, skills, settings and Stop check apply; never do repo work in an in-vault subagent. Write the brief (step 5) to `<home>/.peep/briefs/<repo>.md` with Write, then run `cd "<repo>" && claude -p --permission-mode auto --output-format json < "<home>/.peep/briefs/<repo>.md"` with Bash `run_in_background`. Tickets in one repo run in series inside its session; never two sessions in one repo. Run at most `maxConcurrent` (3) at once; list the rest in `hub-run.json` with state `queued` and start each, in order, when a running one ends. At most one heavy job (fast or full check, build) runs on the machine, through the hub lock in step 5. Size the run to the slot (weekday: `slots.weekday`; Saturday: `slots.saturday`); a bigger ask from the owner overrides it.
4. Write `<home>/.peep/hub-run.json` with Write: `{ "agents": [{ "repo": "<name>", "ticket": "<id>", "state": "working", "lastCommit": "", "started": "<ISO time>" }] }`. State is `queued`, `working`, `done`, `red` or `needs you`. Update it (Write) as each agent reports, with its last commit hash; the ticket hub and the widget read it.
5. Each brief holds:
   - The repo path, its tickets folder and the ticket ids in order.
   - "To update the INDEX run `<indexCmd>`" (`hand`: edit the row by hand; none: no INDEX).
   - "Follow `/peep:ticket <id>` for each ticket (`/peep:shoot` for any UI change, `/peep:packup` for its handoff). Check branch and `git status` first: another session's uncommitted work is never staged. One commit per ticket with only its hunks."
   - "Done means `scripts/check.sh` passes and its output is in your report. Check files (`scripts/check.sh`, `.claude/hooks/`) are off limits. To push to main: commit, run `node \"<plugin root>/bin/check-gate.mjs\" -- <fastCheck>` (it takes the heavy-job lock itself), then push. Release or deploy on your own once the fast check and the release dry run are green: run `node \"<plugin root>/bin/release-gate.mjs\" -- <the release dry run>`, then the release or deploy (the guard lets it through on that stamp), then the post-release smoke check, and log a one-command rollback. Forced, deleting and bulk pushes, merges by hand, publisher revisions and repos whose setup says `release: owner` wait for the owner. When something blocks you, stop and say what, rather than work around it."
   - "On a clash (a file another session is changing, an uncommitted hunk that is not yours, a worktree in use), read the repo's `.peep/tweets.md` and post per the `peep:tweet` skill with your ticket id as handle, then carry on with what does not depend on it."
   - "Never ask the owner to paste a secret into chat. If a step needs the owner, write or update a ticket with `owed: you` in its frontmatter holding the exact command for them to run with `!` (the ticket hub's "Owed to you" is the one list), and name its id in your report."
   - Private projects: "Nothing from this repo goes to any outside service, artifact, web tool or task app beyond a task title and ticket id. Tweets stay in this repo's `.peep/tweets.md` and hold ticket ids and file paths only, no content."
   - "Run `<fullCheck>` and builds through the hub lock: `node \"<plugin root>/hub/lock.mjs\" run \"<lock home>\" --owner <repo>/<ticket id> --cwd \"<repo>\" -- <command>`, so only one heavy job runs on the machine." Write the plugin root out in full; `<lock home>` is `PEEP_LOCK_HOME`, else the user's home folder, the same lock the Stop hook and `check-gate` take. The lock waits while free memory is under 3 GB (`--floor <GB>`, setup key `lock.floor`) and the hub page shows its holder.
   - "Checks print a few lines and one ERROR line, full output to a log file (`.peep/logs/`); read the log only on a failure."
   - "Keep a `## Progress` section in each ticket current. A bug fix goes red then green: failing test first."
   - "Report under 15 lines: ticket, status, commit hash, the tail of `scripts/check.sh` and any other check with its command and decisive line (screenshot paths for UI), owner steps left. Write it to `.peep/reports/<ticket id>.md` with Write, then end with the same text. Its first line is exactly `<ticket> | <status> | <time> | <last line>` (time as `YYYY-MM-DD HH:MM`, last line = the decisive result in one line)." Private projects: ids, status and hashes only.
6. One watcher per background job: the session's own exit notice is the watcher; add no timer or poll per session, and never a loop that starts another while one is alive. At close-out stop (TaskStop) any watcher still running.
   Supervisor pass (AV-208): at each session's exit and every 25 minutes while any session runs (one wake-up for the whole run, never one per agent), run `node "${CLAUDE_PLUGIN_ROOT}/hub/hub.mjs" supervise`. It lists stuck workers (working, report unchanged 25 minutes), red ones and silent ones (working, no report after 25 minutes; give each agent a `started` time in `hub-run.json`), and says `notify: yes` at most once per run. Only then send the run's one notification (the task app per `ticktick`, or a Remote Control push) naming every finding; never one per agent. Resume a stuck or silent session as in step 7.
7. When a session ends, copy its report (the JSON `result`, else `<repo>/.peep/reports/<id>.md`) to `<home>/Runs/agents/<repo>.md` with Write; the vault's ticket page reads its first line. A report without `scripts/check.sh` output, or one whose checks were not rerun, ran before its last fixes, or are red but "not mine", goes back: resume that session (`cd "<repo>" && claude -p --resume <session_id> --permission-mode auto --output-format json "<what is missing>"`, in the background) asking for the rerun and a per-leg split (caused by this run vs already failing). Owner steps done: resume the waiting session the same way; never start a new one. Then read `<repo>/.peep/asks.jsonl`: each line is an ask the push guard could not put to anyone in the headless run and turned into a deny (`reason`, exact `command`); file each in the ticket in hand (else a new ticket) with `owed: you` and a step line `- [ ] <reason> | run: \`<command>\` | as: owner`, then empty the file with Write. Report progress from facts only: a session's report file, its `.peep/logs/`, or a CI run read live (`gh run view`).

## 3. Close out (step `close`)

After every session has ended. An agent whose hand-back never arrived is read from `<repo>/.peep/reports/<id>.md`, then `<home>/Runs/agents/<repo>.md`; neither means it failed, so say so.

1. Run each touched repo's `fullCheck` once through the hub lock and report it as a per-leg split (caused by this run vs already failing). A repo whose fast check is green may be pushed to main (after `check-gate`); a release or deploy goes ahead once its release-gate stamp is green for HEAD, followed by the smoke check and a logged rollback (owner's 20 Dec rule). Publisher revisions, `release: owner` repos and anything whose gate fails wait for the owner. Run `node "${CLAUDE_PLUGIN_ROOT}/hub/hub.mjs" supervise --close`; if it says `notify: yes`, send the run's one notification now.
2. Results table: task, done / blocked / owner step left, commit, check result. State a failed check plainly with its decisive line. Below it, `Tweets this run:` one line per tweet in each touched repo's `.peep/tweets.md` whose ticket is one of the run's ids (`<repo> <n> <kind> <ticket> <status>`), or `none`. Private projects: count and ids only.
3. Task app: complete only tasks that are done and verified. Title format `<Project>: <issue>`; details only the prompt to run (`/peep:hub go <id>`), plus any owner command above it.
4. When `hub.json` has `vault` (the owner's second brain): move finished cards to the done lane in `vault.canvas` with Edit; add decisions and open threads to the matching `vault.distilled` note (`<project>` filled in) and bump its `updated`; run `vault.refresh` from the vault folder; write `<vault.runs>/YYYY-MM-DD HHMM <short summary>.md` with Write (frontmatter `date`, `projects: ["[[Name]]"]`, `tickets`, `minutes`; one `## <project>` section per repo: ticket, status, commit hash, checks and result, owner steps left; a final `## Handoff` section holding the handoff of step 6; private projects: ids, status and hashes only).
5. Clear the run file: write `{ "agents": [] }` to `<home>/.peep/hub-run.json`. Regenerate the ticket hub.
6. End with a handoff under 25 lines (`/peep:packup`).

## 5. go-all (also `/peep:hub` with no arguments when `auto` is true)

One whole sitting, start to finish, with no further input. Run from the vault. Steps `config`, `report`, `spawn`, `close` as above; ask nothing except an irreversible decision.

1. Config (section 0), then status (section 1): regenerate the ticket page (section 7) and print the table, without asking what to start.
2. Pick: the page's picks for today's slot (`slots.weekday` Monday to Friday, `slots.saturday` on Saturday; Sunday: weekday), skipping repos that are busy in `hub-run.json`, `triage: park|drop`, owed-to-you tickets and tickets whose dependencies are not done. A pick that lacks any of the five answers (`/peep:ticket` refuses it) gets them filled in first: from its "Done when" and checks, the repo's fast check, the files it names, the owner-step rule and the owner as signer, each recorded in the ticket as taken without a ruling. Print the picks, then go. Nothing ready: say so, list what is owed to the owner, and stop at the handoff.
3. Dispatch per section 2 steps 3 and 4: at most `maxConcurrent` repo sessions, the rest `queued`, each started as one ends. Each brief is section 2 step 5 plus `caps`: "Stop and report if you pass `<maxTurns>` turns or `<minutes>` minutes." Sessions follow `/peep:ticket` (red then green, `## Progress`, evidence, quiet checks, `/code-review` then `/simplify` before the commit); the hub copies each report to `<home>/Runs/agents/<repo>.md`, first line `<ticket> | <status> | <time> | <last line>`.
4. A session that stops at an owner step writes a ticket with `owed: you` and the exact command; it does not wait. Never ask the owner to paste a secret.
5. Close out (section 3), reading `Runs/agents/<repo>.md` for any missing hand-back: results table, task app (complete only verified done; new items as `<Project>: <issue>` with `/peep:hub go <id>`), the `vault` steps, the Runs note, the cleared run file, a handoff of at most 25 lines. Then section 6 when the sitting is in its last 15 minutes.

**All mode** (`auto: true` in `hub.json`, or `go-all all`; `go-all slot` keeps the slot sizes): the slot limits are ignored and steps 2, 3 and 5 become one loop.
- Work list: every ready ticket in every project, in priority order (from the ticket page's model). Skipped and listed, never waited on: tickets owed to the owner, tickets blocked by one, `triage: park|drop`, and tickets `doing` in another session.
- Dispatch up to `maxConcurrent` repo sessions; the rest of the repos queue. Each session keeps the `caps` and moves to its repo's next ready ticket within the same session. When it ends, close out its results at once (its row in the results table, `hub-run.json`, the ticket page via `page --no-gh`, section 7) and start the next queued repo; when a repo gains a newly unblocked ticket, queue it again. Stop when no ready ticket is left.
- Close out once, at the end (section 3), with the handoff written as a `## Handoff` section in the Runs note (at most 25 lines); the vault's SessionStart hook reads that section. A session that hits its cap writes its report and stops; its next ticket goes back on the list for a fresh session.

## 6. Overnight (the tail of `go-all`)

In the last 15 minutes of a sitting, hand the idle capacity to report-only agents. The sitting ends at `go-all until HH:MM`, else `overnight.until` in `hub.json` (default 22:30). Skip this section when `overnight.enabled` is false or nothing is left to read.

1. After the work agents have reported and close-out step 4 is done (so the vault is written), start at most `maxConcurrent` agents, one per repo that has open tickets, `model: sonnet`, in the background, each with the `caps` of section 0 (`maxTurns` halved).
2. Each agent does one of: triage (read the repo's open tickets and, for each, propose `do`, `park` or `drop` with a one-line reason), or research (answer the open question a ticket names under `## Decide`, from primary sources, with links). Nothing else.
3. The brief says: "Report only. Use Edit or Write for exactly one file, `<home>/Runs/overnight/<repo>.md`; no other file, no git write, no push, no install, no task app. First line `<repo> | <status> | <time> | <last line>`, then at most 30 lines of proposals, one per line, each starting `triage <id> do|park|drop:` or `research <id>:`." Private projects: ids and marks only, no reasons or content.
4. Do not wait for them: write `<home>/.peep/hub-run.json` entries with state `working` and the handoff line `overnight: <n> report-only agents running, reports in <home>/Runs/overnight/`. The vault's morning brief (`_tools/morning_brief.py`) reads those files; nothing here applies a proposal. `triage apply` stays the owner's.

## 7. Page command

`node "${CLAUDE_PLUGIN_ROOT}/hub/hub.mjs" page [config]` regenerates the ticket page (and `owed.json` and the page's `.stamp.js`, which makes an open page reload). The config is the argument, else `PEEP_HUB_JSON`, else `.peep/hub.json`. `--no-gh` skips the `gh` calls for PRs and branch protection (about 30 s for nine repos) and is the form for hooks and the vault refresh. `go-all` runs the full form at the start and at close-out, and `--no-gh` after each agent finishes.

`node "${CLAUDE_PLUGIN_ROOT}/hub/hub.mjs" plan [config] [--all|--slot]` prints the go-all work list from the same data: the repos that start now (up to `maxConcurrent`) and the queued ones with their ready tickets in priority order, with in-progress tickets that no live agent holds listed first as `resume` (live means a live-pid `.peep/checks.lock`, a `Runs/agents/<repo>.md` line under 30 minutes old, or a working agent in `hub-run.json`), then what is skipped and why (owed to the owner, blocked by an owner step, `doing` with a live agent, parked or dropped, repo already running), tickets that come later, and tickets still missing the five answers. All mode when `auto` is true or `--all`; `--slot` sizes it to the weekday slot. Private repos show ids only.

`/peep:hub go-all --dry` runs exactly that command and prints its output as the whole reply: nothing is dispatched, nothing is written, no page is regenerated.

## 8. owed (the owner-steps walk-through)

Owner steps are ticket lines, parsed by the page and this section: `- [ ] <what> | open: <url> | run: \`<cmd>\` | as: owner|claude | check: \`<cmd>\``. `as: claude` is a step Claude may run after the owner's one yes for the batch (CLI installs, a `gh api` call the owner approved, opening apps); `as: owner` needs the owner's own terminal (elevated shell, interactive login, passphrase). `check` verifies the step. Any ticket with an unchecked step line is owed: it shows under Owed to you. A ticket is skipped by `go-all` as owed only when all its remaining work is owner steps; if Claude work is left (unchecked boxes that are not step lines), it stays resumable and the agent stops at the step lines.

`/peep:hub owed`:
1. `node "${CLAUDE_PLUGIN_ROOT}/hub/hub.mjs" owed [--json]` lists every unchecked step across the `hub.json` projects, numbered and grouped by place: GitHub, Cloudflare, Obsidian, Windows, Accounts.
2. Open every `open:` URL at once in browser tabs (`Start-Process <url>` per URL).
3. Ask ONE AskUserQuestion to approve the batch of `as: claude` steps, then run them.
4. Print the `as: owner` steps numbered, each as `! <run>` ready to paste.
5. Run each step's `check`, tick the verified ones in their tickets with Edit (one commit per repo), and set a ticket's status to done when all its steps and boxes are ticked.
6. Never print or ask for a secret value: a step that sets a secret pipes from the clipboard or uses an interactive prompt the owner runs. Welsh Labour Strategy: step titles only, never urls or commands.

## 4. triage apply <id>=do|park|drop ...

The ticket hub page copies this line; the page never writes files. Step `config` only.

1. Run `node ${CLAUDE_PLUGIN_ROOT}/hub/triage.mjs .peep/hub.json <the pairs>`. It writes `triage:` into each ticket's frontmatter; park also sets status `deferred` and `reason: Parked by the owner, <date>`; drop sets `withdrawn` and moves the ticket to the repo's `archive/` when it has one. Do leaves it open. Skipped pairs print to stderr; report them.
2. For each repo touched: run its `indexCmd` (`hand`: edit the INDEX row), then one commit `hub: triage <n> marks` staging only those ticket files and the index. Never `git add -A`.
3. Regenerate the ticket hub.

Fixed output as plain lines (no code fence), nothing before the header:

```
peep hub: triage applied <n> (do <a>, park <b>, drop <c>)
<id> <mark>      one line per applied ticket
skipped: <pair>: <why>      only when something was skipped
next: /peep:hub go <do ids in the order given>
```

With no `do` marks the last line is `next: clear to proceed`. A private project's ticket line holds id and mark only.
