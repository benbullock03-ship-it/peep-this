---
prefix: AV
tickets: tickets/
archive: tickets/archive/
index: npm run tickets
build: npm run build && cd src-tauri && cargo check
test: npm test && cd src-tauri && cargo test
dev: npm run dev
url: http://localhost:1420
area.frontend: src/
area.backend: src-tauri/
area.plugin: plugin/
---

# Repo setup

Written by `/peep:ducks` on 2026-11-15. Edit by hand if a command changes.

## Release profile

Written 2026-12-17 from CLAUDE.md, package.json and logs; no CI exists yet.

- Fast check: `npm run build && npm test`, about 15 s (build 1 s; vitest 14 s, 54 files, 475 tests, ~1 s worker start-up per file). Add `npm run validate` when `plugin/`, `.claude-plugin/` or `private-marketplace/` changed. Push on green fast.
- Slow parts: per-file vitest workers (about 7 s saved with `isolate: false`); `cargo test` is the long leg (cold build ~5 min, not timed in logs).
- Full legs: (1) `npm run build && npm test`, CI-able, ~15 s. (2) `cd src-tauri && cargo test`, CI-able on a `windows-latest` runner, cold 5+ min. (3) `npm run validate`, laptop only (needs `claude` CLI). (4) `npm run evals`, laptop only, headless Haiku, ~$0.1; only after edits under `plugin/skills/`.
- CI: none (`.github/workflows` missing); origin is GitHub. Add one workflow: legs 1 and 2 on push to main and nightly, with a Rust cache. Legs 3 and 4 go in a nightly laptop task.
- Ships: (a) the Claude Code plugin (`plugin/`, `.claude-plugin/marketplace.json`) through the plugin marketplace, read from the repo, so a push to main is the plugin release; (b) the Tauri app via `npm run tauri build` (no updater configured).
- Auto-release: plugin only. Green CI on main plus a green nightly validate may tag a plugin release (bump `version` in `plugin/.claude-plugin/plugin.json`). The Tauri installer stays manual until signing and an updater exist.
- Smoke check: `npm run validate`, then install the plugin from the marketplace in a scratch profile and run `/peep:ticket`; for the app, launch the installer build and confirm a session row appears.
- Rollback: plugin, `git revert` the release commit and push; users get it at their next marketplace update. App, reinstall the previous installer kept from the last tag.
- Owner-only: explicit yes before any publish or release `tauri build` (CLAUDE.md); code-signing certificate and updater key; GitHub Actions secrets; the beta announcement.
- Speed wins, ranked:
  1. Add the GitHub Actions workflow so `cargo test` and the full suite run after the push, not before it.
  2. Gate pushes on build plus vitest only (about 15 s); never run `cargo test` before a push.
  3. Cache `src-tauri/target` in CI and set vitest `isolate: false` where tests allow (about 7 s).
