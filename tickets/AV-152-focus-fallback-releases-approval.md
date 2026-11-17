---
id: AV-152
title: Stop the Windows Terminal fallback releasing approvals at once
status: doing
depends: []
---

# AV-152: Stop the Windows Terminal fallback releasing approvals at once

**What to build:** `resolve` in `src-tauri/src/focus.rs` falls back to the frontmost `WindowsTerminal.exe` window when nothing in the session's process chain owns a window (default-terminal handoff). `is_foreground` uses the same `resolve`, so under handoff any focused Windows Terminal window counts as the session's terminal and a held `PermissionRequest` releases to the terminal at once instead of waiting about 60s in the widget. Found while recording the AV-139 GIF.

- [x] `terminal_is_foreground` answers true only when the foreground window is this session's terminal, not any Windows Terminal window
- [x] Under handoff with no way to tell, it answers false (keep the request in the widget), while `focus_session` keeps the fallback so focusing still works
- [x] A test: handoff, another Windows Terminal window in front, `is_foreground` is false

**Done when:** with two Windows Terminal windows open under handoff, a held request in one session stays in the widget while the other window is focused, and `cargo test` passes.

## Decisions taken without a ruling

- `is_foreground` uses the process chain only (`own_window`); `resolve` adds the WT fallback on top. Under handoff the session's own terminal never counts as in front either, so the request waits the full ~60s instead of releasing when that terminal is focused.
- `notify.rs` uses the same `terminal_is_foreground` to skip the waiting toast, so under handoff the toast now shows even when the session's terminal is in front. A missed toast is worse than an extra one, so this was left as is.

## Checks

1. pass: under handoff, another Windows Terminal window in front, `is_foreground` is false; evidence: `focus_handoff_terminal_never_counts_as_foreground` ok
2. pass: `resolve` (used by `focus_session`) still falls back to Windows Terminal under handoff; evidence: `focus_falls_back_to_windows_terminal_after_handoff` ok
3. pass: a terminal in the session's own process chain still counts as foreground; evidence: `focus_foreground_only_when_the_resolved_window_is_in_front` ok
4. owed to the owner: two Windows Terminal windows under handoff, a held request stays in the widget while the other window is focused; evidence: not run live, covered by check 1's unit test only
5. pass: full suite passes; evidence: `npm run build` ok, vitest 390 passed, cargo 446+17 passed

## Owed before done

- Live check 4: in `npm run tauri dev`, open two Windows Terminal windows under default-terminal handoff, trigger a permission prompt in one session, focus the other window, and confirm the card stays in the widget for about 60s.
