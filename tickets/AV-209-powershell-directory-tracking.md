---
id: AV-209
title: Push guard tracks PowerShell Set-Location, Push-Location and pushd
status: open
depends: [AV-204]
---

# AV-209: PowerShell directory changes in the push guard

**Why:** research P4 (21 Dec 2026): `cdTarget` follows `cd` and `git -C` but not PowerShell `Set-Location`, `Push-Location`, `pushd` or `sl`, so a PowerShell push can be checked against the session's repo instead of the target ("read the wrong repo"). Owner approval to edit the guard is on AV-204.

**What to build:** extend `cdTarget` in `plugin/hooks/push-guard.mjs` to follow those four forms (with `-Path`, `-LiteralPath`, positional, quoted or not). When the target repo cannot be resolved, decide on the push command's own `-C` or the repo named in the remote, never on the session's cwd.

**Done when:**
- One test per form shows the stamp is read from the target repo.
- An unresolvable target falls back as described and a test shows it.
- `scripts/check.sh` passes.

**May touch:** `plugin/hooks/push-guard.mjs`, `plugin/hooks/push-guard.test.mjs`.

**Depends:** AV-204.
