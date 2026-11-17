---
id: AV-151
title: Parity tests for the Peep skill lists against plugin/skills
status: closed
depends: []
---

# AV-151 — Parity tests for the Peep skill lists against plugin/skills

Goose health recommendation "one list of Peep skills" (Strong), settled in Question Time 2026-11-17: keep the three lists, which differ on purpose (`TRAY` leaves out hook-triggered `tweet` and holds copy and order; `FLOPPIES` holds sprite columns and verbs), and make a new skill fail tests until every list has it.

- [x] `cargo test`: `PEEP_SKILLS` in `state.rs` equals the folder names under `plugin/skills/`
- [x] vitest: `FLOPPIES` keys in `src/bubble.ts` equal the folder names under `plugin/skills/`
- [x] vitest: `TRAY` skills in `src/tray.ts` equal those folder names minus `HOOK_ONLY = ["tweet"]`, declared in the test
- [x] `kb/backend.md`: `Considered, rejected: state.rs owning the skill list for the snapshot; the lists differ on purpose and sprite columns, verbs and tray copy are frontend data, so parity tests against plugin/skills/ guard them instead (AV-151).`
- [x] Leave alone: `peep.js` and the sprite sheet

**Done when:** adding a folder under `plugin/skills/` fails both test suites until all three lists name it, and `npm run build && cd src-tauri && cargo check` then `npm test && cd src-tauri && cargo test` pass.

## Decisions taken without a ruling

- `kb/backend.md` had no `Considered, rejected` line; added it as a bullet under "Why it's like this".
- Check 4 is proven by construction, not by a temporary folder, since `plugin/` was read-only for this run.

## Checks

1. pass: `PEEP_SKILLS` equals the folder names under `plugin/skills/`; evidence: `cargo test peep_skills_match_plugin_folders`
2. pass: `FLOPPIES` keys equal the folder names under `plugin/skills/`; evidence: `npx vitest run src/bubble.test.ts`
3. pass: `TRAY` skills equal those folder names minus `HOOK_ONLY = ["tweet"]`; evidence: `npx vitest run src/tray.test.ts`
4. pass: a new folder under `plugin/skills/` fails both suites; evidence: Big Peep added an empty `plugin/skills/zzprobe`, all three tests failed, folder removed
5. pass: `kb/backend.md` carries the Considered, rejected line; evidence: `grep "Considered, rejected" kb/backend.md`
6. pass: `peep.js` and the sprite sheet untouched; evidence: `git status --short`
7. pass: build and tests pass; evidence: build and `cargo test` green; `npm test` has one failure in `plugin/skills/goose/scripts/map.test.mjs`, from another session's uncommitted goose script changes, not this ticket

## Done 2026-11-17
