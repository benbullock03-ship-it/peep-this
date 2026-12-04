---
id: AV-161
title: Three pixel options for chicks, owed bell and hawk mark
status: done
depends: [AV-160]
---

# AV-161 — Hub view look: options first

**What to build:** three small variants via peep:sneak, in the existing marshmallow style from `design/`, for the owner to pick before AV-162 (AV-160 decision 8).

- [ ] Each variant: chick sprite with its four poses (working, done, worried, waving), the owed bell with a count, the hawk mark lit and unlit, shown beside a hub peep at the widget's real size, light and dark
- [ ] Shots of all three side by side; the owner picks one and the pick is written here

## Variants

Served from `.peep/sneak/hub-view/` (gitignored; `node plugin/skills/sneak/scripts/serve.mjs .peep/sneak/hub-view`). Shots in `.peep/sneak/hub-view/shots/`; side by side: `side-by-side.png`.

- a, Nest: round chicks stand on a second plank under the hub peep, repo and ticket under each; bell with count badge and hawk mark as icon tools in the title bar. `shots/a-dark.png`, `shots/a-light.png`
- b, Roster: tufted chicks as indented child rows with a status chip each; owed bell as a footer bar ("1 over 14d", count); hawk perched on the card's top-right corner with an LED when lit. `shots/b-dark.png`, `shots/b-light.png`
- c, Shelf: egg-capped chicks share one plank with the hub peep, caption bar below; bell and count as a badge on the hub peep; hawk as a "HAWK 2" title-bar chip, filled when lit. `shots/c-dark.png`, `shots/c-light.png`

**Done when:** the owner's pick is recorded (owed: you after the shots exist).

## Pick

Owner, 4 Dec 2026: **c, Shelf.** Kept as `design/hub-view/` (`c/index.html` with its `chick.js`, `peep.js`, `fonts/` and the two c shots); a and b deleted. AV-162 builds from it.
