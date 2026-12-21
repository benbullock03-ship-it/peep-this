---
id: AV-202
status: open
---

# AV-202: The stop hook flags a turn that ends by asking the owner to approve something an agent could run

**Why:** on 20 and 21 Dec 2026 the orchestrator ended turns by asking "Can I…?" about actions that owner rules already allowed: releases, deploy keys, ticking drafts. Nothing ran overnight, and the owner was furious ("just fucking run the commands"). Vault Lessons row: 2 hits.

**Done when:**
- The stop hook reads the last assistant message, and a final paragraph that asks for approval ("Can I", "Shall I", "Should I", "Want me to", "Do you want") gets one nudge: "Owner rule: run it yourself unless it needs a secret, UAC, a device, money or a ruling. Do it, or say which of those it needs."
- The nudge fires at most once per turn and never blocks a second time.
- A test covers a question that fires the nudge and a plain report that does not.

**Note:** setup is frozen until 20 Jan 2027 except for the Sunday review, so this waits for that review unless the owner pulls it forward.
