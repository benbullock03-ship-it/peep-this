---
id: AV-128
title: Floppy motion and step progress
status: done
depends: [AV-124, AV-126, AV-127]
---

# AV-128 — Floppy motion and step progress

**What to build:** The seated floppy moves and shows which step its skill is on, per `design/skill-pack-3/` (Question Time 2026-11-16).

- [x] Insert when the skill starts, the existing eject when it ends; drive light lit while it runs, blinking only while the session is `working`
- [x] Backend: read each skill's `steps:` from the installed plugin's `SKILL.md` frontmatter and track the current step from the AV-124 signal; `Session` gains the step list and current index in the snapshot. Unknown or missing steps: floppy with no progress, never an error
- [x] Row (16px floppy): progress as the design specifies. Open row (32px): progress plus the current step's name
- [x] Stepped motion per the spec; reduced motion shows end states
- [x] `cargo test` for step tracking (start, advance, skill end, unknown step); Vitest for the progress view; Shoot `?demo` both themes

**Done when:** running `/peep:ducks` shows insert, each step advancing, then eject, on the row and the open row; the owner confirms in `npm run tauri dev`.

## Decisions taken without a ruling

- Steps are read from the plugin folder the widget installs from (`install::Paths::plugin_dir`: repo `plugin/` in dev, the bundled copy in release), not from Claude Code's versioned plugin cache. It is the same content, with no version folder to resolve.
- A `steps:` list longer than 6 counts as no steps, because the face has room for only 6 pips. An unreadable SKILL.md or one with no list does the same.
- `step` is 0 from the moment the skill starts, so frame 5 shows step 1 as current (SPEC §01.6). A `peep step:` name that is not in the list changes nothing. A step can move backwards when the skill reports it.
- The step index survives a second Skill call for the same skill. A new `/peep:` prompt starts at step 1 again.
- The finished hold (§05) runs only when the turn stops normally (`success`) on the last step. Stopping on any earlier step, an error or the session ending ejects at once with no hold.
- The light is never off while seated. The widget has no seat-before-pickup state (the 60s Jump window), so the light is off only during eject.
- The step label is removed when the eject starts. The pips clear on the pop frame, and the face is removed on the last frame.
- The empty tray slot (§01.7) and the tray lift frame are built. The lift plays only when the disk seats on a row that was empty. Tweet has no tray cell, so it has no slot.
- Drive sprites are copied byte for byte to `src/assets/drive/`. Only cell 5 (empty slot) is used, because the lamp and pips are drawn in CSS per drive.css.
- `?demo` gives qt, shoot and ticket their real step lists. Each demo step that keeps a skill running moves it on one step, so the hold can show on the last step. tweets-16 shows the light with no pips.
