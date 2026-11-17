---
id: AV-143
title: macOS always-on-top
status: deferred
depends: []
reason: macOS comes straight after v1 (AV-131 answer 10)
wake: v1 released
---

# AV-143: macOS always-on-top

**What to build:** the widget stays above other windows on macOS, including full-screen Spaces, without taking focus.

- [ ] Window level and collection behaviour so the widget shows on every Space and over full-screen apps
- [ ] Snap and the dragged position work against the macOS work area (menu bar and Dock)
- [ ] The transparent window keeps its hard shadow and has no system shadow

**Done when:** on macOS the widget stays visible over a full-screen terminal and across Spaces, and snapping respects the menu bar and Dock.
