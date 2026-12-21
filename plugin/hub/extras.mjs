// Page extras (AV-180): agent reports, check logs, open PRs, progress excerpts, owner commands, done this week. Read-only.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { lockFile, pidAlive } from "./lock.mjs";

const execFileAsync = promisify(execFile);
const DAY = 86400000;
const RUNNERS = /^(claude|setx|npm|npx|node|python|py|git|gh|cd|uv|cargo|schtasks|powershell|bash|wrangler|curl)\s/;

/** The four commands every repo declares in hub.json (AV-214); `none` is a declaration, a missing key never is. */
export const COMMANDS = { fastCheck: "check-fast", fullCheck: "check-full", release: "release", smoke: "smoke" };
export const UNDECLARED = "undeclared";
export const commandsOf = (p) => Object.fromEntries(Object.keys(COMMANDS).map((k) => [k, typeof p[k] === "string" && p[k].trim() ? p[k].trim() : UNDECLARED]));

/** `<ticket> | <status> | <time> | <last line>` is the first line of Runs/agents/<repo>.md (AV-164). */
export function parseReport(text) {
  const first = String(text ?? "").split(/\r?\n/).find((l) => l.trim());
  if (!first) return null;
  const [ticket, status, time, ...rest] = first.split("|").map((s) => s.trim());
  if (!ticket || !status) return null;
  return { ticket, status, time: time ?? "", last: rest.join(" | ") };
}

export function readReports(dir) {
  const out = {};
  try {
    for (const f of readdirSync(dir)) {
      if (!f.endsWith(".md")) continue;
      const r = parseReport(readFileSync(join(dir, f), "utf8"));
      if (r) out[f.slice(0, -3)] = r;
    }
  } catch {}
  return out;
}

/** Last `n` non-empty lines of the `## Progress` section, trimmed of list markers. */
export function progressExcerpt(text, n = 3) {
  const m = String(text).match(/^##\s+Progress\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/m);
  if (!m) return [];
  return m[1].split(/\r?\n/).map((l) => l.replace(/^\s*[-*]\s*/, "").trim()).filter(Boolean).slice(-n);
}

/** Commands for the owner: fenced blocks, and inline code spans that start with a known runner. */
export function ownerCommands(text, max = 8) {
  const out = [];
  const body = String(text).replace(/^---[\s\S]*?\n---/, "");
  for (const m of body.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    const c = m[1].trim();
    if (c) out.push(c);
  }
  const unfenced = body.replace(/```[\s\S]*?```/g, "");
  for (const m of unfenced.matchAll(/`([^`\n]+)`/g)) {
    if (RUNNERS.test(m[1] + " ") && m[1].includes(" ") && !out.includes(m[1])) out.push(m[1]);
  }
  return out.slice(0, max);
}

const field = (parts, key) => parts.find((p) => p.toLowerCase().startsWith(`${key}:`))?.slice(key.length + 1).trim().replace(/^`+|`+$/g, "") ?? "";

/** Owner-step lines: `- [ ] <what> | open: <url> | run: `<cmd>` | as: owner|claude | check: `<cmd>``. */
export function parseOwnerSteps(text) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s*\[( |x|X)\]\s+(.+\|.*\bas:.*)$/);
    if (!m) continue;
    const [what, ...parts] = m[2].split(/\s\|\s/).map((s) => s.trim());
    const as = field(parts, "as").toLowerCase();
    out.push({ done: m[1] !== " ", what, open: field(parts, "open"), run: field(parts, "run"), as: as === "claude" ? "claude" : "owner", check: field(parts, "check") });
  }
  return out;
}

const PLACES = [["GitHub", /github\.com|\bgh\b/], ["Cloudflare", /cloudflare|wrangler|pages\.dev/], ["Obsidian", /obsidian/], ["Windows", /setx|schtasks|powershell|windows|\.exe/], ["Accounts", /./]];

/** Group open steps by place: GitHub, Cloudflare, Obsidian, Windows, else Accounts. */
export function groupSteps(steps) {
  const groups = new Map(PLACES.map(([n]) => [n, []]));
  for (const s of steps) {
    const hay = `${s.what} ${s.open} ${s.run}`.toLowerCase();
    groups.get(PLACES.find(([, re]) => re.test(hay))[0]).push(s);
  }
  return [...groups].filter(([, l]) => l.length).map(([place, steps]) => ({ place, steps }));
}

/** Evidence of a live agent in a repo: a check lock with a live pid, or a report line written in the last `minutes`. */
export function repoLive(repo, name, agentsDir, now, { minutes = 30, alive = pidAlive } = {}) {
  try {
    const held = JSON.parse(readFileSync(lockFile(repo), "utf8"));
    if (held.pid && alive(held.pid)) return true;
  } catch {}
  try {
    return now - statSync(join(agentsDir, `${name}.md`)).mtimeMs < minutes * 60000;
  } catch { return false; }
}

export function checkLog(repo, name) {
  const f = join(repo, ".peep", "logs", `${name}.log`);
  if (!existsSync(f)) return { state: "none" };
  const text = readFileSync(f, "utf8");
  const bad = text.split(/\r?\n/).find((l) => /^ERROR/.test(l));
  return { state: bad ? "red" : "green", at: statSync(f).mtimeMs, line: bad ?? "" };
}

const sh = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 8000 });

const shAsync = async (cmd, args, cwd) => (await execFileAsync(cmd, args, { cwd, encoding: "utf8", timeout: 8000 })).stdout;

/** Open PRs with CI state, branch protection and Dependabot PRs for one repo; `run` is injectable and may be async. */
export async function ghGate(repo, run = shAsync) {
  try {
    if (!(await run("git", ["remote"], repo)).trim()) return null;
  } catch { return null; }
  const gate = { prs: [], protection: "?", dependabot: 0 };
  try {
    const prs = JSON.parse(await run("gh", ["pr", "list", "--json", "number,title,author,statusCheckRollup", "--limit", "20"], repo));
    gate.prs = prs.map((p) => {
      const cs = (p.statusCheckRollup ?? []).map((c) => c.conclusion || c.status || c.state);
      const ci = !cs.length ? "none" : cs.some((s) => /FAILURE|ERROR|CANCELLED|TIMED_OUT/i.test(s)) ? "red" : cs.every((s) => /SUCCESS|NEUTRAL|SKIPPED/i.test(s)) ? "green" : "pending";
      return { number: p.number, title: p.title, ci, bot: /dependabot/i.test(p.author?.login ?? "") };
    });
    gate.dependabot = gate.prs.filter((p) => p.bot).length;
  } catch { gate.prs = null; }
  try {
    await run("gh", ["api", "repos/{owner}/{repo}/branches/main/protection"], repo);
    gate.protection = "on";
  } catch (e) {
    gate.protection = /not protected|404/i.test(String(e.stderr ?? e.message)) ? "off" : "?";
  }
  return gate;
}

export function doneThisWeek(repo, now, known, run = sh) {
  let log = "";
  try {
    log = run("git", ["log", `--since=${new Date(now - 7 * DAY).toISOString()}`, "--format=%h%x09%s"], repo);
  } catch { return []; }
  const by = new Map();
  for (const line of log.split(/\r?\n/)) {
    const [hash, subject] = line.split("\t");
    const id = subject?.match(/^([A-Z]+-\d+)[:,\s]/)?.[1];
    if (!id) continue;
    const t = known.get(id);
    if (t && !/^(done|closed|complete)$/.test(t.status)) continue;
    const e = by.get(id) ?? { id, title: t?.title ?? subject.replace(/^[A-Z]+-\d+[:,]?\s*/, ""), hashes: [] };
    e.hashes.push(hash);
    by.set(id, e);
  }
  return [...by.values()];
}

/** The agents panel rows: the run file's agents with their report line, plus reports whose agent has finished. */
export function agentBoard(agents, reports, maxConcurrent, privateRepos = new Set()) {
  const rows = agents.map((a) => {
    const r = reports[a.repo];
    return { repo: a.repo, ticket: a.ticket, state: a.state, lastCommit: a.lastCommit ?? "", time: r?.time ?? "", last: privateRepos.has(a.repo) ? "" : r?.last ?? "" };
  });
  const seen = new Set(agents.map((a) => a.repo));
  for (const [repo, r] of Object.entries(reports)) {
    if (!seen.has(repo)) rows.push({ repo, ticket: r.ticket, state: r.status, lastCommit: "", time: r.time, last: privateRepos.has(repo) ? "" : r.last, report: true });
  }
  return { rows, running: rows.filter((r) => r.state === "working").length, queued: rows.filter((r) => r.state === "queued").length, maxConcurrent };
}

export const staleProgress = (mtime, now) => now - mtime > 3 * DAY;
