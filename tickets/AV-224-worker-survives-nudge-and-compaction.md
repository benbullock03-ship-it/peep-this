---
id: AV-224
title: Workers survive the stuck nudge and compaction
status: done
depends: []
---

# AV-224: Worker survival

**Why:** audit of 21 Dec (vault `Runs/2026-12-21 2015 uninterrupted runs grill.md`, items 14 and 15); owner decision 9. After two failures the tweet nudge told a headless worker to suggest `/clear`, which stops it; after compaction `session-start.mjs` matched only `status: doing`, while the repos use `in-progress`, so a worker lost its ticket.

**What to build:**
- `plugin/hooks/tweet-nudge.mjs`: in a headless (`CLAUDE_CODE_ENTRYPOINT=sdk-*`) or subagent (`agent_id` in the event) session, the two-failure nudge says post a stuck tweet, record it under `## Progress` and move on.
- `plugin/hooks/session-start.mjs`: re-surface tickets in the hub's in-progress set (`IN_PROGRESS` exported from `plugin/hub/hub.mjs`: `in-progress`, `doing`, `started`).

**Done when:** tests show the headless and subagent nudges never say `/clear`, and session start finds `in-progress` and `started` tickets; `bash scripts/check.sh` passes.

**Self-check:** `npx vitest run plugin/hooks/`.

**May touch:** `plugin/hooks/tweet-nudge.mjs`, `plugin/hooks/session-start.mjs`, `plugin/hub/hub.mjs` (export only), their tests, `plugin/hooks/pre-tool.test.mjs`.

**Stops at:** any change to what the push guard or release gate refuses.

**Signs off:** the owner.

## Decisions taken without a ruling

- `tweet-nudge.mjs` repeats pre-tool's one-line `headless` test instead of importing it: `pre-tool.mjs` imports this module while its own top-level await is pending, so a static import back deadlocks the hook (seen once during this ticket, and fixed before commit). `pre-tool.test.mjs` now runs an Edit event through the real hook process so such a cycle fails a test.
- The ticket's status is read with the hub's `frontmatter()`, so session start and the hub agree on what counts as in progress.

## Done 2026-12-21

- Tests "stuck in a headless or subagent run says tweet, record and move on, never /clear (AV-224)" in `plugin/hooks/tweet-nudge.test.mjs`, "finds a ticket in any in-progress status the hub uses, not only doing (AV-224)" in `plugin/hooks/session-start.test.mjs`, and the Edit run in `plugin/hooks/pre-tool.test.mjs`.
