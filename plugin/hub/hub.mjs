// Ticket hub generator: node plugin/hub/hub.mjs <config.json> [--now <iso>]
// Reads the repos named in the config and writes one static page plus owed.json beside it. Never writes tickets.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { freemem } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { agentBoard, checkLog, commandsOf, doneThisWeek, ghGate, groupSteps, ownerCommands, parseOwnerSteps, progressExcerpt, readReports, repoLive, staleProgress } from "./extras.mjs";
import { readHawk } from "./hawk.mjs";
import { CAP_MINUTES, holder, machineLockHome, pidAlive } from "./lock.mjs";
import { speedOf } from "./speed.mjs";
import { formatPass, pass } from "./supervisor.mjs";
import { renderPage } from "./page.mjs";
import { buildSummary, closeRun, counts, latestSummary, reportText } from "./summary.mjs";

const CLOSED = new Set(["done", "frozen", "deferred", "parked", "withdrawn", "superseded", "dropped", "complete", "closed", "archived"]);
const NOT_READY = new Set(["blocked", "held"]);
export const IN_PROGRESS = new Set(["in-progress", "doing", "started"]);
const SKIP = new Set(["INDEX.md", "RUN-PROMPT.md", "README.md"]);
const ID = /[A-Z]+-\d+|\d+/g;
const MARKS = new Set(["do", "park", "drop"]);
const DAY = 86400000;
const FIVE = ["Done when", "Self-check", "May touch", "Stops at", "Signs off"];

export const natural = (a, b) => a.localeCompare(b, "en", { numeric: true });

export function frontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0 && /^\w+$/.test(line.slice(0, i))) out[line.slice(0, i)] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

const word = (s) => (s.toLowerCase().replace(/_/g, "-").replace(/^[\s*`]+|[\s*`]+$/g, "").split(/[\s(,]/)[0] ?? "");

function indexStatuses(folder) {
  const rows = {};
  const f = join(folder, "INDEX.md");
  if (!existsSync(f)) return rows;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\|\s*\[?([A-Z]+-\d+|\d+)\]?.*\|\s*`([^`]+)`[^|]*\|\s*$/);
    if (m) rows[m[1]] = m[2];
  }
  return rows;
}

/** Earliest add date (ms) of each file in `folder` from one git call; renamed files are absent and fall back to `--follow`. */
export function addDates(folder) {
  const dates = new Map();
  try {
    const out = execFileSync("git", ["log", "--diff-filter=A", "--relative", "--format=@%as", "--name-only", "--", "."], {
      cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 15000, maxBuffer: 64 * 1024 * 1024,
    });
    let at = NaN;
    for (const line of out.split(/\r?\n/)) {
      if (line.startsWith("@")) at = Date.parse(line.slice(1));
      else if (line && !line.includes("/")) dates.set(line, Math.min(dates.get(line) ?? Infinity, at));
    }
  } catch {}
  return dates;
}

function bornDays(file, now, added = new Map()) {
  let born = added.get(basename(file));
  if (born === undefined) try {
    const out = execFileSync("git", ["log", "--diff-filter=A", "--follow", "--format=%as", "--", file], {
      cwd: dirname(file), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10000,
    }).trim().split(/\s+/).filter(Boolean);
    if (out.length) born = Date.parse(out.at(-1));
  } catch {}
  born ??= statSync(file).mtimeMs;
  return Math.max(0, Math.floor((now - born) / DAY));
}

/** An unchecked checkbox that is not an owner-step line: work Claude can still do. */
const claudeLeft = (text) => String(text).replace(/^---[\s\S]*?\n---/, "").split(/\r?\n/).some((l) => /^\s*[-*]\s*\[ \]\s+\S/.test(l) && !parseOwnerSteps(l).length);

const section = (name) => new RegExp(`^##\\s+${name}\\b[^\\n]*\\n([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, "m");

/** The opened ticket's text: the body without its log sections, cut at a line near `max`, plus its Checks list. */
export function ticketText(text, max = 700) {
  const body = String(text).replace(/^---[\s\S]*?\n---\s*/, "").replace(/^#\s+.+\r?\n/m, "");
  const checks = (body.match(section("Checks"))?.[1] ?? "").split(/\r?\n/)
    .filter((l) => /^\s*(\d+\.|[-*])\s+\S/.test(l)).map((l) => l.trim().slice(0, 160)).slice(0, 10);
  let lead = body.replace(new RegExp(section("(?:Progress|Checks)").source, "gm"), "").replace(/\n{3,}/g, "\n\n").trim();
  if (lead.length > max) {
    const cut = lead.slice(0, max);
    lead = `${cut.slice(0, cut.lastIndexOf("\n") > max / 2 ? cut.lastIndexOf("\n") : max).trimEnd()}\n...`;
  }
  return { lead, checks };
}

export function readTickets(folder, now) {
  if (!existsSync(folder)) return [];
  let fallback;
  let added;
  const out = [];
  for (const name of readdirSync(folder).sort()) {
    if (!name.endsWith(".md") || SKIP.has(name)) continue;
    const file = join(folder, name);
    const text = readFileSync(file, "utf8");
    const fm = frontmatter(text);
    const id = fm.id || name.match(/^([A-Z]+-\d+|\d+)/)?.[1];
    if (!id) continue;
    let status = fm.status || text.match(/^\*\*Status:\*\*\s*(.+)$/m)?.[1] || "";
    if (!status) status = (fallback ??= indexStatuses(folder))[id] ?? "";
    status = word(status.split("#")[0]);
    let deps = fm.depends || text.match(/^\*\*Blocked by:\*\*\s*(.+)$/m)?.[1] || "";
    deps = deps.split("#")[0].replace(/\([^)]*\)/g, "").match(ID) ?? [];
    const heading = text.match(/^#\s+(.+)$/m)?.[1]?.replace(new RegExp(`^${id}\\s*[:\\u2014-]\\s*`), "");
    const steps = parseOwnerSteps(text);
    const bodyStatus = text.match(/^\*\*Status:\*\*\s*(.+)$/m)?.[1] ?? "";
    const bodyOwed = /\bowed to (you|the owner)\b/i.test(bodyStatus) || /^\*\*Owed:\*\*\s*(you|owner)\b/im.test(text);
    const marked = status === "ready-for-human" || bodyOwed || ["you", "owner"].includes(fm.owed?.toLowerCase());
    const owedYou = marked || (!CLOSED.has(status) && steps.some((s) => !s.done));
    out.push({
      id, status, depends: deps, title: fm.title || heading || id,
      owedYou, mtime: statSync(file).mtimeMs,
      partial: owedYou && status !== "ready-for-human" && (claudeLeft(text) || (!marked && steps.some((s) => !s.done && s.as === "claude"))),
      answers: FIVE.every((l) => text.includes(`**${l}:**`)),
      progress: IN_PROGRESS.has(status) ? progressExcerpt(text) : [],
      commands: owedYou ? ownerCommands(text) : [],
      steps: owedYou ? steps : [],
      triage: MARKS.has(fm.triage) ? fm.triage : "",
      age: CLOSED.has(status) ? 0 : bornDays(file, now, (added ??= addDates(folder))),
      file, ...ticketText(text),
    });
  }
  return out;
}

export function readRun(home) {
  try {
    const run = JSON.parse(readFileSync(join(home, ".peep", "hub-run.json"), "utf8"));
    return Array.isArray(run.agents) ? run.agents : [];
  } catch {
    return [];
  }
}

/** A run-file entry still holds its repo: not done, and its pid alive or started under 2 x `minutes` ago; one with neither pid nor start is kept. */
export function holds(a, now, minutes = 90, alive = pidAlive) {
  if (a.state === "done") return false;
  const started = Date.parse(a.started ?? "");
  if (!a.pid && Number.isNaN(started)) return true;
  return Boolean(a.pid && alive(a.pid)) || now - started < 2 * minutes * 60000;
}

export function loadConfig(path) {
  const file = resolve(path);
  const cfg = JSON.parse(readFileSync(file, "utf8"));
  const base = dirname(file);
  const at = (p) => (isAbsolute(p) ? p : resolve(base, p));
  return {
    ...cfg,
    home: at(cfg.home ?? "."),
    out: at(cfg.out ?? "Tickets.html"),
    staleDays: cfg.staleDays ?? 14,
    maxConcurrent: cfg.maxConcurrent ?? 3,
    slots: { weekday: { repos: 1, tickets: 2 }, saturday: { repos: 3, tickets: 3 }, ...cfg.slots },
    projects: cfg.projects.map((p) => ({ tickets: "tickets", status: "live", ...p, repo: at(p.repo) })),
  };
}

export function buildModel(cfg, now = new Date(), agents = readRun(cfg.home), io = {}) {
  const t0 = now.getTime();
  const holding = agents.filter((a) => holds(a, t0, cfg.caps?.minutes, io.alive));
  const projects = [];
  const gates = [];
  const doneWeek = [];
  const progress = [];
  for (const [i, p] of [...cfg.projects].sort((a, b) => a.priority - b.priority).entries()) {
    const all = readTickets(join(p.repo, p.tickets), t0);
    const open = all.filter((t) => !CLOSED.has(t.status));
    if (!open.length) continue;
    const openIds = new Set(open.map((t) => t.id));
    const minimal = !!p.private;
    const running = new Map(agents.filter((a) => a.repo === p.name).map((a) => [a.ticket, a]));
    const rows = open.map((t) => {
      const waitsOn = t.depends.filter((d) => openIds.has(d));
      // A blocked ticket wakes once every dependency is done or closed (owner, 21 Dec); one blocked on nothing named stays blocked.
      const woken = t.status === "blocked" && t.depends.length > 0 && !waitsOn.length;
      const owed = t.owedYou;
      return {
        id: t.id, title: t.title, status: t.status, owed, partial: t.partial, anchor: `t-${t.id}`, age: t.age, depends: t.depends, triage: t.triage,
        inProgress: IN_PROGRESS.has(t.status),
        ready: (woken || !NOT_READY.has(t.status)) && !waitsOn.length,
        waitsOn: NOT_READY.has(t.status) && !waitsOn.length && !woken ? [t.status] : waitsOn,
        agent: running.get(t.id)?.state ?? "",
        commands: minimal ? [] : t.commands,
        steps: minimal ? t.steps.map((s) => ({ ...s, what: "", open: "", run: "", check: "" })) : t.steps,
        answers: t.answers,
        file: minimal ? "" : t.file, lead: minimal ? "" : t.lead, checks: minimal ? [] : t.checks,
      };
    });
    rows.sort((a, b) => b.inProgress - a.inProgress || natural(a.id, b.id));
    if (!minimal) {
      for (const t of open.filter((x) => x.progress.length)) {
        progress.push({ id: t.id, title: t.title, repo: p.name, lines: t.progress, stale: staleProgress(t.mtime, t0), days: Math.max(0, Math.floor((t0 - t.mtime) / DAY)) });
      }
    }
    const known = new Map(all.map((t) => [t.id, t]));
    const done = doneThisWeek(p.repo, t0, known).map((d) => (minimal ? { ...d, hashes: [], title: known.get(d.id)?.title ?? "" } : d));
    for (const d of done) doneWeek.push({ ...d, repo: p.name });
    if (!minimal) {
      gates.push({
        repo: p.name, fast: checkLog(p.repo, "check-fast"), full: checkLog(p.repo, "check-full"),
        gh: !io.gh || /^hawk$/i.test(p.name) ? null : io.gh(p.repo),
      });
    }
    const live = holding.some((a) => a.repo === p.name && a.state === "working") || (io.live ?? repoLive)(p.repo, p.name, join(cfg.home, cfg.vault?.runs ?? "Runs", "agents"), t0);
    projects.push({ name: p.name, priority: p.priority, status: p.status, repo: p.repo, tickets: p.tickets, commands: commandsOf(p), speed: speedOf(p.repo, { now: t0, agentsFile: join(cfg.home, cfg.vault?.runs ?? "Runs", "agents", `${p.name}.md`) }), minimal, live, color: ["yellow", "pink", "lavender", "blue", "green"][i % 5], rows });
  }
  const owed = projects
    .flatMap((p) => p.rows.filter((r) => r.owed).map((r) => ({ id: r.id, title: r.title, repo: p.name, status: r.status, age: r.age, anchor: r.anchor, commands: r.commands, steps: r.steps, partial: r.partial })))
    .sort((a, b) => b.age - a.age);
  const busy = new Set(holding.map((a) => a.repo));
  const privateRepos = new Set(cfg.projects.filter((p) => p.private).map((p) => p.name));
  const board = agentBoard(agents, readReports(join(cfg.home, cfg.vault?.runs ?? "Runs", "agents")), cfg.maxConcurrent, privateRepos);
  const lock = (io.lock ?? (() => holder(machineLockHome(), t0)))();
  return { generated: now, home: cfg.home, staleDays: cfg.staleDays, maxConcurrent: cfg.maxConcurrent, slots: cfg.slots, projects, owed, agents, board, gates, progress, doneWeek, busy: [...busy], picks: picks(projects, cfg.slots, busy), lock };
}

export function picks(projects, slots, busy = new Set()) {
  const eligible = (p) => p.rows.filter((r) => r.ready && (!r.owed || r.partial) && r.triage !== "park" && r.triage !== "drop");
  const pool = projects.filter((p) => !busy.has(p.name)).map((p) => ({ p, rows: eligible(p) })).filter((x) => x.rows.length);
  const mk = (x, r) => ({ id: r.id, title: r.title, repo: x.p.name });
  const wd = pool.slice(0, slots.weekday.repos).flatMap((x) => x.rows.slice(0, slots.weekday.tickets).map((r) => mk(x, r)));
  const sat = pool.slice(0, slots.saturday.repos).flatMap((x) => x.rows.slice(0, 1).map((r) => mk(x, r)));
  return { weekday: wd, saturday: sat };
}

export function generate(configPath, now = new Date(), io = {}) {
  const cfg = loadConfig(configPath);
  const model = buildModel(cfg, now, undefined, io);
  if (cfg.hawk) model.hawk = (io.hawk ?? readHawk)(cfg.hawk, cfg.hawkSsh, now);
  model.summary = latestSummary(cfg.home);
  mkdirSync(dirname(cfg.out), { recursive: true });
  writeFileSync(cfg.out, renderPage(model, now));
  writeFileSync(cfg.out.replace(/\.html?$/, "") + ".stamp.js", `window.PEEP_STAMP=${JSON.stringify(now.toISOString())};\n`);
  writeFileSync(
    join(dirname(cfg.out), "owed.json"),
    JSON.stringify(model.owed.map((o) => ({ id: o.id, title: o.title, repo: o.repo, age: o.age, anchor: `${cfg.out.split(/[\\/]/).pop()}#${o.anchor}` })), null, 2) + "\n",
  );
  const lists = owedLists(model, new Set(cfg.projects.filter((p) => p.private).map((p) => p.name)));
  writeFileSync(join(dirname(cfg.out), "owed.md"), lists.markdown);
  writeFileSync(join(dirname(cfg.out), "ticktick.json"), JSON.stringify(lists.tasks, null, 2) + "\n");
  return { cfg, model };
}

/**
 * The generated owner lists (AV-212), from tickets with `owed: you` only: the "At the computer" block and the
 * TickTick tasks (title "Project: issue", details the exact command, then the hub prompt). Private repos: ids only.
 */
export function owedLists(model, privateRepos = new Set()) {
  const markdown = ["## At the computer", "", "Generated from tickets with `owed: you`; close or tick the ticket to drop its line.", ""];
  const tasks = [];
  for (const o of model.owed) {
    const hide = privateRepos.has(o.repo);
    const runs = hide ? [] : [...o.steps.filter((s) => !s.done && s.run).map((s) => s.run), ...(o.steps.length ? [] : o.commands)];
    markdown.push(`- ${o.repo} ${o.id}${hide ? "" : `: ${o.title}`} (${o.age}d)`, ...runs.map((c) => `  - \`${c}\``));
    tasks.push({ title: `${o.repo}: ${hide ? o.id : o.title}`, details: [...runs.slice(0, 1), `/peep:hub go ${o.id}`].join("\n") });
  }
  if (!model.owed.length) markdown.push("- none");
  return { markdown: markdown.join("\n") + "\n", tasks };
}

/**
 * The go-all work list from the page's model: ready tickets in priority order, who is skipped and why, and the agent waves.
 * Private repos show ids only. `all` ignores the slot sizes.
 */
export function plan(model, { all = true } = {}) {
  const owedIds = new Set(model.owed.filter((o) => !o.partial).map((o) => o.id));
  const busy = new Set(model.busy);
  const repos = [];
  const skipped = { owed: [], blocked: [], doing: [], triage: [], busy: [] };
  const later = [];
  const noAnswers = [];
  const slotLimit = all ? Infinity : model.slots.weekday.tickets;
  for (const p of model.projects) {
    const label = (r) => ({ id: r.id, title: p.minimal ? "" : r.title, repo: p.name });
    const work = [];
    for (const r of p.rows) {
      if (r.owed && !r.partial) skipped.owed.push({ ...label(r), age: r.age });
      else if (r.triage === "park" || r.triage === "drop") skipped.triage.push({ ...label(r), why: r.triage });
      else if (r.inProgress && p.live) skipped.doing.push(label(r));
      else if (r.inProgress && r.ready) work.unshift({ ...r, resume: true });
      else if (r.ready) work.push(r);
      else if (r.waitsOn.some((w) => owedIds.has(w))) skipped.blocked.push({ ...label(r), why: r.waitsOn.filter((w) => owedIds.has(w)).join(", ") });
      else later.push({ ...label(r), why: r.waitsOn.join(", ") });
    }
    if (!work.length) continue;
    if (busy.has(p.name) || p.live) { skipped.busy.push({ repo: p.name, ids: work.map((r) => r.id) }); continue; }
    const tickets = work.slice(0, slotLimit).map((r) => ({ ...label(r), resume: !!r.resume }));
    for (const r of work.slice(0, slotLimit)) if (!r.answers && !r.resume) noAnswers.push(r.id);
    repos.push({ repo: p.name, priority: p.priority, tickets, resume: tickets.some((t) => t.resume) });
  }
  repos.sort((a, b) => b.resume - a.resume);
  const cap = model.maxConcurrent;
  if (!all) repos.length = Math.min(repos.length, model.slots.weekday.repos);
  return { all, cap, repos, waves: { now: repos.slice(0, cap), queued: repos.slice(cap) }, skipped, later, noAnswers, count: repos.reduce((n, r) => n + r.tickets.length, 0) };
}

const line = (t) => `${t.resume ? "resume " : ""}${t.title ? `${t.id} ${t.title}` : t.id}`;

export function formatPlan(p) {
  const out = [`go-all plan (${p.all ? "all mode" : "slot mode"}): ${p.count} ready ticket${p.count === 1 ? "" : "s"} in ${p.repos.length} repo${p.repos.length === 1 ? "" : "s"}, ${p.cap} agents at once`];
  const wave = (name, list) => {
    out.push(`${name}${list.length ? "" : ": none"}`);
    for (const r of list) out.push(`  ${r.repo} (P${r.priority}): ${r.tickets.map(line).join("; ")}`);
  };
  wave("starts now:", p.waves.now);
  if (p.waves.queued.length) wave("queued, each starts when an agent finishes:", p.waves.queued);
  const sk = (name, list, f) => list.length && out.push(`${name}:`, ...list.map((t) => `  ${f(t)}`));
  sk("skipped, owed to the owner", p.skipped.owed, (t) => `${line(t)} [${t.repo}, ${t.age}d]`);
  sk("skipped, blocked by an owner step", p.skipped.blocked, (t) => `${line(t)} [${t.repo}] waits on ${t.why}`);
  sk("skipped, a live agent is on it (doing)",p.skipped.doing, (t) => `${line(t)} [${t.repo}]`);
  sk("skipped, parked or dropped on the page", p.skipped.triage, (t) => `${line(t)} [${t.repo}] ${t.why}`);
  sk("skipped, a repo agent is already running", p.skipped.busy, (t) => `${t.repo}: ${t.ids.join(", ")}`);
  if (p.later.length) out.push(`later, as their dependencies finish: ${p.later.length} (${p.later.slice(0, 8).map((t) => t.id).join(", ")}${p.later.length > 8 ? ", ..." : ""})`);
  if (p.noAnswers.length) out.push(`fill in the five answers first (/peep:ticket refuses these): ${p.noAnswers.join(", ")}`);
  return out.join("\n");
}

/** Every unchecked owner step, grouped by place; private repos carry the step's index and as only. */
export function owedSteps(model, envNames = []) {
  const flat = model.owed.flatMap((o) => o.steps.filter((s) => !s.done).map((s) => ({ ...s, id: o.id, repo: o.repo, ticket: o.title })));
  for (const s of flat) {
    const found = credentialsIn(`${s.what ?? ""} ${s.run ?? ""}`, envNames);
    if (found.length) s.found = found;
  }
  return groupSteps(flat);
}

const CREDENTIAL = /\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD)\b/g;
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[b.length];
}

/** Env files already holding a credential the step names; near spellings count (STATXPLORE_API_KEY finds STAT_PLORER_API_KEY). */
export function credentialsIn(text, envNames) {
  const wanted = [...new Set(text.match(CREDENTIAL) ?? [])].map(squash);
  return [...new Set(envNames.filter((e) => wanted.some((w) => distance(w, squash(e.name)) <= 2)).map((e) => `${e.name} in ${e.file}`))];
}

/** Variable names (never values) in each non-private repo's .env and local.env. */
export function readEnvNames(projects) {
  return projects.filter((p) => !p.private).flatMap((p) => [".env", "local.env"].flatMap((f) => {
    const file = join(p.repo, f);
    if (!existsSync(file)) return [];
    return readFileSync(file, "utf8").split(/\r?\n/).map((l) => l.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1]).filter(Boolean).map((name) => ({ name, file }));
  }));
}

export function formatOwed(groups) {
  if (!groups.length) return "No owner steps left.";
  let n = 0;
  return groups.flatMap((g) => [`${g.place}:`, ...g.steps.map((s) => `  ${++n}. [${s.as}] ${s.id} ${s.what || "(private)"}${s.open ? ` | open: ${s.open}` : ""}${s.run ? ` | run: ${s.run}` : ""}${s.check ? ` | check: ${s.check}` : ""}${s.found ? ` | NOT OWED, already exists: ${s.found.join("; ")}` : ""}`)]).join("\n");
}

const TEN_MINUTES = 600000;

/** One watchdog pass (AV-200): an ALERT per lock held past the cap, at once and then every 10 minutes, and a heartbeat every 10. `state` carries over between passes. */
export function watchTick(state, now, { holders, freeGb, commits }, cap = CAP_MINUTES) {
  const out = [];
  const held = holders();
  const over = held.filter((h) => h.minutes > cap);
  const alerted = state.alerted ?? new Map();
  state.alerted = new Map(over.map((h) => [h.where, alerted.get(h.where)]));
  for (const h of over) {
    const last = alerted.get(h.where);
    if (last !== undefined && now - last < TEN_MINUTES) continue;
    state.alerted.set(h.where, now);
    out.push(`ALERT lock ${h.where} held ${h.minutes} min by ${h.owner}, over the ${cap} min cap: stop the job or ask its session why`);
  }
  if (state.beat === undefined || now - state.beat >= TEN_MINUTES) {
    state.beat = now;
    const locks = held.map((h) => `${h.where} ${h.owner} ${h.minutes ?? "?"} min`).join(", ") || "free";
    const last = commits().map((c) => `${c.repo} ${c.minutes} min ago`).join(", ") || "no repo running";
    out.push(`heartbeat: locks ${locks}; ${freeGb().toFixed(1)} GB free; last commit ${last}`);
  }
  return out;
}

/** What `watchTick` reads: every checks.lock (machine, hub home, each repo), free memory, and the working repos' last commits. */
function watchIo(cfg) {
  const dirs = new Map([["machine", machineLockHome()], ["hub home", cfg.home], ...cfg.projects.map((p) => [p.name, p.repo])]);
  return {
    holders: () => [...dirs].flatMap(([where, dir]) => { const h = holder(dir); return h ? [{ where, ...h }] : []; }),
    freeGb: () => freemem() / 2 ** 30,
    commits: () => cfg.projects.filter((p) => readRun(cfg.home).some((a) => a.repo === p.name && a.state === "working")).flatMap((p) => {
      try { return [{ repo: p.name, minutes: Math.floor((Date.now() / 1000 - Number(execFileSync("git", ["-C", p.repo, "log", "-1", "--format=%ct"], { encoding: "utf8" }))) / 60) }]; } catch { return []; }
    }),
  };
}

/** `page [config]`, or the older bare `<config.json>`; config falls back to `PEEP_HUB_JSON`, then `.peep/hub.json`. */
export function parseArgs(args, env = process.env) {
  const flags = { noGh: args.includes("--no-gh"), now: args.includes("--now") ? args[args.indexOf("--now") + 1] : "", all: args.includes("--all"), slot: args.includes("--slot"), close: args.includes("--close") };
  const rest = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--now");
  const named = ["page", "plan", "owed", "supervise", "summary", "watch"].includes(rest[0]);
  const command = named ? rest[0] : rest[0]?.endsWith(".json") ? "page" : "";
  const config = named ? rest[1] : rest[0];
  return { command, config: config ?? env.PEEP_HUB_JSON ?? ".peep/hub.json", flags };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const { command, config, flags } = parseArgs(args);
  if (!command) { console.error("usage: node plugin/hub/hub.mjs page [config.json] [--no-gh] [--now <iso>]"); process.exit(2); }
  const now = flags.now ? new Date(flags.now) : new Date();
  if (command === "owed") {
    const cfg = loadConfig(config);
    const groups = owedSteps(buildModel(cfg, now), readEnvNames(cfg.projects));
    console.log(args.includes("--json") ? JSON.stringify(groups, null, 2) : formatOwed(groups));
    process.exit(0);
  }
  if (command === "summary") {
    const cfg = loadConfig(config);
    const model = buildModel(cfg, now);
    const repos = new Map(cfg.projects.map((p) => [p.name, p.repo]));
    const agentsDir = join(cfg.home, cfg.vault?.runs ?? "Runs", "agents");
    const hidden = new Set(cfg.projects.filter((p) => p.private).map((p) => p.name));
    const s = buildSummary(model.agents, (a) => (repos.has(a.repo) ? reportText(repos.get(a.repo), a.ticket, agentsDir, a.repo) : ""), model.owed, hidden);
    const { file, notify } = closeRun(cfg.home, s, now);
    console.log(`${file}\n${counts(s)}\nnotify: ${notify ?? "no, this run's summary was already sent"}`);
    process.exit(0);
  }
  if (command === "supervise") {
    console.log(formatPass(pass(loadConfig(config), now, { closing: flags.close })));
    process.exit(0);
  }
  if (command === "watch") {
    const io = watchIo(loadConfig(config));
    const state = {};
    while (true) {
      for (const l of watchTick(state, Date.now(), io)) console.log(l);
      await new Promise((r) => setTimeout(r, 60000));
    }
  }
  if (command === "plan") {
    const cfg = loadConfig(config);
    const model = buildModel(cfg, now);
    console.log(formatPlan(plan(model, { all: flags.slot ? false : cfg.auto === true || flags.all })));
    process.exit(0);
  }
  const gates = new Map();
  if (!flags.noGh) {
    const repos = loadConfig(config).projects.filter((p) => !p.private && !/^hawk$/i.test(p.name)).map((p) => p.repo);
    await Promise.all(repos.map(async (r) => gates.set(r, await ghGate(r))));
  }
  const { cfg, model } = generate(config, now, flags.noGh ? {} : { gh: (r) => gates.get(r) ?? null });
  console.log(`${cfg.out}: ${model.projects.reduce((n, p) => n + p.rows.length, 0)} open tickets, ${model.owed.length} owed to you`);
}
