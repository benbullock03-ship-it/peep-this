---
id: AV-158
title: One skill set: peep:ticket, peep:shoot and peep:packup replace the user-level copies
status: todo
depends: [AV-157]
---

# AV-158 — One skill set

**What to build:** the user-level `ticket`, `shoot` and `handoff` skills (`~/.claude/skills/`) retire in favour of the Peep ones, so the two never drift. Owner grill 4 Dec 2026 (vault SB-10).

- [ ] Diff each pair; carry into the Peep skill anything the user-level one has that it lacks (datamap repo checks, the handoff's under-25-lines rule)
- [ ] Hub briefs name the Peep skills
- [ ] The user-level skills become one-line pointers, then are removed after a week of runs
- [ ] Evals cover any line carried over
