---
id: AV-152
title: Stop the Windows Terminal fallback releasing approvals at once
status: open
depends: []
---

# AV-152: Stop the Windows Terminal fallback releasing approvals at once

**What to build:** `resolve` in `src-tauri/src/focus.rs` falls back to the frontmost `WindowsTerminal.exe` window when nothing in the session's process chain owns a window (default-terminal handoff). `is_foreground` uses the same `resolve`, so under handoff any focused Windows Terminal window counts as the session's terminal and a held `PermissionRequest` releases to the terminal at once instead of waiting about 60s in the widget. Found while recording the AV-139 GIF.

- [ ] `terminal_is_foreground` answers true only when the foreground window is this session's terminal, not any Windows Terminal window
- [ ] Under handoff with no way to tell, it answers false (keep the request in the widget), while `focus_session` keeps the fallback so focusing still works
- [ ] A test: handoff, another Windows Terminal window in front, `is_foreground` is false

**Done when:** with two Windows Terminal windows open under handoff, a held request in one session stays in the widget while the other window is focused, and `cargo test` passes.
