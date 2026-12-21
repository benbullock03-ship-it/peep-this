import { execFileSync, spawn } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const HOUR = 3600000;
const STALE_TTL = 6 * HOUR;
const CAP_USD = 80; // hawk/spend.py STOP_USD

/** Per-site fresh/stale/no-probe counts and the five worst stale sources, from `python -m hawk.stale --json`. */
export function staleView(json) {
  const sites = Object.entries(json.summary ?? {}).map(([site, c]) => ({ site, fresh: c.fresh ?? 0, stale: c.stale ?? 0, noProbe: c["no-probe"] ?? 0 }));
  const worst = (json.sources ?? []).filter((s) => s.status === "stale").sort((a, b) => (b.lag_days ?? 0) - (a.lag_days ?? 0)).slice(0, 5)
    .map((s) => ({ site: s.site, name: s.name, lag: s.lag_days ?? 0 }));
  return { today: json.today, sites, worst };
}

/** hawk-* timers from `systemctl list-timers --output=json`; times are epoch microseconds, 0 means never. */
export function timerView(text) {
  const at = (us) => (us ? new Date(us / 1000).toISOString() : "");
  return JSON.parse(text).filter((t) => /^hawk-/.test(t.unit))
    .map((t) => ({ unit: t.unit.replace(/^hawk-/, "").replace(/\.timer$/, ""), next: at(t.next), last: at(t.last) }));
}

/** This month's Claude API spend from logs/claude-spend.jsonl, counted as hawk.spend.month_total does. */
export function monthSpend(text, now) {
  const month = now.toISOString().slice(0, 7);
  return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l))
    .filter((r) => r.month === month && "model" in r).reduce((n, r) => n + (r.cost_usd ?? 0), 0);
}

function heldRefreshes(db) {
  try {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
    const conn = new DatabaseSync(db, { readOnly: true });
    try {
      return conn.prepare("SELECT project, series FROM refresh WHERE status = 'queued' ORDER BY created_at").all().map((r) => `${r.project} ${r.series}`);
    } finally {
      conn.close();
    }
  } catch {
    return null;
  }
}

function serverTimers(ssh) {
  if (!ssh?.length) return null;
  try {
    const out = execFileSync("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=5", ...ssh, "systemctl --user -M hawk@ list-timers --all --output=json"],
      { encoding: "utf8", timeout: 10000, stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    return timerView(out);
  } catch {
    return null;
  }
}

/** Starts `hawk.stale --out` in the background when its file is over 6 h old; the next page picks it up. */
function refreshStale(home, file, now) {
  const marker = `${file}.started`;
  const age = (f) => (existsSync(f) ? now - statSync(f).mtimeMs : Infinity);
  if (age(file) < STALE_TTL || age(marker) < HOUR) return;
  const py = [join(home, ".venv", "Scripts", "python.exe"), join(home, ".venv", "bin", "python")].find(existsSync);
  if (!py) return;
  writeFileSync(marker, new Date(now).toISOString());
  spawn(py, ["-m", "hawk.stale", "--out", file], { cwd: home, detached: true, stdio: "ignore", windowsHide: true }).unref();
}

/** The Hawk panel's data, read at generation time; any part that cannot be read is null. */
export function readHawk(home, ssh, now = new Date(), { refresh = true } = {}) {
  const file = join(home, "logs", "stale.json");
  if (refresh) refreshStale(home, file, now.getTime());
  let stale = null;
  try {
    stale = { ...staleView(JSON.parse(readFileSync(file, "utf8"))), at: statSync(file).mtime.toISOString() };
  } catch {}
  const log = join(home, "logs", "claude-spend.jsonl");
  let usd = 0;
  try {
    usd = existsSync(log) ? monthSpend(readFileSync(log, "utf8"), now) : 0;
  } catch {
    usd = null;
  }
  return { stale, timers: serverTimers(ssh), held: heldRefreshes(join(home, "hawk.sqlite")), spend: { usd, cap: CAP_USD } };
}
