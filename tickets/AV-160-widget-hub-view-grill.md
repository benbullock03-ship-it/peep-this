---
id: AV-160
title: Grill the widget hub view (running agents, owed to you, Hawk Highs)
status: done
depends: [AV-157]
---

# AV-160 — Widget hub view: grill

Grilled by the owner, 4 Dec 2026. Build tickets: AV-161 (look), AV-162 (build).

## Decisions

1. Hub agents show as chicks under the hub session's peep, one per running repo agent, labelled repo and ticket; clicking one shows its current ticket and last commit. They are not sessions and get no peep of their own.
2. Owed to you: a bell with a count on the widget; the flyout lists items oldest first, flagged after 14 days; clicking one opens its row on the ticket hub (AV-156).
3. Hawk: a small hawk mark lights on new Highs or a failed 07:30 run; one flyout line (N Highs, last run, auto pushes today) opens the Hawk page.
4. Starting stays Jump only: owed items get a Jump that copies `/peep:hub go <id>` and focuses the hub session's terminal. The widget never starts or types into a session.
5. Data from watched files, no server or network: `.peep/hub-run.json` (written by /peep:hub, AV-157), `owed.json` (written by the ticket hub generator, AV-156), Hawk's `site/summary.json`; paths from the hub config.
6. Alerts are chick poses only: done happy, red checks worried, needs you waving; the hub peep shows "needs you" when any chick does. No toast, no sound.
7. Generic, off unless a hub config exists; the hawk mark shows only when the config names a Hawk path.
8. Look: 3 small pixel options in the marshmallow style via peep:sneak before any build (AV-161).
