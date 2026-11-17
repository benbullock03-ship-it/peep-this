# Areas

- [frontend](frontend.md): widget UI in `src/`: rows, open row, tray, ticket shelf, Jump
- [backend](backend.md): Rust core in `src-tauri/`: state engine, ingest, store, moods
- [plugin](plugin.md): the `peep` skill pack in `plugin/`: skills, shared formats, run counts

## Querying the map

- Start at `.peep/graph/map.md`: each concept (Approvals, State engine, Rows...) with its purpose, key files, entry points, links and files. "Where is X handled" is answered there.
- `/peep:goose` writes it with `.peep/graph/graph.json` (`edges` are `[from, to]`: from needs to; `calls` name them) and `map.html`. Who calls a file: filter edges by `to`. Concept names live in `.peep/graph/concepts.json`.
- With graphify built: `graphify query "what calls state.rs"`, `graphify path "A" "B"`, `graphify explain "X"`.
- Read the map before grepping; rerun `/peep:goose` after big moves.
