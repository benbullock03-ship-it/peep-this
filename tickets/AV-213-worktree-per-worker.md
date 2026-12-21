---
id: AV-213
title: Hub gives each worker its own git worktree, or one writing session per repo
status: open
depends: []
---

# AV-213: No two workers writing in one checkout

**Why:** owner decision 14, 21 Dec 2026: the hub runs "one writing session per repo, or a git worktree per worker". Recommended: a worktree per worker (research: Cherny, Willison and Anthropic's `--worktree`, `.worktreeinclude`). Sessions sharing a checkout have mixed up commits and stamps before (see the global commit rule).

**What to build:** the hub starts each worker in `git worktree add` under a per-run folder, and copies the repo's untracked assets it needs through a `.worktreeinclude`-style list in hub setup. Known case: datamapuk needs its gitignored `data/` (gb.db, slice.db, 10 GB), `venv/`, `node_modules/` and `local.env`; copying is too heavy, so link them (junction on Windows, via PowerShell) read-only where the worker only tests, and keep data-writing jobs on the server (HK-72). The worker's branch merges back through the orchestrator's one landing step; cleanup removes the worktree. Repos that cannot be linked safely fall back to one writing session per repo.

**Done when:**
- Two workers on one repo run in separate worktrees, each stamping its own HEAD; both land without a clash.
- The setup lists the untracked assets per repo; datamapuk's links are recorded in Progress with what could not be linked.
- Cleanup leaves no stray worktree; tests cover add, link and remove; `scripts/check.sh` passes.

**May touch:** hub scheduler and setup schema, `plugin/skills/hub/SKILL.md`, `plugin/skills/ticket/SKILL.md`, tests.

**Depends:** none. Links: AV-205 (stamps are per HEAD), AV-211, HK-72.
