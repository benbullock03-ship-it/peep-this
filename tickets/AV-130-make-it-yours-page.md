---
id: AV-130
title: Make it yours page
status: done
depends: [AV-126]
---

# AV-130 — Make it yours page

**What to build:** One settings page in the panel, per `design/make-it-yours/` (Question Time 2026-11-16).

- [x] Peep look: the AV-113 colour and accessory override with a live 96px preview
- [x] Alerts: toast on or off, the AV-111 sound switch, theme
- [x] Pack for this repo (the open row's repo): each skill on or off (`skills.off`), `qt.round`, `shoot.widths`
- [x] The backend writes only those preference keys in `<repo>/.peep/setup.md`, keeping every other line and key byte for byte; a key at its default is removed, as Walk does. No setup file: the section shows one line and a Jump for `/peep:walk`, and writes nothing
- [x] Existing settings move here; the old settings view goes. Walk's tour names the page
- [x] `cargo test`: setup round trip (unknown keys and body kept, default removes the key, missing file writes nothing). Shoot `?demo` both themes

**Done when:** switching a skill off on the page adds it to `skills.off` in that repo's setup with the rest of the file unchanged, the peep preview follows the pickers, and the owner confirms in `npm run tauri dev`.

## Decisions taken without a ruling

- The page targets the open row's session and repo; with no row open, the top row's. It is picked when the page opens, so it does not follow the list as it re-sorts.
- Leftover settings (approval trail, both hotkeys, away after, Haiku summary, moods, context nudge, auto-allow rules, decision log) sit in a fourth "More" section under the three designed ones (design SPEC decision 8); their switches use the page's switch rows, the hotkeys keep their Save button.
- The open row's "Change peep" picker is gone (`src/picker.ts` deleted); the look is picked on this page only.
- Theme keeps the "follow Windows" choice: three parts, auto / dark / light, instead of the design's two.
- The AV-111 single switch is split into "Sound on waiting" (`alertSound`) and "Sound on error" (`alertSoundError`, which takes `alertSound`'s value until set), per the design; the toast switch is new, `alertToast`, on by default. Commands `alert_prefs` / `set_alert_pref` replace `alert_sound` / `set_alert_sound`.
- Writes go through `set_repo_pref` only for a live repo root; `shoot.widths` counts as default when it equals the setup's `widths` (else 375, 1280). A new key is added just above the closing `---` in the file's own line ending.
- "Set it up" Jumps `/peep:walk` (this ticket) rather than the design's `/peep:ducks`.
- No save time is stored, so Alerts and Pack start with an empty header slot; Look starts with "from project" or "picked".
- Locked earned accessories show the hint without a progress bar; counts come with AV-115, which only needs to pass its unlocked ids through `looks.accessories()`.
- Accessory cells shrink to about 42px: the app's panel is narrower than the design's 360px and the 7-column grid would otherwise scroll sideways.
- The tray and disk box still show switched-off disks (design SPEC §04.3 says they leave that repo's tray); not in this ticket's checklist, left for a follow-up.
- Tray menu item and header button are renamed "Make it yours". `docs/spec.md` §3.6 updated for the three switches by the orchestrator.

## Owed before closed

- Live: switch a skill off under `npm run tauri dev` and check `<repo>/.peep/setup.md` gains `skills.off` with the rest unchanged.
- Follow-up candidate: switched-off disks leave that repo's tray and disk box (design SPEC §04.3).
