---
id: AV-149
title: Move Claude hook and statusline parsing behind source/claude
status: closed
depends: []
---

# AV-149 — Move Claude hook and statusline parsing behind source/claude

Goose health recommendation (Strong), settled in Question Time 2026-11-17. Scope is parsing only: `risk.rs`, `rules.rs`, `trail::target_of` and `notify.rs` stay Claude-tool-aware.

- [x] New `src-tauri/src/source/claude/hooks.rs` owns `parse_value`, `hook_event`, `activity_note`, `shell_update`, `test_run`, `failed_tool`, `edited_path`, `tool_target` and their helpers, moved out of `ingest/server.rs`
- [x] `parse_hook(name, &Value) -> Result<Parsed, _>` with `Parsed { routed: Routed, note: Option<Note>, hold: Option<approve::Request> }`
- [x] `parse_statusline(&Value) -> Result<Routed, _>` owns the `context_window` and `rate_limits` reads; `Routed` moves to `hooks.rs`
- [x] `server.rs` keeps token, route, size and body handling, calls one parse per request and dispatches
- [x] `approve::Request::from_payload` is deleted; `approve.rs` only takes a built `Request`
- [x] Fixture-mapping tests (`maps_every_hook_fixture_to_its_event`, question fixtures, unknown hook names, subagent handback, peep-skill wrapping) move to `hooks.rs`; replay and HTTP status tests stay in `server.rs`
- [x] Leave alone: `state.rs`, the event server's port and token handling

**Done when:** `server.rs` and `approve.rs` contain no `/tool_input`, `/context_window` or `/rate_limits` pointer reads, and `npm run build && cd src-tauri && cargo check` then `npm test && cd src-tauri && cargo test` pass with the moved tests green.

## Checks

1. pass: `server.rs` and `approve.rs` have no `/tool_input`, `/context_window` or `/rate_limits` pointer reads; evidence: grep of both files (only fixture JSON mutated inside tests)
2. pass: `source/claude/hooks.rs` exposes `Parsed`, `parse_hook`, `parse_statusline` and owns `Routed`; evidence: `cargo check`
3. pass: `approve::Request::from_payload` is gone; evidence: grep `from_payload` in src-tauri empty
4. pass: fixture-mapping tests live in `hooks.rs`, replay and HTTP status tests stay in `server.rs`; evidence: diff
5. pass: build passes; evidence: `npm run build && cd src-tauri && cargo check`
6. pass: tests pass; evidence: `cargo test` 445 passed, 1 ignored (one more than baseline, the new hold test) + 17
7. pass: `state.rs` and the port/token handling untouched; evidence: `git diff --stat`

`kb/backend.md` updated by Big Peep: `Event::TestRun` now comes from `source/claude/hooks.rs`.

## Done 2026-11-17

## Decisions taken without a ruling

- `parse_value(route, v)` is split into `parse_hook` and `parse_statusline` rather than kept; `server.rs` has a private `parse(route, body)` that decodes JSON and picks one (statusline wraps into `Parsed` with no note or hold).
- `Parsed.hold` is built from the same `session_id` check as `routed`, so it is `Some` for every parsed `PermissionRequest`; its `cwd` stays `/cwd` only, as `from_payload` had it.
- Mixed parse-plus-store tests (`test_command_runs_...`, `edit_fixtures_...`) stay in `server.rs` because they call `dispatch`; they now parse through `hooks::parse_hook`.
- Also moved to `hooks.rs` as pure parse tests: task notifications, foreground bash, stop failure, notification fallback, tool targets, statusline, malformed payloads, activity notes. Added one small test, `only_permission_requests_carry_a_request_to_hold`, for the new `hold` field.
- `saved_token` reads `token` with `v.get` instead of the moved `str_at` helper.
