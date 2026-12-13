---
id: AV-177
title: Peep as a private git plugin marketplace, and HARNESS-REVIEW.md
status: todo
depends: [AV-158, AV-165, AV-167, AV-168, AV-171]
---

# AV-177 — Private marketplace and the harness review

Owner grill 13 Dec 2026.

- [ ] `marketplace.json` for a private git marketplace listing the plugin pinned by `sha` (the repo's existing `.claude-plugin/marketplace.json` stays for the public beta); `docs/private-marketplace.md` says how to add it from a private repo and how to bump the pin
- [ ] `claude plugin validate .` and `claude plugin validate plugin` run in the repo's checks (`npm run validate`, or the nearest script) where the CLI exists, and a test checks both manifests parse and the pin is a 40-hex sha
- [ ] `HARNESS-REVIEW.md` at the repo root: a checklist to re-test each hook (stop-check, push-guard, session-start, format-edit, tweet-nudge) and `/goal` on every new model generation, with the command per item and where to record the result
- [ ] Installing it into `~/.claude` is the owner's step (AV-178)
