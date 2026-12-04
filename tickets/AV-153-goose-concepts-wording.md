---
id: AV-153
title: Goose topic reference and kb say concepts, not areas
status: todo
depends: [AV-146]
---

# AV-153 — Goose wording follow-up

**What to build:** AV-146 replaced setup areas with concepts, but two places still describe the old map.

- [ ] `plugin/skills/goose/references/topic.md`: "answered from <n> files in <m> areas", "names the areas", "n of m areas" become concepts, matching what `report.mjs` now writes
- [ ] `kb/plugin.md`: Goose line updated (concepts, `map.md`, `concepts.json`, EXTRACTED-only links, the Tauri pass); drop the stale "4 areas, 0 links" warning
- [ ] If `report.mjs` itself still prints "areas" in the topic report, change it there too and update `map.test.mjs`

**Done when:** `grep -rn "areas" plugin/skills/goose kb/plugin.md` finds no description of the map as areas, and `npx vitest run plugin/skills/goose/scripts` passes.
