---
id: AV-155
title: Focus fallback must not treat any Windows Terminal window as the session's
status: todo
depends: []
---

# AV-155 — focus.rs Windows Terminal fallback

**What to build:** `focus.rs`'s fallback counts any Windows Terminal window as the session's terminal, so an approval releases at once when a different terminal window has focus (found making the AV-139 GIF, 17 Nov handoff).

- [ ] Match the session's own terminal window (process tree or window handle recorded at session start); fall back to "unknown" rather than "focused" when it can't tell
- [ ] `cargo test` for the matcher: same-process window is the session's; another Windows Terminal window is not

**Done when:** with two Windows Terminal windows open, focusing the other one does not release a pending approval (owner's two-window check, or a scripted one if the harness allows).
