---
id: AV-195
title: A test that the three peep.js copies are byte-identical
status: done
depends: []
---

# AV-195 — peep.js copies stay identical

Found 20 Dec 2026 (setup cleanup): CLAUDE.md said `design/peep.js`, `src/vendor/peep.js` and `plugin/skills/goose/assets/peep.js` are byte-identical copies; that is a rule a test can hold, so the line now lives in `.claude/rules/design.md` and the test enforces it.

**Done when:** a vitest test hashes the three files (sha256 of the raw bytes) and fails naming the file that differs.
**Self-check:** `npx vitest run <the new test file>`
**May touch:** one new test file under `src/` or `plugin/`
**Stops at:** the art itself; a mismatch found today goes to the owner, not fixed by copying
**Signs off:** the owner

- [x] Test written, red with a changed copy, green on the real files

## Progress

- 22 Dec: `plugin/peep-copies.test.mjs`, taken from the uncommitted 20 Dec work in `C:/Projects/agentview-av198`. The three copies share sha256 `ce030173...b53d`, so nothing goes to the owner.

## Checks

1. pass: the three files are hashed as raw bytes and match; evidence: "are byte-identical to design/peep.js"
2. pass: a changed copy is named; evidence: "names the copy that differs" (one byte added to a temp copy; the art is not touched)

## Done 2026-12-22

`npx vitest run plugin/peep-copies.test.mjs`: 2 passed. Revert: `git revert` the commit titled "AV-195: ...".
