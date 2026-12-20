---
paths:
  - "design/**"
  - "src/vendor/**"
  - "plugin/skills/goose/assets/**"
---

- `design/peep.js` is the owner's art and the source of truth for the creature; `src/vendor/peep.js` and `plugin/skills/goose/assets/peep.js` are byte-identical copies, so a new version from the owner replaces all three.
- `design/shell/` and `design/skill-pack/` are owner references like `peep.js`: adapt them, don't restyle them.
- Fonts are bundled locally, because the widget must work offline.
