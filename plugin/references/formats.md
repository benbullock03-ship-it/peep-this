# Pack formats

The eight formats every Peep skill reads or writes. Cite the section; do not restate it. Examples are in `examples/`.

All frontmatter is flat: one `key: value` per line, no nesting, no multi-line values. Lists are `[a, b]` or comma-separated. A missing key takes its default.

## 1. Repo setup: `.peep/setup.md`

At the repo root. The first Peep skill to run writes it after a 5-line read-back (`preamble.md`, self-setup); Walk (`/peep:walk`) customises it; the owner may hand-edit it. Every Peep skill reads it instead of guessing. The `.peep/` folder also holds `handoff.md`, Pack Up's note (AV-60).

| Key | Meaning | Default |
|---|---|---|
| `prefix` | Ticket id prefix, e.g. `AV` | none; self-setup guesses it |
| `tickets` | Tickets folder, relative to the repo root | `tickets/` |
| `archive` | Where `closed` tickets move | `<tickets>archive/` |
| `index` | Command that regenerates a ticket index after a status change | none (skip) |
| `build` | Build or type-check command | none |
| `test` | Test command; a failure makes the peep worried | none |
| `dev` | Command that starts the dev server, for Shoot | none |
| `url` | Dev URL Shoot opens | none (no Shoot) |
| `themes` | Themes Shoot covers | `light, dark` |
| `widths` | Viewport widths in px Shoot covers | `375, 1280` |
| `area.<name>` | One area: comma-separated path prefixes | none |
| `qt.round` | Questions per Question Time round, 2 to 4 | `4` |
| `packup.questions` | `ask` (ask when the next step is unclear) or `never` (write straight away) | `ask` |
| `shoot.widths` | Widths Shoot covers; wins over `widths` | `widths` |
| `stale.days` | Days a `doing` ticket's file may sit unchanged before Ducks lists it first and the peep worries | `3` |
| `skills.off` | Pack skills to switch off, comma-separated names (`coderot, sneak`) | none |
| `gate.ignore` | Generated tracked files that may be dirty when the push guard reads a `check-gate` stamp, comma-separated paths | none |
| `release` | `owner` keeps this repo's releases and deploys for the owner even on a green release gate | none |
| `lock.floor` | Free memory in GB under which the heavy-job lock waits before starting a job | `3` |
| `stopCheck` | `off` (the Stop hook skips its check; use `check-gate`) or the seconds the hook waits, at most 170 | `170` |

- `skills.off`, self-setup and the run count: `preamble.md`.
- `tickets` is read by the widget backend too: keep it on its own line, value only, trailing `/`.
- Area names are lowercase words or hyphens; the name is also the area note's filename. A file belongs to the first area whose prefix matches.
- The body below the frontmatter is free notes for humans; skills ignore it.

### Run counts: `.peep/runs`

Flat `skill: n` lines, one per skill (`ducks: 2`), per machine. A `<skill>.<key>: <value>` line holds that skill's own small state (`ducks.reel: 2026-11-16`) and is not a count; `widget.offer: <date>` records the preamble's one-time widget offer. Created by the first skill that runs. Not committed: if `.gitignore` lacks `.peep/runs`, say so rather than editing it. Each skill's `Why:` line is tied to one of three habits (think before code, finish before starting, prove it works); the bump and when the line shows: `preamble.md`.

## 2. Ticket: `<tickets>/<PREFIX>-<NN>-<slug>.md`

`NN` is zero-padded to two digits, `slug` is lowercase with hyphens.

```
---
id: AV-26
title: Short imperative title
status: open
depends: [AV-20, AV-21]
---
```

- `status` is one of `open`, `doing`, `blocked`, `deferred`, `done`, `closed`. `done` is Claude's claim; `closed` is the owner's confirmation and the only status that moves the file to `archive` (with `git mv`).
- `depends`: ids that must be `closed` first; `[]` when none.
- A parked ticket (`blocked` or `deferred`) also has:
  - `reason`: one line, why it is parked.
  - `wake`: the wake-up condition, one of `ticket:AV-26` (that ticket closes), `date:2026-12-01` (that date passes), or free text (Ducks lists it for the owner).
- Leaving parked: back to `open`, delete `reason` and `wake`.
- Other keys (e.g. `attended`) are allowed and kept as-is.
- Body: `# <id> — <title>`, then what to build as a checklist and the five unattended answers, one bold line each: `**Done when:**` (what the owner can check), `**Self-check:**` (the command that proves it), `**May touch:**` (paths), `**Stops at:**` (owner steps and caps: where the agent stops and reports), `**Signs off:**` (who closes it). Notes added later go under their own `##` heading.

## 3. Area note: `kb/<area>.md` and `kb/INDEX.md`

One living page per area in the repo setup. Closing a ticket edits the note so it stays true; never append a log.

```
# <area>

## How it works now
## Watch out
## Why it's like this

last touched: AV-26, 2026-11-15
```

- Each section: a few short bullets, present tense. Delete what is no longer true.
- `last touched`: the last ticket that edited the note and the date.
- `kb/INDEX.md`: heading `# Areas`, then one line per area: `- [<area>](<area>.md): <one-line summary>`, in setup order.

## 4. Read-back (Walk, Question Time, Ducks)

What Claude now understands, given after the questions and before anything is written.

- At most 15 lines, grouped under 2 to 4 bold one-word group labels, terse bullets.
- Last line exactly: `Reply "yes", or name what to change.`
- Only "yes" (or plain agreement) lets the skill write. A correction gets a fresh, complete read-back, never a patch, and waits again.

## 5. North star: `.peep/reel.md`

Walk writes it after its read-back (`skills/walk/references/northstar.md`); the owner may hand-edit it. Question Time and Ducks read it only to flag drift.

```
---
north_star: One line: who it is for, what it does, why this
hook: The one thing that beats the alternatives
niche: The corner of the market it owns
for: Who uses it
non_goals: [no thing one, no thing two]
---
```

- All keys are single lines; `non_goals` is a `[a, b]` list or comma-separated.
- Body: comparables when researched (`- <name> (<link>): how it differs`), else empty.
- Drift: a planned ticket (Question Time) or loose ticket (Ducks) that does not serve `north_star` or hits a `non_goals` entry gets one line naming the ticket and why. Never a block, never a question. No file: no drift line.

## 6. Scrub exceptions: `.peep/scrub.md`

What `/peep:shoot --scrub` must not flag. IDs are entries in `references/ai-tells.md`. The owner adds `earned` lines; the scrub pass writes `debt` lines only on the owner's yes.

```
# Scrub exceptions

## Earned
- hard-shadow · src/styles.css · The 6px hard black shadow is the AV-44 shell's depth (owner design, 2026-11-14).

## Debt
- tracked-caps · src/legacy.css · 4
```

- One line per exception: `- <ID> · <path> · <reason or count>`. `path` is a file, or a folder prefix ending in `/`, relative to the repo root.
- `earned`: permanent. The reason is one full sentence saying what meaning the device carries (the earned test in `ai-tells.md`). Covers every hit of that ID under that path.
- `debt`: today's hits of that ID under that path, to fix later. It may only shrink: more hits than the count is a finding; fewer means lower the count in the same change; zero means delete the line.
- Inline: `scrub-ignore: <ID> <reason>` in a comment on the line or the line above waives that one hit. A missing reason waives nothing.
- Anything the repo's `DESIGN.md` declares is never flagged, with or without a line here.
- No file: nothing is excepted beyond `DESIGN.md` and inline ignores.

## 7. Tweet board: `.peep/tweets.md`

The repo's open tweets. Tweet Tweet (`/peep:tweet`) writes it; Ticket and Big Peep read it at start. Shared through the working tree, never committed.

```
# Tweets

## 3 · AV-26 · open
from: AV-26
kind: clash
files: src-tauri/src/state.rs, src/rows.ts
ask: I am changing how `stuck` is timed in state.rs. Is anyone else in there?
reply: AV-28: yes, I add the subagent states at the bottom; I will rebase on yours.
```

- Heading: `## <n> · <ticket> · <open|answered>`. `n` is one more than the highest number on the board (1 when empty). `ticket` is the poster's ticket id, or `-` when none.
- `from`: the poster's handle: its ticket id, else a short name for its task. `kind`: `stuck` (needs an answer to go on) or `clash` (may collide with another session's work).
- `files`: comma-separated repo-relative paths; a folder prefix ends in `/`. A tweet touches a file when a path is equal or is its prefix.
- `ask`: one line. `reply`: zero or more lines, each `<handle>: <text>`, oldest first. The first reply sets `answered`.
- Re-read the board just before every write; an Edit refused because the file changed is re-read and retried once.
- An `answered` tweet is folded into its area note and removed when its ticket closes (`ticket` `-`: when its poster reads the reply). Fold rule: `skills/tweet/references/fold.md`. No tweets left: delete the file.

## 8. Steps and the next line

What the widget reads to show where a skill is and what comes after it. When each is printed: `preamble.md`.

```
steps: [setup, note, gather, ask, read-back, act]
peep step: gather
next: /peep:ticket AV-12
```

- `steps:` is a `SKILL.md` frontmatter key: a flat `[a, b]` list on one line, in run order, at most 6 names, each at most 10 characters of lowercase letters and hyphens.
- `peep step: <name>`: a line of its own in the assistant's text, matching `^peep step: ([a-z-]+)$`, where the name is one of that skill's `steps:`. Text, not a tool call, so it costs nothing and shows in the transcript.
- `next: <command>` or `next: clear to proceed`: the last line of a skill's final reply, matching `^next: (.+)$`. A command starts with `/` (`/peep:ticket close AV-12`); any other value is a note for the owner (`none unblocked; nearest wake AV-26 date:2026-12-01`). A reply without one is a stop or a wait, not a finished run.
