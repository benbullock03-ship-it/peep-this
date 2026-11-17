---
id: AV-148
title: Run the integration install off the UI thread
status: closed
depends: []
---

# AV-148: Run the integration install off the UI thread

**What to build:** the house Install button and the banner call `install_integration` (`src-tauri/src/install.rs`), a synchronous Tauri command, so the whole window freezes and Windows titles it "Peep This (Not Responding)" while the hooks merge and the `claude plugin` steps run (AV-129 live check, 2026-11-17). The tray already runs the same install on its own thread. Install is the newcomer's first click (9/10 bar), so a frozen window there reads as a crash.

- [x] `install_integration` (and `uninstall_integration` if it is also synchronous) runs off the UI thread: an `async` command or `spawn_blocking`, returning the same `Result`
- [ ] The house bubble keeps "Installing…" while it runs and the window stays responsive
- [x] A failure still reaches the bubble or banner as today
- [x] A test that the command no longer blocks the caller, or the existing installer round trips still pass unchanged

**Done when:** in `npm run tauri dev` on a fresh profile, clicking Install leaves the window responsive (no "Not Responding" title) and the house moves on to "Start Claude Code in a project".

## Checks

1. pass: `install_integration` and `uninstall_integration` no longer run on the main thread; evidence: both are `#[tauri::command(async)]` in `src-tauri/src/install.rs`, same `Result`, so a failure still rejects the `invoke` promise the house and banner already await
2. pass: installer round trips pass unchanged; evidence: `cargo test` 439 + 17 passed
3. pass: frontend builds and tests pass; evidence: `npm run build` ok, `npm test` 382 passed
4. owed to the owner: clicking Install on a fresh profile leaves the window responsive and the house moves on; evidence: `npm run tauri dev` live check (not run here: a real install rewrites `~/.claude/settings.json` and runs `claude plugin` steps)

## Owed before done

- Check 4: the owner clicks Install in `npm run tauri dev` on a fresh profile and confirms no "Not Responding" title and the house reaching "Start Claude Code in a project". The checklist item for the house bubble stays unticked until then.
