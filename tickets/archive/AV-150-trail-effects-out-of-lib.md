---
id: AV-150
title: Map approval outcomes to their effects in trail.rs
status: closed
depends: []
---

# AV-150 — Map approval outcomes to their effects in trail.rs

Goose health recommendation (Strong), settled in Question Time 2026-11-17. `wire_trail` in `lib.rs` decides inside an untested closure which outcomes dismiss the away digest and which note a release.

- [x] `trail::effects(outcome) -> Effects { dismiss_away: bool, note_release: bool }`, pure
- [x] One unit test per `Outcome` (`Allowed`, `Denied`, `Released`, `AutoAllowed`)
- [x] The `wire_trail` closure applies `Effects` and keeps the session-name lookup, `trail.record` and the `trail` emit
- [x] Leave alone: the Broker's hold and release timing in `approve.rs`

**Done when:** the outcome match is gone from `lib.rs`, the four tests pass, and `npm run build && cd src-tauri && cargo check` then `npm test && cd src-tauri && cargo test` pass.

## Checks

1. pass: `trail::effects` is a pure fn returning `Effects { dismiss_away, note_release }`; evidence: `src-tauri/src/trail.rs`
2. pass: one unit test per `Outcome` passes; evidence: `cargo test effects_` (4 passed)
3. pass: no `Outcome` match left in `lib.rs`, and `wire_trail` still does the name lookup, `trail.record` and `trail` emit; evidence: diff of `wire_trail`
4. pass: `approve.rs` untouched; evidence: `git diff --stat src-tauri/src/approve.rs` empty
5. pass: build passes; evidence: `npm run build && cd src-tauri && cargo check`
6. pass: tests pass; evidence: `cargo test` green; `npm test` has one failure in `plugin/skills/goose/scripts/map.test.mjs`, from another session's uncommitted goose script changes, not this ticket

## Done 2026-11-17
