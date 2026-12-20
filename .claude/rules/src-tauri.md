---
paths:
  - "src-tauri/**"
  - "src/**"
---

- Claude Code file formats stay inside `src-tauri/src/source/claude/` behind the `AgentSource` trait, so another agent source never touches the UI.
- The integration install backs up `~/.claude/settings.json` first and never overwrites the user's hooks or statusline, because both are the user's own; uninstall reverses it.
- Test fixtures are anonymised copies of real files (`scripts/anonymise.mjs`), because raw transcripts carry the user's code and words.
- Live checks on the widget: stop the installed `peep-this.exe` first (the single-instance plugin blocks the dev build); POST `/statusline` with header `X-PeepThis-Token` from `%APPDATA%/PeepThis/endpoint.json`; the dev log's `peepthis: snapshot N sessions` lines are evidence of state changes; `claude -p "/peep:<skill>"` in a scratch repo seats that skill's floppy for a few seconds, so poll `get_snapshot` for `skill`.
