---
id: AV-147
title: Health report recommendation cards with explainers and fix prompts
status: closed
depends: [AV-120]
---

# AV-147: Health report recommendation cards with explainers and fix prompts

**What to build:** the owner wants `/peep:goose health` to make actionable recommendations the way Matt Pocock's `improve-codebase-architecture` does, kept in Peep's teaching voice (owner, 2026-11-17). Today a candidate card is files plus one line and a pattern card; nothing says what to do or how to ask Claude to do it.

- [x] Each candidate card becomes a recommendation card: **Files**, **Problem**, **Solution** (plain English, no interface design yet), **Benefits** (locality, leverage, and how tests improve), a **before / after** diagram, and a strength badge `Strong`, `Worth exploring` or `Speculative`. Vocabulary from the `codebase-design` skill (module, interface, depth, seam, adapter, leverage, locality, deletion test); domain names from `CONTEXT.md`
- [x] Each card carries its pattern's explainer in more depth: why it hurts in this repo (2 to 4 sentences tied to the card's files), the ELI5, and the source with chapter or paper, from `plugin/references/patterns.md` (extended with a longer "why" per pattern)
- [x] Each card has a copy-and-paste prompt to fix it, with a copy button: a self-contained prompt naming the files, the problem, the target shape and the checks to run, ending in the repo's rhythm (e.g. "grill me first with /peep:qt, then write tickets"). Prompts never ask Claude to start editing without a read-back
- [x] A **Top recommendation** section at the end: which card first and why
- [x] ADR conflicts: a card contradicting an ADR in `docs/adr/` shows only when the friction warrants reopening it, with a callout naming the ADR
- [x] Offline and single-file as now: diagrams are inline SVG or CSS, no Tailwind or Mermaid CDN (the pack's no-network rule)
- [x] `candidates.json` keeps `cards[].pattern` so the Learned list still reads it; new fields are additive
- [x] `report.test.mjs` covers the new card fields, the copy prompt and the offline check

## Rulings (grill 2026-11-17)

1. Fix prompt: names files, problem and target shape, then runs `/peep:qt` on it so the interface is decided before code; tickets follow. No direct-edit prompt.
2. Diagram: inline SVG module boxes and arrows in the report's pixel style; shallow modules thin, the deepened module one thick box. No library.
3. Cards: up to 5, strongest first.
4. Explainer: 2 to 4 sentences on why it hurts in these files, the pattern's ELI5 and its source with chapter, folded under "Explain like I'm 5" as on the Learned page.
5. Strength: `Strong` = in a 30-day hot spot, deletion test concentrates, and tests get a better surface; `Worth exploring` = two of three; `Speculative` = one.
6. Speculative cards sit after the Top recommendation, collapsed under "Long shots (n)".
7. Rejection: the prompt ends with "if we don't do it, add a `Considered, rejected: <why>` line to the area note"; health already skips those. No ADR offer.
8. Widget: no change; copy buttons live on the page only (AV-131 churn rule).

**Done when:** `/peep:goose health` on this repo shows recommendation cards with problem, solution, benefits, before/after, strength, explainer with source and a working copy prompt, and the owner confirms they are actionable.

## Checks

1. pass: each recommendation card renders Files, Problem, Solution, Benefits, a before/after inline SVG and a `Strong`/`Worth exploring`/`Speculative` badge; evidence: report.test.mjs "health keeps candidates.json additive..." (fields, badges from signals); Playwright DOM assert on this repo's `.peep/graph/health.html`: 5 cards, each with the 4 dt rows, 2 SVGs, 1 deep box and a badge; `.playwright-mcp/av147-health-1280-dark.png` (rendered in light theme), `.playwright-mcp/av147-rec0-375-dark.png`
2. pass: each card folds "Explain like I'm 5" with a 2 to 4 sentence why tied to its files, the pattern's lesson and longer why, its ELI5 and source with chapter; patterns.md has a "Why it hurts" list; evidence: map.test.mjs "parsePatterns reads the six pattern rows..." (every pattern has a why), report.test.mjs (hurts, eli5, source, patternWhy), Playwright: the fold opened on rec-1 shows `Source: Feathers, <i>Working Effectively with Legacy Code</i>, ch. 2`
3. pass: each card has a copy prompt naming files, problem, target shape and checks, asking for a read-back before any edit, then `/peep:qt`, and ending with the `Considered, rejected:` line in the card's area note; evidence: report.test.mjs "the fix prompt names...", Playwright click on `#rec-0 .go-copy` showed "Copied" and `navigator.clipboard.readText()` returned the full prompt ending in `kb/backend.md.`
4. pass: up to 5 cards strongest first, Top recommendation after them, Speculative cards collapsed under "Long shots (n)"; evidence: report.test.mjs (6 cards in, 5 kept as Strong, Worth exploring, Speculative x3; `top` follows its card), Playwright: `.go-main` order lead, grid, Recommendations, top, `Long shots (1)` holding rec-4
5. pass: a card with an `adr` field carries it to the page, rendered as a callout naming the ADR; evidence: report.test.mjs (`adr: "0003: hold"` on the page data); no card on this repo contradicts an ADR, so none shows in the browser
6. pass: single-file and offline; evidence: report.test.mjs (no `http(s)` src/href, `cdn.`, `@import` or remote `url(`), Playwright network list = only `health.html`, console = only the favicon 404 from the throwaway server
7. pass: candidates.json keeps `cards[].pattern` and every field; new fields are additive; evidence: report.test.mjs (patterns and fields kept on the ranked file), `cargo test` 439 + 17 passed (learned.rs tests included)
8. pass: build and tests pass; evidence: `npm run build` built, `cargo check` finished, `npm test` 41 files 382 tests passed, `cargo test` 439 passed 1 ignored + 17 passed
9. pass: owner, 2026-11-17: "looks great I like the repo health thing"

## Decisions taken without a ruling

- The page's separate "Patterns" section is gone; each pattern's explainer now lives in its card's fold, and `patternCards` was removed.
- `report.mjs` sets `badge` from a card's `signals` (ruling 5), sorts strongest first, keeps 5 and moves `top` with its card; candidates.json is saved ranked, every field kept.
- The `hot` signal means a card file changed more than 10 times in 30 days (health's hot-spot threshold), not only the top-5 rows.
- `report.mjs` writes the fix prompt from the card fields, so every prompt has the same tested shape; the model does not write it.
- The rejection line names `kb/<area>.md` for the first card file inside a setup area, else "the area note".
- New card fields (`signals`, `hurts`, `benefits`, `after.deep`, `topWhy`) are documented in goose `references/health.md`, not `ducks/references/report.md`, which was outside this ticket's files.
- The copy button falls back to a selected textarea and `execCommand('copy')` when `navigator.clipboard` is missing or refused (file:// pages).
- `report.test.mjs` is a Vitest file, so it runs with `npx vitest run plugin/skills/goose/scripts/` (and inside `npm test`), not `node --test`.
- Sources with `*title*` markdown render the title in italics on the page.

## Done 2026-11-17

Owner confirmed the cards ("looks great"). `plugin/skills/goose/scripts/report.mjs` `strength`/`rankCandidates`/`fixPrompt`/`recommendations`, `report-client.js` cards, `references/health.md`, `plugin/references/patterns.md` whys; `report.test.mjs`; `.peep/graph/health.html` on this repo.
