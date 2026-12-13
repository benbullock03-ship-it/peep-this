---
id: AV-182
title: Push guard allows /ship and /steward pushes of PR branches where branchProtection is true
status: done
depends: [AV-167]
---

# AV-182 — PR-branch pushes

Owner grill 13 Dec 2026 (decided).

**Done when:** a non-main push is allowed only from a repo whose hub.json entry has `branchProtection: true`; main, Welsh Labour and Hawk are never allowed.
**Self-check:** `npx vitest run plugin/hooks/push-guard.test.mjs`
**May touch:** `plugin/hooks/push-guard.mjs`, its test, `plugin/README.md`
**Stops at:** setting `PEEP_HUB_JSON` and `branchProtection` in the vault's hub.json (owner step, AV-178)
**Signs off:** the owner

- [x] Push of a non-main branch (explicit, `HEAD`, or `-C <dir>`) allowed when the repo has `branchProtection: true`
- [x] Blocked: main or master (including `feat:main`), `--force*`, `--delete`, `--all`, `--mirror`, `--prune`, `--tags`, a repo without the flag, Hawk, Welsh Labour Strategy, a chain containing any blocked push, and any command the guard cannot parse
- [x] Fails closed when `PEEP_HUB_JSON` is unset or unreadable
- [x] Tests: `plugin/hooks/push-guard.test.mjs` "allows a non-main push only from a repo with branchProtection"

## Progress

- 13 Dec: `prBranchPush` and `protectedRepos` in the guard; test; README section.

## Done 2026-12-13

`npx vitest run plugin/hooks/push-guard.test.mjs plugin/pack.test.mjs`: 22 pass.

## Owed before done

- Owner (AV-178): `setx PEEP_HUB_JSON "C:\Projects\Bens Second Brain\.peep\hub.json"`, and `"branchProtection": true` on the vault hub.json entries whose main is protected on GitHub.

## Decisions taken without a ruling

- Decided by the owner: the flag lives in the hub.json entry. The config path comes from `PEEP_HUB_JSON`, because a hook has no other way to find the hub config.
- The guard cannot tell `/ship` from a plain push: any plain non-main push from a flagged repo is allowed. Without a PR open it merges nothing, and main stays protected.
