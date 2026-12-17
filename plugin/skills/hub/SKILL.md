---
name: hub
description: "Hub: run several repos from one session. Report project status, work a day's tasks, start named tickets with one agent per repo, triage open tickets, and open the ticket hub page. Use when the user runs /peep:hub, /peep:hub run, /peep:hub go <ids or project>, /peep:hub triage apply <id>=do|park|drop ..., or asks for the status of all projects."
disable-model-invocation: true
argument-hint: "[status] | owed | go-all [--dry] | run [today|tomorrow|<date>] | go <project or ticket ids> | triage apply <id>=do|park|drop ..."
steps: [config, report, spawn, close]
---

# /peep:hub

The session you run it from holds only config; each repo's work is done by an agent in that repo. "F§1" cites `${CLAUDE_PLUGIN_ROOT}/references/formats.md`. Runs without a repo setup (no self-setup). **As each step starts, before its first tool call, print `peep step: <name>` on a line of its own.** Steps: reading config is `config`; status or the ticket hub is `report`; briefing agents is `spawn`; the close-out is `close`. `triage apply` has `config` only.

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
3. Step `spawn`. One general-purpose agent per repo on `model: sonnet`, all repos in parallel, in the background. Tickets in one repo run in series inside that repo's agent; never two agents in one repo. Start at most `maxConcurrent` agents; list the rest in `hub-run.json` with state `queued` and start each, in order, when a running one reports. Size the run to the slot (weekday: `slots.weekday`; Saturday: `slots.saturday`); a bigger ask from the owner overrides it.
4. Write `<home>/.peep/hub-run.json` with Write: `{ "agents": [{ "repo": "<name>", "ticket": "<id>", "state": "working", "lastCommit": "" }] }`. State is `queued`, `working`, `done`, `red` or `needs you`. Update it (Write) as each agent reports, with its last commit hash; the ticket hub and the widget read it.
5. Each brief holds:
   - The repo path, its tickets folder and the ticket ids in order.
   - "To update the INDEX run `<indexCmd>`" (`hand`: edit the row by hand; none: no INDEX).
   - "Read the repo's CLAUDE.md, then follow `/peep:ticket <id>` for each ticket (and `/peep:shoot` for any UI change, `/peep:packup` for its handoff): read it and its dependencies, build, run `<fastCheck>` after each ticket (a red fast check stops that ticket), set status, update the INDEX, one commit per ticket with only its hunks. Check branch and `git status` first: another session's uncommitted work is never staged."
   - "On a clash (a file another session is changing, an uncommitted hunk that is not yours, a worktree in use), read the repo's `.peep/tweets.md` and post per the `peep:tweet` skill with your ticket id as handle, then carry on with what does not depend on it. Do not stop for the orchestrator to relay."
   - "No push, deploy, release or secret handling. Never ask the owner to paste a secret into chat. If a step needs the owner, stop there: write or update a ticket in the repo with `owed: you` in its frontmatter holding the exact command for them to run with `!` (the ticket hub's "Owed to you" is the one list), and name its id in your report."
   - Private projects: "Nothing from this repo goes to any outside service, artifact, web tool or task app beyond a task title and ticket id. Tweets stay in this repo's `.peep/tweets.md` and hold ticket ids and file paths only, no content."
   - "Run the full suite through the repo's own lock: `node \"${CLAUDE_PLUGIN_ROOT}/hub/lock.mjs\" run <repo> --owner <ticket id> -- <fullCheck>`. It waits only for another run in this repo (`<repo>/.peep/checks.lock`, cleared when its pid is dead); agents in other repos never wait on you. No machine-wide lock."
   - "Checks print a few lines and one ERROR line, full output to a log file (`.peep/logs/`); read the log only on a failure."
   - "Keep a `## Progress` section in each ticket current. A bug fix goes red then green: failing test first."
   - "Report under 15 lines: ticket, status, commit hash, checks run and result with the command and its decisive line (and screenshot paths for UI), owner steps left. Write it to `<home>/Runs/agents/<repo>.md` with Write before you hand back, then hand back the same text. Its first line is exactly `<ticket> | <status> | <time> | <last line>` (time as `YYYY-MM-DD HH:MM`, last line = the decisive result in one line); the vault's ticket page reads that line." Private projects: the file holds ids, status and hashes only.
6. One watcher per background job: a single timer or poll for the whole run, never one per agent and never a loop that starts another while one is alive. Kill it (TaskStop) as soon as its job ends or the run closes out; at close-out list any watcher still running and stop it.
7. While agents run, tell the owner their Owner steps. When one is done, resume the waiting agent with SendMessage; never start a new one. Keep the owner informed from facts: an agent quiet for a while gets a SendMessage for a short status; a watched CI run is read live (`gh run view`) before anything is said; never describe progress you have not asked about or seen. A report that says checks were not rerun, ran before its last fixes, or are red but "not mine": reply at once asking for the rerun and a per-leg split (caused by this run vs already failing).

## 3. Close out (step `close`)

After every agent has reported. An agent whose hand-back never arrived is read from `<home>/Runs/agents/<repo>.md` instead; no file either means it failed, so say so.

1. Run each touched repo's `fullCheck` once, report it as a per-leg split (caused by this run vs already failing), and only then ask about a push. Never push without a yes.
2. Results table: task, done / blocked / owner step left, commit, check result. State a failed check plainly with its decisive line. Below it, `Tweets this run:` one line per tweet in each touched repo's `.peep/tweets.md` whose ticket is one of the run's ids (`<repo> <n> <kind> <ticket> <status>`), or `none`. Private projects: count and ids only.
3. Task app: complete only tasks that are done and verified. Title format `<Project>: <issue>`; details only the prompt to run (`/peep:hub go <id>`), plus any owner command above it.
4. When `hub.json` has `vault` (the owner's second brain): move finished cards to the done lane in `vault.canvas` with Edit; add decisions and open threads to the matching `vault.distilled` note (`<project>` filled in) and bump its `updated`; run `vault.refresh` from the vault folder; write `<vault.runs>/YYYY-MM-DD HHMM <short summary>.md` with Write (frontmatter `date`, `projects: ["[[Name]]"]`, `tickets`, `minutes`; one `## <project>` section per repo: ticket, status, commit hash, checks and result, owner steps left; a final `## Handoff` section holding the handoff of step 6; private projects: ids, status and hashes only).
5. Clear the run file: write `{ "agents": [] }` to `<home>/.peep/hub-run.json`. Regenerate the ticket hub.
6. End with a handoff under 25 lines (`/peep:packup`).

## 5. go-all (also `/peep:hub` with no arguments when `auto` is true)

One whole sitting, start to finish, with no further input. Run from the vault. Steps `config`, `report`, `spawn`, `close` as above; ask nothing except an irreversible decision.

1. Config (section 0), then status (section 1): regenerate the ticket page (section 7) and print the table, without asking what to start.
2. Pick: the page's picks for today's slot (`slots.weekday` Monday to Friday, `slots.saturday` on Saturday; Sunday: weekday), skipping repos that are busy in `hub-run.json`, `triage: park|drop`, owed-to-you tickets and tickets whose dependencies are not done. A pick that lacks any of the five answers (`/peep:ticket` refuses it) gets them filled in first: from its "Done when" and checks, the repo's fast check, the files it names, the owner-step rule and the owner as signer, each recorded in the ticket as taken without a ruling. Print the picks, then go. Nothing ready: say so, list what is owed to the owner, and stop at the handoff.
3. Dispatch per section 2 steps 3 and 4: at most `maxConcurrent` repo agents, the rest `queued`, each started as one reports. Each brief is section 2 step 5 plus `caps`: "Stop and report if you pass `<maxTurns>` turns or `<minutes>` minutes." Agents follow `/peep:ticket` (red then green, `## Progress`, evidence, quiet checks, `/code-review` then `/simplify` before the commit) and write `<home>/Runs/agents/<repo>.md` first line `<ticket> | <status> | <time> | <last line>`.
4. An agent that stops at an owner step writes a ticket with `owed: you` and the exact command; it does not wait. Never ask the owner to paste a secret. Welsh Labour Strategy sends nothing outside the machine; no push or deploy beyond what the push guard allows.
5. Close out (section 3), reading `Runs/agents/<repo>.md` for any missing hand-back: results table, task app (complete only verified done; new items as `<Project>: <issue>` with `/peep:hub go <id>`), the `vault` steps, the Runs note, the cleared run file, a handoff of at most 25 lines. Then section 6 when the sitting is in its last 15 minutes.

**All mode** (`auto: true` in `hub.json`, or `go-all all`; `go-all slot` keeps the slot sizes): the slot limits are ignored and steps 2, 3 and 5 become one loop.
- Work list: every ready ticket in every project, in priority order (from the ticket page's model). Skipped and listed, never waited on: tickets owed to the owner, tickets blocked by one, `triage: park|drop`, and tickets `doing` in another session.
- Dispatch up to `maxConcurrent` repo agents; the rest of the repos queue. Each agent keeps the `caps` and moves to its repo's next ready ticket within the same agent. When it reports, close out its results at once (its row in the results table, `hub-run.json`, the ticket page via `page --no-gh`, section 7) and start the next queued repo; when a repo gains a newly unblocked ticket, queue it again. Stop when no ready ticket is left.
- Close out once, at the end (section 3), with the handoff written as a `## Handoff` section in the Runs note (at most 25 lines); the vault's SessionStart hook reads that section. An agent that hits its cap writes its report and stops; its next ticket goes back on the list for a fresh agent.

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
