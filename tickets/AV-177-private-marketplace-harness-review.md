---
id: AV-177
title: Peep as a private git plugin marketplace, and HARNESS-REVIEW.md
status: done
depends: [AV-158, AV-165, AV-167, AV-168, AV-171]
---

# AV-177 — Private marketplace and the harness review

Owner grill 13 Dec 2026; the HARNESS-REVIEW.md checklist is confirmed by the owner.

- [x] `private-marketplace/.claude-plugin/marketplace.json` lists the plugin pinned by `sha` (the repo's `.claude-plugin/marketplace.json` stays for the public beta); `plugin/README.md` "Private marketplace" says how to use it and bump the pin
- [x] `claude plugin validate` runs on `.`, `plugin` and `private-marketplace` as `npm run validate` (in the CLAUDE.md commands table), and a test checks the manifests parse and the pin is a 40-hex sha
- [x] `HARNESS-REVIEW.md` at the repo root: a checklist to re-test each hook and `/goal` on every new model generation, with the command per row and a log table
- [x] Installing it into `~/.claude` is the owner's step (AV-178)

## Progress

- 13 Dec: `npm run validate` run with Claude Code 2.1.341: all three pass. Manifest, checklist, README section, `plugin/manifests.test.mjs` written.

## Done 2026-12-13

`private-marketplace/.claude-plugin/marketplace.json`, `HARNESS-REVIEW.md`, `package.json` `validate`, `plugin/manifests.test.mjs`, `plugin/README.md`. Evidence: `claude plugin validate` printed "Validation passed" for each of the three folders.

## Decisions taken without a ruling

Recommended; owner may overrule.
- The marketplace file lives in `private-marketplace/` in this repo as a template to copy into the private marketplace repo; its `git-subdir` source points at the existing GitHub repo URL (private repos need the owner's git credentials when installing).
- The pinned sha is the commit current when written (36b08d0); it goes stale by design and is bumped by hand.
- `npm run validate` is not part of `npm test` (the `claude` CLI may be absent on other machines).
