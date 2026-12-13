---
id: AV-163
title: Widget redesign from the Shelf look (design/hub-view, variant c)
status: deferred
owed: you
depends: [AV-161]
---

> Parked by the owner, 13 Dec 2026.

# AV-163 — Widget redesign: Shelf

**What to build:** the owner, 4 Dec 2026: "take c as the widget redesign inspiration". Today's widget stacks one row per session (peep on its own plank, a large speech bubble, a status chip, subagents indented under it). c puts peeps side by side on one shared plank with one caption bar under the shelf, an owed badge on the peep and a title-bar chip.

Same house style as now: striped title bar, planks, mono type, NEEDS YOU / DONE / WORKING chips, light and dark. This is a layout change, not a new look.

## Proposed (recommended; grill before build)

- [ ] Sessions sit side by side on one plank, name and ticket under each; a session's subagents sit beside it as chicks (as in c), not as indented rows
- [ ] One caption bar under the shelf shows the most urgent session's line (needs you, then error, then done, then working); clicking a peep shows its line there instead. The big per-row speech bubble goes
- [ ] The shelf wraps to a second plank past the widget's width; Plank and Row modes from AV-128 stay as options until the owner retires one
- [ ] Owed and hub items as badges on the peep; Hawk and other sources as title-bar chips (AV-162)
- [ ] The tool card under a session (Bash, SUBAGENT, SHELL) opens in the caption area on click
- [ ] peep:sneak first: 2 or 3 variants of the full widget in the Shelf layout with today's real states, owner picks, then build

## Notes

- Source look: `design/hub-view/c/index.html`, shots in `design/hub-view/shots/`.
- AV-162 (hub view) should build on this layout if AV-163 lands first; otherwise AV-163 absorbs it.
