# Peep This

"AgentView" in code, paths, `tauri.conf` and `%APPDATA%\AgentView` is the old working name for Peep This, so use "Peep This" in user-facing text and look for a rename ticket before adding a new AgentView-named path.

## Commands

Run from the repo root (Git Bash or PowerShell).

| Task | Command |
|---|---|
| Run the widget (dev, hot reload) | `npm run tauri dev` |
| Frontend only in a browser | `npm run dev` (port 1420; Tauri APIs unavailable) |
| Type-check + build frontend (fast tier) | `npm run build` |
| Frontend and plugin tests | `npm test`; one file: `npx vitest run src/path/file.test.ts`; by name: `npx vitest run -t "name"` |
| Rust check / tests | `cargo check` / `cargo test` in `src-tauri/`; one test: `cargo test <name>` |
| Full run | `npm run build && npm test && (cd src-tauri && cargo test)` |
| Regenerate ticket index | `npm run tickets` (writes `tickets/INDEX.md`) |
| Skill evals (after any edit under `plugin/skills/`) | `npm run evals`; one: `npm run evals -- --case ducks` |
| Plugin and marketplace manifests (after any edit to `plugin/`, `.claude-plugin/` or `private-marketplace/`) | `npm run validate` (needs the `claude` CLI) |
| Release build | `npm run tauri build` |

The first `cargo` build takes about 5 minutes; later ones are incremental. `scripts/check.sh` (the Stop check) leaves cargo out for that reason, so run `cargo test` yourself after a Rust change.

## Decided

- `docs/spec.md` holds the full behaviour and `CONTEXT.md` the glossary; use its terms, because it wins over older wording in the spec.
- `done` is Claude's claim and `closed` the owner's confirmation; only `closed` moves a ticket to `tickets/archive/` (`git mv`).
- Scope is Claude Code sessions only, behind the `AgentSource` adapter, so Codex or Gemini can be added later without touching the UI.
- The widget shows context and rate-limit percentages only, never token counts or cost.
- The widget never types into a session, sends replies or starts sessions; it may end one only as ADR 0003 allows.
- A new skill or widget feature needs a named user problem and one real use before it gets art (AV-131).
- v1 is rows, waiting alerts, inline approvals, bars, the signpost, subagent and shell rows, the six Core floppies and Big Peep; everything else waits until after the release, and Coderot stays in Extras (AV-131).
- The 9/10 bar: a newcomer installs in one step, gets a signpost Jump within 5 minutes without docs, runs `/peep:ticket` and `/peep:packup` unprompted by day 2, and nothing breaks across one Claude Code release (AV-131).
- v1 ships as an unwatched open beta through the Claude Code plugin marketplace, and macOS comes straight after (AV-131).
- Check time limits are in `plugin/hub/time-limits.json` (seconds); only the owner edits them, and `bin/time-limit.mjs` refuses a `--limit` flag (AV-220).
- Don't redraw, restyle or add poses to the `peep.js` art, because it is the owner's; any change to it goes back to the owner.
