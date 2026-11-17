---
id: AV-144
title: Approval card in the strip flyout
status: doing
depends: []
---

# AV-144: Approval card in the strip flyout

**What to build:** CLAUDE.md "Waiting while collapsed" says the approval card mounts in the flyout when the widget is in `strip`. It does not: `src/flyoutPage.ts` line 57 is only a comment, and the AV-137 live check (2026-11-17) found no card and no Allow button in strip mode or its flyout; it had to switch to panel to approve. Inline approvals are on the v1 cut line, and the widget launches in `strip`.

- [ ] A held `PermissionRequest` for a session shows its approval card in that row's flyout while the widget is in `strip`, with the same tiers as the panel card (`safe` one click, `shell` with the full command, `destructive` hold 1s)
- [x] Deciding from the flyout goes through the same `decide_approval` path and logs to the trail
- [x] Release rules unchanged: about 60s, or at once when that terminal is focused
- [x] A test for mounting the card in the flyout page

**Done when:** in `npm run tauri dev` in `strip` mode, a held permission request flies out with its card, and a real click on Allow delivers `allow` to the hook.

## Decisions taken without a ruling

- The flyout window is `focusable(false)` (src-tauri/src/flyout.rs), so typed input never reaches it: the flyout card hides "Deny with reason" and the key hints. Deny with reason stays on the panel card and the keyboard inbox.
- The flyout has no child rows, so its card lists every held request of the session, subagents' included (`flyPending` in src/flyout.ts).
- No DOM test environment in the repo (vitest runs in node): the mount test covers `flyPending`, the function that picks what mounts; the DOM mount is proven live.

## Checks

1. owed to the owner: a held request's card mounts in the flyout in `strip`, same tiers as the panel card; evidence: code uses the panel's `createCards` (src/flyoutPage.ts), live screenshot not taken
2. owed to the owner: a real click on Allow in the flyout delivers `allow` to the hook and logs to the trail; evidence: the card calls `decide_approval` like main.ts, live click not taken
3. pass: release rules unchanged; evidence: backend untouched, `cargo test approve` 22 passed
4. pass: test for what mounts in the flyout; evidence: `flyPending` tests in src/flyout.test.ts, `npm test` 390 passed

## Owed before done

- Live check, not run because the AV-139 session was recording its GIF on the running widget and vite (2026-11-17): `npm run tauri dev`, widget in `strip`, a throwaway `claude` in a scratch repo asks to run a shell command; the flyout shows the card, and a CDP `Input.dispatchMouseEvent` click on Allow lets the command run and adds a trail entry.
