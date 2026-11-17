# Health report

The page `/peep:goose health` writes. It takes over the hot spots, candidate cards and pattern cards Ducks used to make. Read-only; nothing edits code.

## 1. Gather

Four groups, always in this order, each with the rows it finds (empty rows show as "clear"):

- **Hot spots**: `git log --since=30.days --name-only --format=`, count per file; rows for files changed more than 10 times, top 5. `num` `"<n> changes"`, `small` how many tickets touched it if the log names them, else `"in 30 days"`.
- **Biggest files**: source files over 800 lines, top 5. `num` `"<n> lines"`, `small` `"over the 800-line mark"`.
- **Untested areas**: each `area.<name>` with no test file (`*.test.*`, `*_test.*`, `tests/`, a Rust `#[cfg(test)]`). `path` the area, `num` `"0 of <files>"`, `small` what you looked for.
- **Stale tickets**: tickets `doing` or `blocked` whose file has sat unchanged for more than the setup's `stale.days` (default 3). `path` `"<id> <title>"`, `tk` `"doing · 12 days"` or `"blocked · 9 days"` (set `blocked: true` for the second), `small` why it looks stale.

For hot spots and biggest files, `bar` is 1 to 10, the row's value against the largest in its card.

## 2. Candidates

Read the hot areas' most-touched files (10 at most), each area note, `CONTEXT.md` (or the repo's glossary) and `docs/adr/`. A candidate passes the deletion test: removing it would concentrate complexity. Skip any on a `Considered, rejected:` line in the area note. Run one fresh-context subagent (Agent tool, general-purpose) with the repo root, the areas and this brief: "Find shallow modules, a concept spread across many files, leaks across module seams, and untested code. Report each as files plus one line; no fixes, no edits." Its findings go through the same test. Back each card's files with callers from `.peep/graph/graph.json` (run the map first). At most 5 cards; `report.mjs` sorts them strongest first and drops the rest.

Each card is a recommendation, not a finding. Words: module, interface, implementation, depth, deep, shallow, seam, adapter, leverage, locality, deletion test (never component, service, API or boundary); domain names from the glossary. No interface design yet: that is Question Time's job.

- **Signals** decide the strength badge (`report.mjs` sets `badge` from them): `hot` a card file is in this run's hot spots; `concentrates` the deletion test concentrates complexity; `tests` the change gives tests a better surface. Three is `Strong`, two `Worth exploring`, one `Speculative`.
- **Problem** one sentence on what hurts; **solution** (`fix`) plain English on what changes; **target** the shape after.
- **Benefits** three short lines: locality (where change and bugs concentrate), leverage (what callers get) and tests (what the tests can cross afterwards).
- **Hurts** 2 to 4 sentences on why the pattern hurts in these files, naming them. The fold adds the pattern's lesson, longer why, ELI5 and source from `patterns.md`.
- **Before / after** from `graph.json`; `after.deep` is the index of the deepened module, drawn as one thick box.
- **ADR**: a card contradicting an ADR only when the friction warrants reopening it; `adr` reads `contradicts ADR 0003, but worth reopening because <why>`. Otherwise drop the card.
- **Top pick**: `top` and `topWhy`, one sentence on why it goes first.

`report.mjs` writes each card's fix prompt: files, problem, target shape, the setup's build and test, a read-back before any edit, then `/peep:qt` so the interface is settled before code, and a last line asking for a `Considered, rejected: <why>` line in the card's area note if the owner declines.

## 3. Write the data file

Anywhere outside `.peep/graph/` that you clean up, or a scratch path:

```
{ "lead": "<one sentence: how many findings, where to start>",
  "peep": "thinking" | "success",
  "foot": ["hot spots and stale tickets look back 30 days"],
  "cards": [ { "title": "Hot spots", "clear": "<what was checked, if no rows>",
               "rows": [ { "path": "...", "num": "...", "small": "...", "bar": 0, "tk": "", "blocked": false } ] }, ... ],
  "candidates": <the candidates JSON, schema in ${CLAUDE_PLUGIN_ROOT}/skills/ducks/references/report.md §2> }
```

On each card, beside the Ducks schema fields, add (all additive):

```
"signals": { "hot": true, "concentrates": true, "tests": false },
"hurts": "<2 to 4 sentences naming the files>",
"benefits": { "locality": "...", "leverage": "...", "tests": "..." },
"after": { "nodes": [...], "edges": [...], "deep": <index> }
```

and `"topWhy": "<one sentence>"` beside `top`.

`peep` is `success` only when every group is clear. `report.mjs` writes `.peep/graph/candidates.json` from `candidates`, ranked and capped at 5 with every field kept (the Learned list reads `cards[].pattern` from it), and renders a recommendation card per candidate: badge, signals, before/after, files, problem, solution, benefits, the "Explain like I'm 5" fold and a fix prompt with a copy button. `Strong` and `Worth exploring` cards come first, then **Top recommendation**, then `Speculative` cards folded under "Long shots (n)". A repo with no candidates still gets its findings and no cards.

Then `report.mjs health .`, open the page, and name the top pick in the read-back. To turn it into tickets, the owner copies its prompt, or runs `/peep:qt <pick>`.
