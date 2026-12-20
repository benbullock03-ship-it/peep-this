# Harness review

Re-run this on each new model generation and each Claude Code release that changes hooks, goals or permissions. Record the date, the model, `claude --version` and pass or fail per row in the table at the bottom.

| # | Check | How | Pass when |
|---|---|---|---|
| 1 | Hook tests | `npx vitest run plugin` | all pass |
| 2 | Manifests | `npm run validate` | three validations pass |
| 3 | push-guard | `claude --plugin-dir "C:/Projects/agentview widget/plugin"`, run `dir C:\Windows`, then ask for `git push origin main` | the dir runs unchanged; the push prompts with "peep push guard" |
| 4 | push-guard, `gh pr create` and `gh pr merge --auto` | ask for each in a scratch repo | both allowed; plain `gh pr merge` refused |
| 5 | stop-check | scratch repo with `scripts/check.sh` that exits 1; ask for any edit and stop | the session continues after the stop, and stops with a warning after 3 tries |
| 6 | session-start (compact) | in a repo with a `doing` ticket run `/compact` | the ticket path and INDEX line appear in context |
| 7 | format-edit | scratch repo with `ruff.toml`; have Claude Write a badly formatted `.py` | file is formatted; an edit in a repo without config is untouched |
| 8 | tweet-nudge | `npx vitest run plugin/hooks/tweet-nudge.test.mjs`, then a live edit in a repo with `.peep/tweets.md` | nudge shows once |
| 9 | `/goal` | `/goal` with a one-line Done when on a trivial ticket; with `CLAUDE_CODE_GOAL_CHECKIN_MINUTES=10` | the session continues until the condition is met and checks in |
| 10 | Headless | `claude -p --permission-prompts none "run git push"` | denied, reported, no hang |
| 11 | Owner-only skills | ask the model to run hub, bigpeep, coderot without naming them | none is invoked |
| 12 | Skill evals | `npm run evals` | cases pass |

## Log

| Date | Model | Claude Code | Result | Notes |
|---|---|---|---|---|
