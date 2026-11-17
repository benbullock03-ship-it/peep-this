---
id: AV-146
title: Concept map for people and agents, from graphify or built-in
status: closed
depends: []
---

# AV-146: Concept map for people and agents, from graphify or built-in

**What to build:** `/peep:goose`'s map shows "4 areas, 0 links" on this repo without graphify, and "4 areas, 4 links" (about half false) with it (2026-11-17: 2,953 nodes, 110 communities, but `report.mjs`/`fromGraphify` keep only `source_file`, and the false links are name collisions between minified identifiers like `t()`, `c()`, `restore()`). The owner wants the map as deep as graphify and readable both by them and by an AI model.

- [x] Concepts, not setup areas: with graphify, merge its communities into about 8 to 12 named concepts in `CONTEXT.md` terms (e.g. State engine, Approvals, Rows); without it, build concepts from finer built-in areas (sub-folders or modules of an area over about 15 files)
- [x] Naming: on each graphify build (or first run without it), the model groups and names concepts once, saved to `.peep/graph/concepts.json`; later runs reuse it; the owner renames by editing that file
- [x] Edges: only graphify `EXTRACTED` calls, imports and references draw links; `INFERRED`/`AMBIGUOUS` edges hide behind a "show guesses" toggle
- [x] Cross-language: a Goose pass links frontend `invoke("<cmd>")` to the Rust `#[tauri::command] fn <cmd>` and `emit`/`listen` event pairs, merged as extracted edges; Rust `mod`/`use crate::` count as imports in the built-in map
- [x] Card: a plain one-line purpose, its 3 key files, entry points (Tauri commands, hook routes, skills) and needs/used-by counts
- [x] Click: the pinned panel lists the concept's files, its strongest named calls in and out, and the concepts it touches; one offline single-file page
- [x] For agents: `.peep/graph/map.md` lists each concept with the card's fields and its links; `kb/INDEX.md` points agents at it and at `graphify query` for detail
- [x] Without graphify: the same page and `map.md` from built-in data, with one line offering graphify for more depth
- [x] `map.test.mjs` covers the invoke-to-command link, concept grouping from communities and from built-in areas, the guess toggle, and `map.md`

**Done when:** `/peep:goose` on this repo shows 8 to 12 named concepts with links between frontend and backend and no false collision links, with and without graphify; clicking a concept lists its files; `.peep/graph/map.md` exists and an agent can answer "where is approval handled" from it alone.

## Rulings (grill 2026-11-17)

1. Areas: concepts merged from graphify communities, named in `CONTEXT.md` terms, about 8 to 12.
2. For AI: `map.html` for the owner plus a `.peep/graph/map.md` digest; `kb/INDEX.md` points at it; `graphify query` for detail.
3. Edges: `EXTRACTED` only; inferred behind a "show guesses" toggle.
4. Cross-language: Goose adds `invoke`-to-command and `emit`/`listen` edges.
5. Naming: model names once per graphify build, cached in `.peep/graph/concepts.json`, renamable by the owner.
6. Card: one-line purpose, 3 key files, entry points, needs/used-by counts.
7. Click: pinned panel with files, strongest named calls in and out, concepts touched; stays one offline page.
8. No graphify: same page and digest from built-in data, plus an offer line.

## Checks

1. pass: with graphify, the map on this repo has 8 to 12 named concepts; evidence: `report.mjs map . --graphify graphify-out/graph.json` gives `concepts:12, links:53, guesses:8, naming:named`
2. pass: without graphify, the same 8 to 12 named concepts; evidence: `report.mjs map .` gives 12 concepts, 51 links
3. pass: frontend and backend concepts are linked in both runs; evidence: `map.md` App shell needs State engine, Window, Ingest, Approvals, Alerts via invoke/emit; Approvals called from `main.ts -> answer_rule_offer`
4. pass: no false collision links; evidence: map.test.mjs "concepts group graphify communities; guesses stay behind the toggle"; `t()`/`c()`/`restore()`/`STATES` links are guesses
5. pass: clicking a concept lists its files; evidence: Playwright on `map.html`: clicking Approvals pins `.go-pin` with purpose, entry points, calls out/in, touches and `FILES (17)`; shot `.playwright-mcp/av146-map-pinned.png`. Guess toggle shows 46 dashed segments when ticked and 0 unticked
6. pass: `.peep/graph/map.md` answers "where is approval handled" alone; evidence: its Approvals entry (key files `approve.rs`, `rules.rs`, `trail.rs`, commands, 17 files)
7. pass: map.test.mjs covers invoke-to-command, grouping from communities and built-in areas, the guess toggle and map.md; evidence: `npx vitest run plugin/skills/goose/scripts` 42/42
8. pass: `kb/INDEX.md` points agents at `map.md` and `graphify query`; evidence: its `## Querying the map`
9. pass: build and tests pass; evidence: `npm run build` ok, `npm test` 388 passed, `cargo test` 444 + 17 passed

## Done 2026-11-17

`plugin/skills/goose/scripts/concepts.mjs`, `map.mjs` (`tauriLinks`, EXTRACTED-only `fromGraphify`), `report.mjs` (`map.md`, `communities`), `report-client.js` + `assets/map.css` (cards, toggle, pinned panel), map.test.mjs. On close: `kb/plugin.md` Goose line and its "4 areas, 0 links" warning are stale (concepts, `map.md`, `concepts.json`, EXTRACTED-only links, the Tauri pass); `references/topic.md` still says "areas". The map is 8 columns wide and scrolls sideways; the owner judges the layout.

## Decisions taken without a ruling

- Concepts are defined by paths (file, `folder/`, `stem*`; longest wins) with graphify communities as a catch-all, so one `concepts.json` serves both engines; files matching neither go in `other`.
- With no `concepts.json` the fallback is folder groups (areas over 15 files split by sub-folder); a flat folder like `src/` stays one concept until the model names concepts. The script's `naming` field (`fallback`/`stale`/`named`) tells the skill when to name.
- Naming is folded into the `build` step of `/peep:goose` (the `steps:` list is capped at 6), helped by a new `report.mjs communities` command that prints the groups to name.
- The map holds code files only (`.ts .tsx .js .mjs .rs`) in both engines, so docs and tickets that graphify reads do not become concept files.
- A graphify JS/TS edge counts as extracted only when a real import backs it; the false links were bare-name collisions (`t()`, `c()`, `restore()`, and `STATES` from `peep.js`), and graphify cannot link across languages.
- The built-in import map is always merged under graphify's edges, which recovers the `mod x;` links graphify misses.
- The Tauri pass skips `*.test.*`/`*.spec.*` files, because fixture strings like `invoke("get_snapshot")` made false links.
- Concept columns come from the heaviest acyclic subset of links (`layoutConcepts`); plain `layoutAreas` pushed every concept of the dense backend cycle into the last column.
- The map page's new styles sit in `plugin/skills/goose/assets/map.css`, which `bake.mjs` appends to `design/goose-report/goose.css`; `design/` is left untouched.
- This repo's `concepts.json` names 12 concepts, mixing languages where the domain does (Approvals holds both `approve.rs` and `src/approval*`).
