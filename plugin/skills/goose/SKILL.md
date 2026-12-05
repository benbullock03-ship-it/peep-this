---
name: goose
description: "Duck Duck Goose: a report page for the owner, three kinds: the code map, repo health, or a one-off answer to a question. Use when the user runs /peep:goose, /peep:goose health or /peep:goose <topic>."
disable-model-invocation: true
label: Duck Duck Goose
steps: [setup, engine, plan, build, index, result]
---

# /peep:goose

Finds the goose in the ducks: a report page the owner looks at and learns from. Agents query the map instead of grepping blind; that is the side job.
"formats" below is the pack's shared file `${CLAUDE_PLUGIN_ROOT}/references/formats.md`. Each heading names its step. **As each step starts, before its first tool call (the first one before reading the preamble), print `peep step: <name>` on a line of its own; never save them up for the end.**

- `/peep:goose`: the code map. Concepts as cards, who needs whom, live sessions' peeps on the concepts they edit; `.peep/graph/map.md` is the same map for agents.
- `/peep:goose health`: hot spots, biggest files, untested areas, stale tickets, and up to 5 recommendation cards, each with a fix prompt to copy.
- `/peep:goose <topic>`: a one-off page that answers the owner's question from the graph.

## 1. Read the repo setup (step `setup`)

Preamble `${CLAUDE_PLUGIN_ROOT}/references/preamble.md` (setup, `skills.off`, self-setup, run count). Take the `area.<name>` lines. Files outside every area go in `other`.

## 2. Pick the engine (step `engine`)

- `graphify` on PATH (`graphify --help` prints) and `graphify-out/graph.json` exists: use it. Refresh only when the owner says so (`/graphify . --update` per `~/.claude/skills/graphify/SKILL.md`; a full build calls a model, so say that first).
- Installed but no `graphify-out/`: offer `/graphify .`, which builds it. Meanwhile run the basic map below; do not wait.
- Not installed: offer `uv tool install graphifyy` (or `pip install graphifyy`), then `graphify install`. Never install without a yes. Meanwhile run the basic map.

## 3. Read back (step `plan`), then build (step `build`)

Say what the report will cover, at most 4 lines, and wait for the owner's yes (a correction changes the plan first):

- map: the engine, the concepts (named, or to be named this run), whether sessions are shown.
- health: the four groups, the look-back (`30 days`; stale tickets use the setup's `stale.days`), the depth (recommendation cards, with a fresh-read sweep).
- topic: the question as you read it, and which concepts and files you will read.

On a yes, build the report per its reference. Every page is one file in `.peep/graph/` with fonts and art inlined and no network; the three pages link to each other as tabs. Generated: if `.gitignore` lacks `.peep/graph/`, say so rather than editing it.

Run from the repo root; add `--graphify graphify-out/graph.json` when the engine is graphify:

- map: `node "${CLAUDE_PLUGIN_ROOT}/skills/goose/scripts/report.mjs" map .` writes `map.html`, `graph.json` and `map.md` (the agents' digest). It reads `.ts .tsx .js .mjs .rs` imports, Rust `mod`/`use crate::`, and Tauri `invoke`-to-command and `emit`/`listen` pairs; with graphify it adds only `EXTRACTED` calls and references (a JS/TS one only where a real import backs it) and keeps the rest as guesses behind the page's toggle. Files group into concepts from `.peep/graph/concepts.json`, and it reads `~/.claude/sessions/*.json` and the transcript tails for who is editing what (last 30 minutes).
- map, naming: the JSON line's `naming` is `fallback` (no `concepts.json`: folder groups) or `stale` (graphify rebuilt since). Then name the concepts once, before opening the page: run `report.mjs communities .` (plus `--graphify`), merge the groups it prints into 8 to 12 concepts named in `CONTEXT.md` terms (State engine, Approvals, Rows), and Write `.peep/graph/concepts.json`: `{ "engine", "built_at_commit": <from the communities output>, "concepts": [{ "name", "purpose": <one plain line>, "paths": [file, "folder/", or "stem*"], "communities": [ids] }] }`. Paths win (longest first), communities catch new files, the rest go in `other`. Rerun the map. `named` reuses the file; the owner renames by editing it.
- health: gather and write the JSON per `references/health.md`, then `report.mjs health . --data <file>`.
- topic: run the map first so `graph.json` is fresh, answer per `references/topic.md`, then `report.mjs topic . --data <file>`.

Print the JSON line it returns, then open the page: `start "" ".peep/graph/<kind>.html"` (Windows), `open` (macOS) or `xdg-open`.

## 4. Tell agents how to query (step `index`)

After the first map, add to `kb/INDEX.md` (formats §3) a short section `## Querying the map` if it is not there, in these terms:

- Where something is handled: read `.peep/graph/map.md` first; each concept lists its purpose, key files, entry points, links and files.
- Who calls `x`: edges in `.peep/graph/graph.json` are `[from, to]` pairs meaning from needs to; filter those whose `to` is the file. `calls` are `[from, to, name]`; `guesses` are never drawn.
- With graphify: `graphify query "what calls state.rs"`, `graphify path "A" "B"`, `graphify explain "X"`.
- Read the map before grepping; regenerate it with `/peep:goose` after big moves.

Use Edit; never rewrite the index.

## 5. Read back the result (step `result`)

At most 6 lines: the report, engine, the counts that matter (map: concepts, links, guesses, sessions; health: findings per group, top pick; topic: files read), the page path. A "what calls X" question is answered from `graph.json`, naming the file list. Then one last line: `next: /peep:qt <top pick>` for health with a top pick, else `next: clear to proceed`.

## 6. Last step: run count

Per the preamble: `Why: know what a change touches before making it, so you think before code.`
