# peep

The Peep This skill pack: one Claude Code plugin, skills invoked as `/peep:<name>`. This folder is both the plugin and its local marketplace (`peep-this`).

## Install

```
claude plugin marketplace add benbullock03-ship-it/peep-this
claude plugin install peep@peep-this
```

The repo root's `.claude-plugin/marketplace.json` lists this folder. Locally, use `marketplace add "<repo>"`, or `"<repo>/plugin"`: the widget's installer registers that bundled copy under the same name. The first Peep skill run on a machine without the widget offers its download once per repo (`references/preamble.md`, Start step 4). The release must carry the installer as `PeepThis-setup.exe` so the `latest/download` link resolves.

Remove: `claude plugin uninstall peep@peep-this`, then `claude plugin marketplace remove peep-this`. Check: `claude plugin validate .` and `claude plugin validate plugin`.

## Private marketplace (AV-177)

`private-marketplace/.claude-plugin/marketplace.json` lists the plugin from a git URL pinned by `sha`, for a private marketplace repo (copy the file to that repo's `.claude-plugin/`). Bump the pin with `git rev-parse HEAD` after a change you want released, edit `sha`, and run `npm run validate`. `HARNESS-REVIEW.md` is the checklist to re-test the hooks and `/goal` on each new model generation.

## Skills and floppy labels

Labels come from `design/skill-pack/FLOPPY-SPEC.md` (owner rulings 2026-11-15) and `design/skill-pack-2/SPEC.md`. Each skill's ticket copies its label into its `SKILL.md` frontmatter. Tweet has a floppy that seats on the plank but no tray cell.

| Skill | Command | Floppy label | Art id | Ticket |
|---|---|---|---|---|
| `ducks` | `/peep:ducks` | Ducks: get your ducks in a row | `ducks` | AV-58 |
| `qt` | `/peep:qt` | Question Time with Peep | `question-time` | AV-59 |
| `ticket` | `/peep:ticket` | Ticket | `ticket` | AV-57 |
| `packup` | `/peep:packup` | Pack Up | `handoff` | AV-60 |
| `shoot` | `/peep:shoot` | Shoot | `shoot` | AV-60 |
| `coderot` | `/peep:coderot` | Coderot | `coderot` | AV-61 |
| `walk` | `/peep:walk` | Walk Through | `walk` | AV-77 |
| `sneak` | `/peep:sneak` | Sneak Peep | `sneak` | AV-85 |
| `goose` | `/peep:goose` | Duck Duck Goose | `goose` | AV-92 |
| `bigpeep` | `/peep:bigpeep` | Big Peep | `bigpeep` | AV-90 |
| `tweet` | `/peep:tweet` | Tweet Tweet | `tweet` | AV-91 |

`hub` (`/peep:hub`, AV-157) runs several repos from one session and has no floppy yet (churn rule). It reads `.peep/hub.json` (example: `hub/hub.config.example.json`). `node plugin/hub/hub.mjs <config>` builds the ticket hub page and `owed.json` (AV-156); `hub/triage.mjs` applies the page's triage marks.

Goose makes report pages under `.peep/graph/`: `/peep:goose` (code map), `/peep:goose health` (hot spots, biggest files, untested areas, stale tickets, pattern cards; it also writes the `candidates.json` the Learned list reads) and `/peep:goose <topic>`. It took over the health and pattern report from Ducks (AV-120).

## Preamble (AV-117)

Every skill cites `references/preamble.md` once and keeps only its own `Why:` line. The preamble reads `.peep/setup.md`, applies `skills.off`, and bumps the run count in `.peep/runs`, showing the Why line while the old count is below 3. With no setup, the skill guesses one from the repo, shows a 5-line read-back, writes it on yes and carries on; Walk is not needed first. Pack Up and Tweet run without a setup.

## Context budget (every pack skill)

- `SKILL.md` under about 80 lines.
- Detail lives in the skill's `references/` and is read only when that step needs it.
- Output is a fixed terse format, defined in the skill; no free-form recaps. It ends on a `next:` line, and each step in the skill's `steps:` frontmatter opens with a `peep step: <name>` line (`references/formats.md` §8), both read by the widget.
- Shared formats (repo setup `.peep/setup.md`, ticket, area note, read-back) are in `references/formats.md`; skills cite its sections instead of restating them.

## Hooks on Windows (AV-170)

`hooks/hooks.json` registers `pre-tool` (one process per tool call: `guard-shell` and `push-guard` on Bash, PowerShell and push-capable MCP tools, `tweet-nudge` on edits), `session-start` (compact), `stop-check` (the repo's `scripts/check.sh`) and `format-edit` (formats the edited file when the repo configures ruff or prettier).

- **Exec form.** Each entry is `"command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/hooks/<name>.mjs"]`, not one shell string. Claude Code starts `node` directly, so Windows paths with spaces or backslashes are never re-parsed by a shell.
- **`CLAUDE_CODE_GIT_BASH_PATH`.** Claude Code on Windows runs the Bash tool, and any hook or `scripts/check.sh`, through Git Bash. If it cannot find it, set `CLAUDE_CODE_GIT_BASH_PATH` to the full path of `bash.exe`, for example `C:\Program Files\Git\bin\bash.exe` (`setx` in PowerShell, then restart Claude Code). Owner step: AV-178.

## Headless and unattended runs (AV-176)

For `claude -p`, scheduled tasks and unwatched hub runs only; attended sessions keep their prompts.

- `permissions.denyInsteadOfPrompting: true` (in the project's or the script's settings): a tool call that would prompt is denied, so the run reports the blocked step instead of hanging on a prompt nobody sees.
- `--permission-prompts none` on the `claude -p` command line: the same, per run.
- `CLAUDE_CODE_RETRY_WATCHDOG`: set in the launching script's environment so a request stuck retrying is cut off and the run ends with a report. Its value and defaults are in the Claude Code docs for your version; check them before relying on it (`HARNESS-REVIEW.md`).

These are documented here, not applied: the user-level `~/.claude/settings.json` is the owner's (AV-178 step 5).

## Caps for unattended runs (AV-174)

Caps are for unattended or headless runs only (`claude -p`, a scheduled task, a hub run nobody is watching): `--max-turns <n>` and a goal timeout, so a stuck run ends and reports. Attended sessions get no cap. Never put them in a brief; they belong in the launching command: a scheduled task's script, or the hub's go-all spawn line, which wraps `claude -p --max-turns <caps.maxTurns>` in `timeout <caps.minutes>m` (AV-225).

## Push guard

A push of HEAD to main or master passes silently when `.peep/check-gate.json` or `.peep/stop-check.json` holds a green check for HEAD and no tracked file outside `.peep/` has changed (AV-197, AV-205); otherwise it is denied with the fix. Write the gate stamp with `node "${CLAUDE_PLUGIN_ROOT}/bin/check-gate.mjs"` (runs `scripts/check.sh`, or `-- <the repo's fast check>`, through the machine-wide heavy-job lock), so commit, check-gate, push works in one turn and from a session in another repo. Generated files that may stay dirty go in the setup key `gate.ignore` (comma-separated paths, e.g. `Tickets.md`). The guard asks only where an agent cannot put things right and the action is hard to undo (AV-207): forced, deleting and bulk pushes, and merges by hand (`gh pr merge` without `--auto`, merges through `gh api`). A missing or stale stamp is a deny that names the command to fix it, never an ask. In headless runs (`CLAUDE_CODE_ENTRYPOINT` is `sdk-*`, as in `claude -p`) an ask becomes a deny naming the exact command, and the guard appends it to `<repo>/.peep/asks.jsonl`, which the hub files as an `owed: you` step. Pushes of other branches pass. Release pushes (`release*`, `explained-release`) and release or `push_data` scripts pass when `.peep/release-gate.json` is green for HEAD: write it with `node "${CLAUDE_PLUGIN_ROOT}/bin/release-gate.mjs" -- <the repo's release dry run>`; without it they are blocked. `gh release create|edit|upload` and deploys (`wrangler deploy|publish`, `fly deploy`) take the same release-gate route (AV-208, the owner's 20 Dec rule); `gh release delete` asks. A repo whose setup says `release: owner` keeps its releases and deploys for the owner: they ask even on a green gate. MCP tools that push, merge or deploy are always denied. It runs on Bash, PowerShell and MCP tools whose name contains push, merge or deploy. `~/.peep/push-guard.off` switches it off.

## Time limits (AV-220)

Every check runs under a limit from `hub/time-limits.json` (seconds: `stop` 60, `fast` 300, `ci` 600, `live` 900, `poll` 3600). Only the owner edits that file, and the helper refuses `--limit`. A repo wraps its check as `node "${CLAUDE_PLUGIN_ROOT}/bin/time-limit.mjs" <tier> [--repo <dir>] -- <check command>` (pollmapuk 113, datamapuk S-339 and S-345, datamap.cymru W-127, Siambr T-93, Hawk HK-75). It runs the command, appends `{tier, tests, seconds, at}` to `<repo>/.peep/check-times.jsonl` and exits non-zero over the limit with one line plus the 10 slowest tests the output shows (run pytest with `--durations=10`, vitest with `--reporter=verbose`). It measures only: nothing is skipped or sampled. `check-gate.mjs` already does this for the `fast` tier, timing the command and not the wait for the lock, and an overrun writes `ok: false` to the gate stamp. A release prints `live: commit <ISO> gate <ISO> live <ISO>`; the hub reads those lines and `check-times.jsonl` into per-repo speed numbers (`hub/speed.mjs`) that turn red over their limit or when the fast check grew 20 % in a week.

## Shell guard

`guard-shell` refuses `sed -i`, `perl -pi`, `awk -i inplace`, inline python/node file writes and shell writes (redirects, `tee`, `Set-Content`, `Add-Content`, `Out-File`) outside the system temp folder, a `Temp\claude` scratchpad, `/tmp` and any `logs/` folder, plus `git restore` and `git checkout -- / .` that discard work. Each refusal names the allowed route.

## Stop check

`stop-check` runs the repo's `scripts/check.sh` when Claude stops, through the machine-wide heavy-job lock (`hub/lock.mjs` in `PEEP_LOCK_HOME`, else the user's home), so stops in several repos queue instead of running together; no script, no check. The lock records its holder and start (`.peep/checks.lock`, shown on the hub page), waits while free memory is under `lock.floor` GB (setup key, default 3) and clears a lock held over 120 minutes. Setup key `stopCheck: off` skips the hook's check and `stopCheck: <seconds>` sets its wait (at most 170); a green `check-gate` stamp for HEAD also skips it, and a check with no result in time says so and points at `check-gate`. A failure exits 2 with the output tail, so Claude carries on; after 3 failed tries in a session it lets Claude stop with a warning. A run is skipped when HEAD and `git status --porcelain` (outside `.peep/`) match the last green run. State is in `.peep/stop-check.json`.

## Goals (AV-166)

`/peep:ticket` and the little-peep brief set `/goal <the ticket's "Done when">`, so the session keeps going until it is met. To have Claude Code check in on a long goal every 10 minutes, set `CLAUDE_CODE_GOAL_CHECKIN_MINUTES=10` in the environment (owner step, AV-178).
