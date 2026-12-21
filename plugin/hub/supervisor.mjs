// Hub supervisor pass (AV-208): every 25 minutes during a run, flags stuck, red and silent workers from the run file and
// each worker's report; the run sends one notification, at the first pass with something for the owner or at close-out.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseReport } from "./extras.mjs";
import { pidAlive } from "./lock.mjs";

export const EVERY_MINUTES = 25;
const RED = /^(red|fail(ed)?|blocked)$/i;

/** A worker's `<repo>/.peep/reports/<ticket>.md`: its first line parsed and when it last changed; null when missing. */
export function workerReport(repo, ticket) {
  const f = join(repo, ".peep", "reports", `${ticket}.md`);
  try { return { ...parseReport(readFileSync(f, "utf8")), mtime: statSync(f).mtimeMs }; } catch { return null; }
}

/**
 * `{ stuck, red, silent }` as `<repo>/<ticket>` labels. Red: state red or a red report. Stuck: working, report unchanged
 * for `minutes`. Silent: working, no report at all, started (or the run file written) `minutes` ago, and its pid not alive.
 */
export function supervise(agents, report, now, { since = now, minutes = EVERY_MINUTES, alive = pidAlive } = {}) {
  const out = { stuck: [], red: [], silent: [] };
  const limit = minutes * 60000;
  for (const a of agents) {
    const r = report(a);
    const label = `${a.repo}/${a.ticket}`;
    if (a.state === "red" || (a.state === "working" && r && RED.test(r.status ?? ""))) out.red.push(label);
    else if (a.state !== "working") continue;
    // Workers report only at the end, so a live pid with no report is working, not silent; it is resumed only once it has exited.
    else if (!r) { if (!(a.pid && alive(a.pid)) && now - (Date.parse(a.started ?? "") || since) >= limit) out.silent.push(label); }
    else if (now - r.mtime >= limit) out.stuck.push(label);
  }
  return out;
}

/** True once per run: the first pass that finds something for the owner, or close-out when nothing was sent yet. */
export const shouldNotify = (found, { notified = false, closing = false } = {}) =>
  !notified && (closing || found.stuck.length + found.red.length + found.silent.length > 0);

/** One pass over `<home>/.peep/hub-run.json`; records `notified` there when this pass is the run's notification. */
export function pass(cfg, now = new Date(), { closing = false, report = workerReport } = {}) {
  const file = join(cfg.home, ".peep", "hub-run.json");
  let run = {};
  let since = now.getTime();
  try {
    run = JSON.parse(readFileSync(file, "utf8"));
    since = statSync(file).mtimeMs;
  } catch {}
  const repos = new Map(cfg.projects.map((p) => [p.name, p.repo]));
  const found = supervise(run.agents ?? [], (a) => (repos.has(a.repo) ? report(repos.get(a.repo), a.ticket) : null), now.getTime(), { since });
  const notify = shouldNotify(found, { notified: Boolean(run.notified), closing });
  if (notify) writeFileSync(file, JSON.stringify({ ...run, notified: now.toISOString() }, null, 2) + "\n");
  return { ...found, notify };
}

export function formatPass(p) {
  const line = (name, l) => `${name}: ${l.length ? l.join(", ") : "none"}`;
  return [line("stuck", p.stuck), line("red", p.red), line("silent", p.silent), `notify: ${p.notify ? "yes, send the run's one notification now" : "no"}`].join("\n");
}
