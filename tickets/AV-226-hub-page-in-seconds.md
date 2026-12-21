---
id: AV-226
title: Hub page finishes in about 10 s, not 68 s
status: done
depends: []
---

# AV-226: Hub page speed

**Why:** on 21 Dec the vault's ticket refresh timed out its 60 s page step, so the owner was shown a page 11 hours old. `hub.mjs page` took 68 s wall with almost no CPU: waiting on git and gh.

**What to build:**
- `plugin/hub/hub.mjs`: ticket ages come from one `git log --name-only` per ticket folder (`addDates`); `--follow` remains only for files that call does not list (renamed or untracked). That was about 55 s of the 68 s (datamap.uk alone 26 s).
- `plugin/hub/extras.mjs` and `hub.mjs`: the per-repo `gh` gate reads run concurrently (async `ghGate`), each call keeping its 8 s timeout; a call that hangs leaves `prs: null` / `protection: "?"` and the page still renders. The page does not show gate detail today, so nothing is dropped from it.

**Done when:** `node plugin/hub/hub.mjs page <vault>/.peep/hub.json` finishes under 20 s on this machine; tests cover `addDates` and a hung `gh`.

**Self-check:** `npx vitest run plugin/hub/hub.test.mjs plugin/hub/extras.test.mjs`.

**May touch:** `plugin/hub/hub.mjs`, `plugin/hub/extras.mjs`, `plugin/hub/hub.test.mjs`, `plugin/hub/extras.test.mjs`.

**Stops at:** any change to what the page shows.

**Signs off:** the owner.

## Done 2026-12-21

- Page run before: 68 s (no-gh 38 s); after: about 10 s with gh, about 6 s with `--no-gh`.
- Tests: "addDates" in `hub.test.mjs`; hung-gh case added to the gate test in `extras.test.mjs`.
