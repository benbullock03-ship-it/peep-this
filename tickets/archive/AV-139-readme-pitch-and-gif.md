---
id: AV-139
title: README pitch and GIF
status: closed
depends: [AV-129]
---

# AV-139: README pitch and GIF

**What to build:** the README's first screen is the pitch line "it tells you what to do next" and a 10-second GIF of the signpost Jump and an inline approval (AV-131 answer 12).

- [x] Record the GIF from `npm run tauri dev`: the signpost suggests a step, then the Jump, then an approval card is answered. About 10 seconds, looping.
- [x] README top: name, pitch line, GIF, one-line install (the marketplace path from AV-138)
- [x] GIF file under 5 MB, with an ASCII filename

**Done when:** the README's first screen shows the line and the GIF, and the GIF plays both steps within 10 seconds.

## Checks

1. pass: README's first screen has the name, the pitch line, the GIF and a one-line install from AV-138; evidence: `README.md` lines 1 to 11
2. pass: the GIF shows the signpost (`Next: /peep:ticket AV-12`), the Jump (command at the terminal prompt), then a SHELL approval card answered with Allow, ending on `Next: /peep:packup`; 9.4 s, 141 frames, NETSCAPE2.0 loop; evidence: frames re-extracted with ffmpeg and read back by Big Peep
3. pass: the GIF is under 5 MB with an ASCII filename; evidence: `docs/peep-this-demo.gif` is 74,651 bytes
4. pass: everything below the new top section is unchanged; evidence: `git diff README.md` has 8 insertions, 0 deletions
5. pass: build and tests green; evidence: `npm run build` ok, `npm test` 390 passed (no Rust changed)

## Done 2026-11-17

`README.md` top section and `docs/peep-this-demo.gif`. Recorded from the dev build binary on a scratch profile with a staged session (see decisions), not under `tauri dev`. The owner judges the GIF and how the first screen reads on GitHub.

## Decisions taken without a ruling

- The GIF was recorded from the `target/debug` build of the dev run (copied to the scratchpad, vite serving the frontend), not under `tauri dev`. Another session's Rust edits kept restarting `tauri dev` in the middle of takes.
- The demo ran on a scratch profile (`CLAUDE_CONFIG_DIR` and `APPDATA` in the scratchpad) with a fake session file, hook POSTs and a transcript `next:` line. The real `~/.claude` was only read (its settings copied so the integration reads as installed).
- The repo shows as `W:\shop-app`, a `subst` drive (since removed), so no home path appears on the approval card.
- The terminal is a plain console running a stand-in script that echoes `/peep:*` from the clipboard to show the paste. The widget never typed into it.
- Once the Jump has run, the session file points at a windowless stand-in PID, so the focused terminal does not release the approval at once (focus.rs falls back to any Windows Terminal window). A real user moves on from the terminal while Claude works.
- 1 s of signpost idle after the Jump was cut, so the take fits in 9.4 s. Nothing else was cut and the frames were not sped up.
- The install line joins AV-138's two commands with `&&`, so it fits on one line.
- No captions on the GIF. The pitch line and the alt text say what it shows.
