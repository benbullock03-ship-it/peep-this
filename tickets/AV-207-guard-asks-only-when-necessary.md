---
id: AV-207
title: Guard asks only when absolutely necessary, never on a green push; headless ask becomes a parked owner step
status: open
depends: [AV-205]
---

# AV-207: Fewer asks, and no ask nobody can answer

**Why:** owner decision 7, 21 Dec 2026: "Only ask if absolutely necessary and never on a green push." Research P6: in `claude -p` runs an `ask` nobody can answer ends the run after repeated denials, with a silent block.

**What to build:**
- Audit every `ask` in `plugin/hooks/push-guard.mjs` and `pre-tool.mjs`; keep an ask only where the action is destructive or unrecoverable (force, delete, bulk push, non-auto `gh pr merge`, publisher revisions). A push to main with a green check-gate stamp (AV-205) never asks.
- In headless runs (detect via `CLAUDE_CODE_ENTRYPOINT` or the permission-mode field) an `ask` becomes a deny whose reason names the one exact command to run. The hub files it as a ticket with `owed: you` (see AV-212) instead of a silent block.

**Done when:**
- A green-stamped push to main never asks, interactive or headless.
- A headless ask returns a deny naming the exact command, and a test shows the hub's owed entry is written.
- The audit list (each remaining ask and why) is in Progress; tests cover each; `scripts/check.sh` passes.

**May touch:** `plugin/hooks/push-guard.mjs`, `plugin/hooks/pre-tool.mjs`, hub skill, tests.

**Depends:** AV-205. Links: AV-208, AV-212.
