---
id: AV-162
title: Widget hub view: chicks, owed bell, hawk mark, Jump to /peep:hub
status: done
depends: [AV-156, AV-157, AV-161]
---

# AV-162 — Widget hub view

**What to build:** AV-160's decisions in the widget, in AV-161's picked look.

- [x] Rust: read the hub config; watch `.peep/hub-run.json`, `owed.json` and Hawk's `site/summary.json`; no network. With no hub config, nothing in this ticket shows
- [x] Chicks under the hub session's peep, one per running agent (repo, ticket); click shows current ticket and last commit; poses for done, red checks and needs you; the hub peep shows needs you when any chick does
- [x] Owed bell with count; flyout list oldest first, flagged after 14 days; click opens the ticket hub row; Jump copies `/peep:hub go <id>` and focuses the hub session's terminal
- [x] Hawk mark lit on new Highs or a failed 07:30 run; flyout line with N Highs, last run, auto pushes today, opening the Hawk page; hidden when the config has no Hawk path
- [x] No toast or sound
- [x] Tests for the file readers on fixtures (missing, malformed, empty): `src-tauri/src/hub.rs`, `src/hubView.test.ts`
- [x] Live check 14 Dec: both demo views loaded under vite and read in Playwright screenshots (vault `.playwright-mcp/av162-hub1.png`, `av162-hubattn.png`): chicks per agent, owed bell 4, Hawk 2 mark, HK-18 red pose in hub=1, TIM-36 needs-you in hub=attn; no console errors beyond a favicon 404. Original step: Live check with peep:shoot on a fixture hub-run.json (`npx vite`, then `/?demo&hub=1` and `/?demo&hub=attn`) | as: claude | check: `npx vitest run src/hubView.test.ts`

## Progress

- 13 Dec: Rust readers (`hub.rs`), store wiring, hub view (`hubView.ts`, `hubArt.ts`), demo fixtures, styles; the full build, vitest and cargo suites pass. Left: the shoot screenshots.
