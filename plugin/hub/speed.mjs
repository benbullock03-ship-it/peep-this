// Per-repo speed numbers for the hub (AV-219): display only, limits from time-limits.json, never a gate.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadLimits } from "../bin/time-limit.mjs";

const WEEK = 7 * 86400000;
const GROWTH = 1.2;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

const readLines = (file) => { try { return readFileSync(file, "utf8").split(/\r?\n/); } catch { return []; } };

/** Rows of `<repo>/.peep/check-times.jsonl`; a malformed line is skipped. */
export function readTimes(repo) {
  return readLines(join(repo, ".peep", "check-times.jsonl")).flatMap((l) => { try { const r = JSON.parse(l); return r && r.tier && Number.isFinite(r.seconds) ? [{ ...r, t: Date.parse(r.at) }] : []; } catch { return []; } });
}

/** Seconds from commit to live for each `live: ... commit <ISO> ... live <ISO>` line (a release prints both, as `commit=<ISO>` or `commit <ISO>`). */
export function editToLive(texts) {
  return texts.flatMap((t) => [...String(t).matchAll(/^live:.*?commit[= ](\d{4}-\d\d-\d\dT[\d:.]+Z?).*?\blive[= ](\d{4}-\d\d-\d\dT[\d:.]+Z?)/gm)])
    .map((m) => (Date.parse(m[2]) - Date.parse(m[1])) / 1000).filter((s) => s >= 0);
}

const reportTexts = (repo, agentsFile) => {
  const dir = join(repo, ".peep", "reports");
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => join(dir, f)) : [];
  return [...files, agentsFile].filter((f) => f && existsSync(f)).map((f) => readFileSync(f, "utf8"));
};

const LABELS = { live: "edit to live", fast: "fast check", stop: "stop check", ci: "CI job", poll: "poll to live", build: "record build" };

/** `[{ key, label, seconds, limit, state: ok|red|nodata, why, trend }]`; red over the limit or when the week's median grew 20 % on the week before. */
export function speedOf(repo, { limits = loadLimits(), now = Date.now(), agentsFile = "" } = {}) {
  const rows = readTimes(repo);
  const out = [];
  const add = (key, seconds, trend = "") => {
    if (seconds === null) { out.push({ key, label: LABELS[key], seconds: null, limit: limits[key] ?? null, state: "nodata", why: "no data", trend: "" }); return; }
    const limit = limits[key] ?? null;
    const over = limit !== null && seconds > limit;
    const grew = key === "fast" && /^\+/.test(trend) && Number.parseInt(trend, 10) >= (GROWTH - 1) * 100;
    out.push({ key, label: LABELS[key], seconds, limit, state: over || grew ? "red" : "ok", why: over ? `over ${limit} s` : grew ? "grew 20 % in a week" : "", trend });
  };
  const last = (tier) => rows.filter((r) => r.tier === tier).at(-1)?.seconds ?? null;
  const weekly = (tier) => {
    const mine = rows.filter((r) => r.tier === tier);
    const a = median(mine.filter((r) => now - r.t < WEEK).map((r) => r.seconds));
    const b = median(mine.filter((r) => now - r.t >= WEEK && now - r.t < 2 * WEEK).map((r) => r.seconds));
    return a !== null && b ? `${a >= b ? "+" : ""}${Math.round(((a - b) / b) * 100)}%` : "";
  };
  add("live", median(editToLive(reportTexts(repo, agentsFile))));
  add("fast", last("fast"), weekly("fast"));
  for (const tier of ["stop", "ci", "poll", "build"]) if (last(tier) !== null) add(tier, last(tier), weekly(tier));
  return out;
}
