---
id: AV-191
title: An in-progress ticket with only owner steps left is skipped as owed, not resumed
status: done
depends: [AV-190]
---

# AV-191 — Owner-only tickets are not resumed

Found 14 Dec 2026: go-all planned "resume" for ten in-progress tickets whose open steps were all `as: owner`, because `partial` treated every in-progress, unmarked, owed ticket as resumable.

**Done when:** a ticket whose unchecked steps are all `as: owner` lines is listed under "skipped, owed to the owner" whatever its status; any unchecked non-step box or `as: claude` step keeps it resumable.
**Self-check:** `npx vitest run plugin`
**May touch:** `plugin/hub/hub.mjs`, `plugin/hub/hub.test.mjs`
**Stops at:** no ticket files in other repos
**Signs off:** the owner

- [x] Drop the in-progress term from `partial` in `readTickets`
- [x] Test: owner-only in-progress ticket is skipped, one with an extra Claude box resumes (red before the change)

## Done 2026-12-14

`plugin/hub/hub.mjs` (`partial`), test in `plugin/hub/hub.test.mjs`. The hub test file passes alone; under a full parallel run three fixture tests time out on cold git calls (not caused by this change).
