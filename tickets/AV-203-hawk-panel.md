---
id: AV-203
status: done
depends: [AV-201]
---

# AV-203: A Hawk panel beside Projects on the ticket page

**Why:** Hawk HK-64 decision 4 (owner, 20 Dec 2026): the ticket page shows each site's freshness, the next server runs, held items and API spend; Telegram stays for failures only. The setup freeze to 20 Jan is overridden by the owner's Hawk priority (21 Dec 2026).

**What:** when hub.json names `hawk` (the Hawk repo), `generate` reads, at generation time and with no network on the page:
- freshness from `<hawk>/logs/stale.json` (written by `python -m hawk.stale --out`; restarted in the background when over 6 h old): fresh, stale and no-probe counts per site, and the five stale sources most days behind;
- the server's `hawk-*` timers (next and last run) over one ssh call with a 10 s cap, using `hawkSsh` from hub.json (kept out of this public repo); a failed call shows "Server not answering";
- held refreshes (`refresh` rows with status `queued`, read-only through `node:sqlite`);
- this month's Claude API spend from `logs/claude-spend.jsonl` against the $80 cap.

The panel is a third column at 1440, moves under Projects below 1100 px, and shows with the project list on phones.

**Done when:** `hawk.test.mjs` covers the freshness view, timer parsing, spend sum and the unreachable-server panel; `scripts/check.sh` passes; shot at 1440.

**May touch:** `plugin/hub/hawk.mjs` (new), `page.mjs`, `hub.css`, `hub.mjs` (`generate` only), tests. Hawk: `hawk/stale.py --out` and its test.

## Progress

- 21 Dec: built as above; Hawk's `--out` flag added with a test. Not committed.
