---
id: AV-142
title: macOS tray
status: deferred
depends: []
reason: macOS comes straight after v1 (AV-131 answer 10)
wake: v1 released
---

# AV-142: macOS tray

**What to build:** the tray icon as a macOS menu bar item that shows and hides the widget, with the same menu as on Windows.

- [ ] Template (monochrome) icon for the menu bar
- [ ] Click toggles hidden, as on Windows. The menu carries the version gate line from AV-135.
- [ ] Autostart at login through a macOS login item

**Done when:** on macOS the menu bar item toggles the widget and shows its menu, and the widget starts at login.
