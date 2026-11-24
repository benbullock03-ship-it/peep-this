---
id: AV-115
title: Earned cosmetics and the supporter toggle
status: done
depends: [AV-113, AV-114]
---

# AV-115 — Earned cosmetics and the supporter toggle

**What to build:** The six new accessories unlock for the picker. Nothing is bought, lost or random; the free set and hashed identity are never locked.

- [x] Milestones detected locally: first Pack Up, first Ducks with 0 loose, 10 tickets closed, first Coderot with 0 survivors, first architecture candidate acted on (from `.peep/runs`, ticket statuses and skill run events)
- [x] Unlock shows once as a bubble on the session that earned it, with the habit it teaches; then lives in the AV-113 picker
- [x] Tray About: honour-code toggle "I supported Peep" unlocks the supporter accessory; no server, no check
- [x] Unlocks stored in widget settings, never revoked
- [x] Vitest for each milestone rule (cargo tests, see decisions)

**Done when:** each milestone unlocks its accessory once on its fixture, the toggle unlocks the supporter one, and all six appear in the picker; the owner confirms.

## Decisions taken without a ruling

- The rules live in the backend (`src-tauri/src/earned.rs`, wired in `store.rs`), since the backend owns all truth; so each rule's test is a `cargo test` (`earned::tests`, `store::tests::each_milestone_unlocks_once_on_the_session_that_earned_it`, transcript fixture `legacy/transcripts/earned.jsonl`). Vitest covers the bubble rule and the picker (`tip.test.ts`, `look.test.ts`).
- Unlocks are `learned.unlocked` in `settings.json` (unlock order, append only) and reach the frontend as `Snapshot.unlocked`; the bubble is `Session.unlock`.
- Packed: a session's first `/peep:packup` (the rhythm counter's Pack Up), or a repo whose `.peep/runs` has `packup` of 1 or more, shown on that repo's first live session.
- Clear: the transcript line `peep ducks: 0 loose ends` (Ducks' clean header). Spotless: a `Coderot:` header with more than 0 mutants and `0 survivors`. Both from live transcript reads only, main session only, after a Peep skill ran.
- Ten: the rhythm counter's tickets closed through `/peep:ticket` reaching 10, shown on the session linked to the tenth closing; closings before AV-137 do not count.
- Architect: a `/peep:qt` started when the session's last Peep skill was Goose and its last `next:` line was `/peep:qt …` (health's top pick). Sneak Peep's `/peep:qt` hand-off does not count.
- The unlock bubble follows tip rules (idle or done only, after a nudge, before a tip); "Got it" or the next prompt clears it; an unseen bubble is lost on a widget restart, the unlock is not.
- Bubble text is the habit plus "New in Make it yours.", kept to three bubble lines at 360px.
- The tray item is a check item that, once ticked, stays ticked and disabled: never revoked. The locked hint on Make it yours points to it.
- No progress counts on locked cells (AV-130 left them for this ticket; not in the checklist).

## Owed before closed

- Live: tick tray About, "I supported Peep" under `npm run tauri dev` and see the supporter accessory unlock; see one real unlock bubble.
- `docs/spec.md` §5.3 types lack `unlock`/`unlocked` (that section was already behind).
