---
id: AV-202
status: blocked
reason: finished as .peep/patches/AV-202.patch; hooks are not changed while other sessions run them
wake: no other session is running, or the Sunday review
---

# AV-202: The stop hook flags a turn that ends by asking the owner to approve something an agent could run

**Why:** on 20 and 21 Dec 2026 the orchestrator ended turns by asking "Can I…?" about actions that owner rules already allowed: releases, deploy keys, ticking drafts. Nothing ran overnight, and the owner was furious ("just fucking run the commands"). Vault Lessons row: 2 hits.

**Done when:**
- The stop hook reads the last assistant message, and a final paragraph that asks for approval ("Can I", "Shall I", "Should I", "Want me to", "Do you want") gets one nudge: "Owner rule: run it yourself unless it needs a secret, UAC, a device, money or a ruling. Do it, or say which of those it needs."
- The nudge fires at most once per turn and never blocks a second time.
- A test covers a question that fires the nudge and a plain report that does not.

**Self-check:** `npx vitest run plugin/hooks/stop-check.test.mjs`
**May touch:** `plugin/hooks/stop-check.mjs` and its test, as a patch file only.
**Stops at:** the live checkout, because other sessions run its hooks.
**Signs off:** the owner.

**Note:** setup is frozen until 20 Jan 2027 except for the Sunday review, so this waits for that review unless the owner pulls it forward.

## Progress

- 22 Dec: built and tested in a throwaway worktree, saved as `.peep/patches/AV-202.patch`, not applied. `git apply --check` passes on `7a58eac`.
- The final paragraph must hold one of the five phrases and a question mark, so "where you can iron" and a question answered earlier in the message do not fire. A failing `scripts/check.sh` is reported first, without the nudge.

## Agent steps

- [ ] At a moment when no other session is running, or at the Sunday review: `git apply .peep/patches/AV-202.patch`, run the self-check, commit. If `git apply` complains about line endings, add `--ignore-whitespace`.

## Decisions taken without a ruling

- Self-check, May touch, Stops at and Signs off were missing and are filled in above.
- The nudge is on for everyone who installs the plugin, as the ticket is written. "Owner rule: run it yourself" is the owner's own rule, not a stranger's. Recommended before the public beta: move it to the owner's own settings, or put it behind a setup key.

## Checks

1. pass: a final paragraph that asks for approval gets the nudge; evidence: "a turn ending in a request for approval is nudged once; a plain report is not (AV-202)", red then green, and the hook run with a real payload printed the nudge and exited 2
2. pass: at most once a turn; evidence: same test, `stop_hook_active: true` gives code 0
3. pass: a plain report does not fire; evidence: same test
4. open: live in the plugin; evidence: waits on the agent step

## Owed before done

- The agent step above.
