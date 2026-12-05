---
id: AV-155
title: Focus fallback must not treat any Windows Terminal window as the session's
status: done
depends: []
---

# AV-155 — focus.rs Windows Terminal fallback

**What to build:** `focus.rs`'s fallback counts any Windows Terminal window as the session's terminal, so an approval releases at once when a different terminal window has focus (found making the AV-139 GIF, 17 Nov handoff).

- [x] Match the session's own terminal window (process tree or window handle recorded at session start); fall back to "unknown" rather than "focused" when it can't tell
- [x] `cargo test` for the matcher: same-process window is the session's; another Windows Terminal window is not

**Done when:** with two Windows Terminal windows open, focusing the other one does not release a pending approval (owner's two-window check, or a scripted one if the harness allows).

## Done 2026-12-05

The release path was already fixed by AV-152 (`terminal_is_foreground` has no Windows Terminal fallback; `focus_handoff_terminal_never_counts_as_foreground` covers two WT windows; live check passed). What remained was the click-to-focus fallback in `resolve`, which took the frontmost WT window: it now prefers the WT window whose title contains the project folder, else the frontmost. Test `focus_fallback_prefers_the_terminal_titled_with_the_project`.

## Decisions taken without a ruling

Window handle at session start was not recorded: under handoff the shell has no WT ancestor, so a title match is the only per-window signal without hooking session start. Overrule if a recorded handle is wanted.
