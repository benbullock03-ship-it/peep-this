---
paths:
  - "plugin/**"
  - ".claude-plugin/**"
  - "private-marketplace/**"
---

- `plugin/` in the main checkout is the live Peep plugin (a directory marketplace) loaded by every session on this machine, so change it in a worktree; it goes live when the owner merges.
- `claude plugin eval` can't run here, because Windows has no sandbox for its Bash grant; `npm run evals` runs headless Haiku on `plugin/evals/fixtures/` instead, at about $0.1 a run.
