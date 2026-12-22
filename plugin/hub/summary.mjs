// One summary per hub run (AV-216): landed / failed / needs you, written to <home>/.peep/summaries/ and sent as exactly one notification.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseReport } from "./extras.mjs";

const RED = /^(red|fail(ed)?|blocked|stopped)$/i;
const LANDED = /^(done|green|landed|pass(ed)?)$/i;

/**
 * `{ landed, failed, needsYou }` from the run file's agents, each worker's report text (`report(agent)`, or "") and the
 * hub model's owed tickets. Private repos keep ids, status and hashes only.
 */
export function buildSummary(agents, report, owed, privateRepos = new Set()) {
  const landed = [];
  const failed = [];
  for (const a of agents) {
    const text = report(a) ?? "";
    const r = parseReport(text);
    const status = a.state === "done" || a.state === "red" ? a.state : r?.status ?? a.state;
    const hide = privateRepos.has(a.repo);
    if (RED.test(status) || a.state === "red") {
      failed.push({ repo: a.repo, ticket: a.ticket, reason: hide ? "" : r?.last || "no report", retry: a.retry ?? "" });
    } else if (LANDED.test(status)) {
      landed.push({ repo: a.repo, ticket: a.ticket, commit: a.lastCommit ?? "", live: hide ? "" : text.match(/^live:.*$/m)?.[0] ?? "" });
    }
  }
  const needsYou = owed.map((o) => ({ repo: o.repo, ticket: o.id, title: privateRepos.has(o.repo) ? "" : o.title, commands: privateRepos.has(o.repo) ? [] : o.commands ?? [] }));
  return { landed, failed, needsYou };
}

export const counts = (s) => `${s.landed.length} landed, ${s.failed.length} failed, ${s.needsYou.length} need${s.needsYou.length === 1 ? "s" : ""} you`;

export function renderSummary(s, now) {
  const at = now.toISOString().slice(0, 16).replace("T", " ");
  const list = (rows, f) => (rows.length ? rows.map(f) : ["- none"]);
  return [
    `# Hub run ${at}`, "", counts(s), "",
    "## Landed", ...list(s.landed, (x) => `- ${x.repo} ${x.ticket}${x.commit ? ` ${x.commit}` : ""}${x.live ? ` (${x.live})` : ""}`), "",
    "## Failed", ...list(s.failed, (x) => `- ${x.repo} ${x.ticket}${x.reason ? `: ${x.reason}` : ""}${x.retry ? ` [${x.retry}]` : ""}`), "",
    "## Needs you", ...list(s.needsYou, (x) => [`- ${x.repo} ${x.ticket}${x.title ? ` ${x.title}` : ""}`, ...x.commands.map((c) => `  - \`${c}\``)].join("\n")), "",
  ].join("\n");
}

/** Not .peep/runs: the skills keep their run counts in a file of that name. */
export const runsDir = (home) => join(home, ".peep", "summaries");

/** The newest summary page under .peep/summaries, for the hub page's link; null when none. */
export function latestSummary(home) {
  try {
    const f = readdirSync(runsDir(home)).filter((n) => /^\d{4}-\d\d-\d\d \d{4} summary\.md$/.test(n)).sort().at(-1);
    return f ? join(runsDir(home), f) : null;
  } catch { return null; }
}

/**
 * Writes the run's summary page and returns `{ file, notify }`: `notify` is the one notification text the first time,
 * null once `summarySent` is in hub-run.json (which this marks), so a run never sends two.
 */
export function closeRun(home, summary, now = new Date()) {
  const runFile = join(home, ".peep", "hub-run.json");
  let run = {};
  try { run = JSON.parse(readFileSync(runFile, "utf8")); } catch {}
  const stamp = now.toISOString().slice(0, 16).replace("T", " ").replace(":", "");
  const file = join(runsDir(home), `${stamp} summary.md`);
  mkdirSync(runsDir(home), { recursive: true });
  writeFileSync(file, renderSummary(summary, now));
  if (run.summarySent) return { file, notify: null };
  mkdirSync(join(home, ".peep"), { recursive: true });
  writeFileSync(runFile, JSON.stringify({ ...run, summarySent: now.toISOString() }, null, 2) + "\n");
  return { file, notify: `Peep run: ${counts(summary)}. ${file}` };
}

/** A worker's report text from `<repo>/.peep/reports/<ticket>.md`, else the vault's `Runs/agents/<repo>.md`. */
export function reportText(repo, ticket, agentsDir, name) {
  for (const f of [join(repo, ".peep", "reports", `${ticket}.md`), join(agentsDir, `${name}.md`)]) {
    if (existsSync(f)) return readFileSync(f, "utf8");
  }
  return "";
}
