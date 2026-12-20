---
id: AV-195
title: A test that the three peep.js copies are byte-identical
status: open
depends: []
---

# AV-195 — peep.js copies stay identical

Found 20 Dec 2026 (setup cleanup): CLAUDE.md said `design/peep.js`, `src/vendor/peep.js` and `plugin/skills/goose/assets/peep.js` are byte-identical copies; that is a rule a test can hold, so the line now lives in `.claude/rules/design.md` and the test enforces it.

**Done when:** a vitest test hashes the three files (sha256 of the raw bytes) and fails naming the file that differs.
**Self-check:** `npx vitest run <the new test file>`
**May touch:** one new test file under `src/` or `plugin/`
**Stops at:** the art itself; a mismatch found today goes to the owner, not fixed by copying
**Signs off:** the owner

- [ ] Test written, red with a changed copy, green on the real files
