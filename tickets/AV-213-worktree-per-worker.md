---
id: AV-213
title: Hub gives each worker its own git worktree, or one writing session per repo
status: in-progress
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

## Progress

- `plugin/hub/worktree.mjs`: `addWorktree` (branch `peep/<worker>` under a per-run folder; folders in `link` joined as junctions, files and `copy` paths copied; a manifest records the links), `land` (rebase on the repo's branch, fast-forward), `removeWorktree` (unlinks junctions first so their targets survive, then `git worktree remove`, prune, delete the branch). CLI `add | land | remove`.
- Setup schema: optional `worktree: { link, copy }` per project in hub.json (example config, hub skill section 0); `false` or absent keeps one writing session per repo. Hub skill section 2 step 3 and the ticket skill describe the flow.
- Test `worktree.test.mjs`: two workers in one temp repo get separate worktrees, each check-gate stamp holds its own HEAD, both land in order with no clash, cleanup leaves one worktree, no `peep/*` branch and the linked data intact. `bash scripts/check.sh`: all legs passed (336 tests).
- datamapuk (read-only look, 21 Dec): `data/` is wholly untracked (gb.db, slice.db, tiles, raw...): link. `venv/`, `node_modules/`, `frontend/node_modules/`: link. `.env` (no `local.env` exists): copy. Could not link read-only: a junction shares writes, so SQLite WAL files from a worker's tests land in the main `data/`; data-writing jobs must stay on the server (HK-72). Its entry would be `"worktree": { "link": ["data", "venv", "node_modules", "frontend/node_modules"], "copy": [".env"] }`.

## Decisions taken without a ruling

- Worktrees go under `<home>/.peep/worktrees/<run stamp>/<ticket>`, outside every repo, so no repo's status shows them.
- Junctions, not copies, for folders (Node's `symlinkSync(..., "junction")` needs no admin and no PowerShell); files are copied because file symlinks need admin on Windows.
- Landing is rebase then `merge --ff-only`; a conflict stops and the ticket goes on the failed list rather than an automatic merge.

- 22 Dec: first use on a real repo. The Peep This hub worker ran in `C:/Projects/agentview-worktrees/av-run-2212` with `node_modules` joined in, and `worktree.mjs land` fast-forwarded main to `7a58eac` (AV-199, 195, 196, 200), then pushed. A second worktree for AV-202 was added and removed; `git worktree list` no longer shows it and the main `node_modules` is intact. Only one worker wrote at a time, so the two-worker line stays open.

## Agent steps

- [ ] The orchestrator adds the `worktree` entries to the vault's `hub.json`: datamapuk's above, and for Peep This `"worktree": { "link": ["node_modules"] }`, because its `plugin/` is live and `.claude/rules/plugin.md` already asks for a worktree.
- [ ] On the next run, start two workers on one of those repos at once, land both, and record the two hashes here.

## Owed before done

- The two agent steps above.
