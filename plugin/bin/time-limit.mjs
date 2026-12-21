#!/usr/bin/env node
// Usage: node time-limit.mjs <stop|fast|ci|live|poll> [--repo <dir>] -- <check command>   (AV-220)
// Runs the check, appends {tier, tests, seconds, at} to <repo>/.peep/check-times.jsonl and exits non-zero over the tier's limit,
// naming the 10 slowest tests the output shows (pytest --durations=10, vitest --reporter=verbose). Limits are seconds in
// ../hub/time-limits.json, which only the owner edits; a --limit flag is refused. Time is measured, never a reason to skip a check.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnJob } from "../hub/lock.mjs";

export const TIERS = ["stop", "fast", "ci", "live", "poll"];
export const limitsFile = fileURLToPath(new URL("../hub/time-limits.json", import.meta.url));
export const loadLimits = (file = limitsFile) => JSON.parse(fs.readFileSync(file, "utf8"));
export const timesFile = (root) => path.join(root, ".peep", "check-times.jsonl");

/** Up to `n` slowest tests named in a pytest durations table or a vitest verbose run, slowest first. */
export function slowest(output, n = 10) {
  const found = [];
  for (const l of String(output).split(/\r?\n/)) {
    const py = l.match(/^\s*([\d.]+)s (?:call|setup|teardown)\s+(\S.*)$/);
    const js = l.match(/^\s*[✓✔√]\s+(.+?)\s+(\d+)ms\s*$/);
    if (py) found.push({ name: py[2], seconds: Number(py[1]) });
    else if (js) found.push({ name: js[1], seconds: Number(js[2]) / 1000 });
  }
  return found.sort((a, b) => b.seconds - a.seconds).slice(0, n);
}

/** The run's passed count from pytest ("12 passed"), vitest ("Tests  12 passed") or unittest ("Ran 12 tests"); null when none is printed. */
export function testCount(output) {
  const m = String(output).match(/Tests\s+(?:\d+ failed \| )?(\d+) passed|(\d+) passed|Ran (\d+) tests?/);
  return m ? Number(m[1] ?? m[2] ?? m[3]) : null;
}

/** Appends the run's row and returns `{ code, lines }`: a run over its limit fails with one line and the slowest tests. */
export function judge(tier, { code, output = "", seconds }, { root, limits = loadLimits(), now = () => new Date() }) {
  if (!TIERS.includes(tier)) return { code: 64, lines: [`time-limit: unknown tier "${tier}"; use ${TIERS.join(", ")}`] };
  fs.mkdirSync(path.join(root, ".peep"), { recursive: true });
  fs.appendFileSync(timesFile(root), JSON.stringify({ tier, tests: testCount(output), seconds: Math.round(seconds * 10) / 10, at: now().toISOString() }) + "\n");
  const limit = limits[tier];
  if (!(seconds > limit)) return { code, lines: [] };
  const lines = [`time-limit: ${tier} check took ${seconds.toFixed(1)} s, over its ${limit} s limit (only the owner raises it)`];
  const slow = slowest(output);
  lines.push(...(slow.length ? slow.map((s) => `  ${s.seconds.toFixed(2)} s  ${s.name}`) : ["  (no per-test timings in the output; run pytest --durations=10 or vitest --reporter=verbose)"]));
  return { code: code || 1, lines };
}

/** `{ code, lines }` for argv `<tier> [--repo dir] -- <cmd>`; `run(cmd, cwd)` gives `{ code, output }` and is injectable. */
export async function limited(argv, { cwd = process.cwd(), run = spawnJob, limits, now } = {}) {
  const at = argv.indexOf("--");
  const head = at >= 0 ? argv.slice(0, at) : argv;
  const cmd = at >= 0 ? argv.slice(at + 1) : [];
  if (head.some((a) => /^--limit/.test(a))) return { code: 64, lines: ["time-limit: limits live in plugin/hub/time-limits.json and only the owner edits them; --limit is refused"] };
  const [tier] = head;
  const repo = head.indexOf("--repo");
  const root = path.resolve(cwd, repo >= 0 ? head[repo + 1] : ".");
  if (!tier || !cmd.length) return { code: 64, lines: [`usage: node time-limit.mjs <${TIERS.join("|")}> [--repo <dir>] -- <check command>`] };
  const t0 = Date.now();
  const r = await run(cmd, root);
  return judge(tier, { ...r, seconds: (Date.now() - t0) / 1000 }, { root, limits, now });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { code, lines } = await limited(process.argv.slice(2));
  for (const l of lines) console.error(l);
  process.exitCode = code;
}
