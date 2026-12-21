---
id: AV-209
title: Push guard tracks PowerShell Set-Location, Push-Location and pushd
status: done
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

## Progress

- 21 Dec: `cdTarget` (now exported) follows `cd`, `chdir`, `Set-Location`, `sl`, `Push-Location` and `pushd`, with `-Path`, `-LiteralPath` or a positional path, quoted or not, `~` as home. `popd`/`Pop-Location`, `cd -` and a path holding a variable make the directory unknown (""). A push from an unknown directory uses its own `-C`, then `remoteRepo` (a clone named by the remote URL or path, beside the session's repo), else reads no stamp, so a push to main is denied; a deploy or release from an unknown directory is denied with the fix. README push-guard text unchanged in substance (it already says "follows cd"), so not edited.

## Decisions taken without a ruling

- The remote lookup looks for a sibling folder of the session's repo with the remote's name (`C:/Projects/<name>`); a plain remote name such as `origin` resolves nothing.
- Unknown is fail-closed: no stamp is read, rather than guessing the session's cwd.
- `pushd` and `Pop-Location` are not tracked as a stack; after a pop the directory is unknown.

## Checks

- `scripts/check.sh`: all legs passed (plugin tests 318 pass, 22 files), 21 Dec. `push-guard.test.mjs`: one case per form (`Set-Location` positional, `-Path`, `-LiteralPath`, `sl`, `Push-Location -Path`, `pushd`, chained relative), and the fallback (`-C`, remote-named repo, nothing resolvable denies, a feature-branch push still passes, `remoteRepo` against real folders).
