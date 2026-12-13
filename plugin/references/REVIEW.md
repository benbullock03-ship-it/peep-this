# REVIEW.md

Copy to a repo's root as `REVIEW.md`; `/code-review` reads it.

Skip style: formatting, naming taste, comment wording, import order.
Correctness and broken rules only: a bug, a missed caller, a test that cannot fail, a secret, a push or deploy, or a line that breaks this repo's `CLAUDE.md`.
Review only the diff of the ticket in hand, not code that was already there.
Report each finding as `<file>:<line> <what is wrong>`. No findings: say `no findings`.
