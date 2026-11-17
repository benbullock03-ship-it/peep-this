---
id: AV-140
title: Beta issue template that asks for the counter paste
status: closed
depends: [AV-137]
---

# AV-140: Beta issue template that asks for the counter paste

**What to build:** the open beta is unwatched, so the issue template is where the 9/10 bar gets checked (AV-131 answers 14 and 15).

- [x] `.github/ISSUE_TEMPLATE/beta.md` asks four things: what confused you, how long until your first Jump, whether you used `/peep:ticket` and `/peep:packup` on your own, and your rhythm counter paste (optional)
- [ ] A "confusion" label for triage. The top 3 confusion issues fixed is the wake for AV-115 and AV-116.

**Done when:** a new issue on GitHub offers the beta template with all four prompts.

## Checks

1. pass: `.github/ISSUE_TEMPLATE/beta.md` has valid frontmatter (`name`, `about`, `title`, `labels`) and the four prompts: confusion, time to first Jump, `/peep:ticket` and `/peep:packup` unprompted, rhythm counter paste marked optional; evidence: file read, headings 1 to 4.
2. owed to the owner: a "confusion" label exists on GitHub for triage; evidence: `gh label list` on 2026-11-17 shows only the GitHub defaults (no `confusion`, no `beta`).
3. owed to the owner: a new issue on GitHub offers the beta template with all four prompts; evidence: needs a push, then the New issue page on github.com.
4. pass: build and tests unbroken; evidence: `npm run build` built, `npm test` 41 files / 382 tests passed. Markdown-only change, no Rust run.

## Owed before done

- Create the labels: `gh label create confusion --color d93f0b --description "Something in Peep This confused a beta tester"` and `gh label create beta --color fbca04 --description "Open beta report"`.
- Push `.github/ISSUE_TEMPLATE/beta.md`, then open New issue on github.com and confirm "Beta report" offers all four prompts.

## Decisions taken without a ruling

- Markdown template (`beta.md`, as the ticket names it), not a YAML issue form; the four prompts are headings with a short hint each.
- The template applies a `beta` label; `confusion` is applied by hand at triage, since not every report names a confusion.
- The labels are listed here as owed `gh label create` commands rather than a `.github/labels.yml`, since nothing in the repo syncs one.
- The rhythm counter paste goes in a code block, with a line saying it stays local unless pasted.
