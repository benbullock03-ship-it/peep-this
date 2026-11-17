---
id: AV-141
title: macOS window focus
status: deferred
depends: []
reason: macOS comes straight after v1 (AV-131 answer 10)
wake: v1 released
---

# AV-141: macOS window focus

**What to build:** `focus_session` on macOS. It finds the terminal or IDE window that owns the session's PID and raises it, using AppleScript or the Accessibility API.

- [ ] Map the PID to its owning app and window for Terminal, iTerm2 and VS Code
- [ ] Raise and focus that window. On the first use, ask for the Accessibility permission and explain why.
- [ ] Jump's copy-then-focus works the same way as on Windows

**Done when:** clicking a row, a toast or a Jump on macOS focuses that session's window.
