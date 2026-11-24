---
id: AV-144
title: Approval card in the strip flyout
status: closed
depends: []
---

# AV-144: Approval card in the strip flyout

**What to build:** CLAUDE.md "Waiting while collapsed" says the approval card mounts in the flyout when the widget is in `strip`. It does not: `src/flyoutPage.ts` line 57 is only a comment, and the AV-137 live check (2026-11-17) found no card and no Allow button in strip mode or its flyout; it had to switch to panel to approve. Inline approvals are on the v1 cut line, and the widget launches in `strip`.

- [x] A held `PermissionRequest` for a session shows its approval card in that row's flyout while the widget is in `strip`, with the same tiers as the panel card (`safe` one click, `shell` with the full command, `destructive` hold 1s)
- [x] Deciding from the flyout goes through the same `decide_approval` path and logs to the trail
- [x] Release rules unchanged: about 60s, or at once when that terminal is focused
- [x] A test for mounting the card in the flyout page

**Done when:** in `npm run tauri dev` in `strip` mode, a held permission request flies out with its card, and a real click on Allow delivers `allow` to the hook.

## Decisions taken without a ruling

- The flyout window is `focusable(false)` (src-tauri/src/flyout.rs), so typed input never reaches it: the flyout card hides "Deny with reason" and the key hints. Deny with reason stays on the panel card and the keyboard inbox.
- The flyout has no child rows, so its card lists every held request of the session, subagents' included (`flyPending` in src/flyout.ts).
- No DOM test environment in the repo (vitest runs in node): the mount test covers `flyPending`, the function that picks what mounts; the DOM mount is proven live.

## Checks

1. pass: a held request's card mounts in the flyout in `strip`; evidence: live run 2026-11-17, `npm run tauri dev` in `strip`, throwaway `claude --permission-mode default` asking `mkdir av144b`; flyout showed the card (Bash, SHELL tier, full command, Allow/Deny, Deny with reason hidden) beside the strip in a screen capture
2. pass: a real click on Allow in the flyout delivers `allow` to the hook and logs to the trail; evidence: CDP `Input.dispatchMouseEvent` on Allow (`elementFromPoint` hit "Allow"), `av144b` created, session went to `success`, `trail_log` has `Bash mkdir av144b, shell, allowed`
3. pass: release rules unchanged; evidence: backend untouched, `cargo test approve` 22 passed
4. pass: test for what mounts in the flyout; evidence: `flyPending` tests in src/flyout.test.ts, `npm test` 390 passed

