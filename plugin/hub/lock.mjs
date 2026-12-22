// Check lock: node lock.mjs run <repo> [--owner <who>] [--cwd <dir>] [--floor <GB>] [--stale <minutes>] [--max-minutes <N>] -- <command...>
// <repo>/.peep/checks.lock holds { owner, pid, since }; a lock whose pid is dead or reused, or older than the stale limit, is cleared.
// The command runs in <repo>, or in --cwd when the lock folder is shared (machineLockHome: one heavy job on the machine).
// Waiters queue in <repo>/.peep/checks.queue (JSON lines) and take the lock only as the first live entry, with free memory at or over the floor.
// `request` queues a heavy job in <lock home>/.peep/jobs.queue for the orchestrator's `drain` (AV-211); `--retry` retries transient failures (AV-217).
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { freemem, homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatRetry, withRetry } from "./retry.mjs";

export const lockFile = (repo) => join(repo, ".peep", "checks.lock");

/** The folder whose .peep/checks.lock every hook, gate and hub brief shares, so one heavy job runs on the machine. */
export const machineLockHome = (env = process.env) => env.PEEP_LOCK_HOME || homedir();

export const pidAlive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
};

const starts = new Map();

/** Start time (epoch ms) of a running pid from Windows, cached for a minute because it costs a PowerShell start; null when unknown or not on Windows. */
export function startedAt(pid, now = Date.now()) {
  if (process.platform !== "win32") return null;
  const hit = starts.get(pid);
  if (hit && now - hit.at < 60000) return hit.start;
  // CIM, not Get-Process: Get-Process hides the start time of system processes such as svchost, which do take over freed pids.
  const script = `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=${Number(pid)}'; if ($p) { ([DateTimeOffset]$p.CreationDate).ToUnixTimeMilliseconds() }`;
  const r = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", timeout: 10000, windowsHide: true });
  const start = Number(r.stdout) || null;
  starts.set(pid, { start, at: now });
  return start;
}

/** True while `pid` is the process that wrote an entry at `since`: a process that started later only reuses the pid (AV-199). An unknown start counts as the holder; the minute allows for a clock correction, and spares an entry younger than that the lookup. */
export function isHolder(pid, since, { alive = pidAlive, started = startedAt } = {}) {
  if (!alive(pid)) return false;
  const latest = since + 60000;
  if (!since || pid === process.pid || Date.now() <= latest) return true;
  const start = started(pid);
  return !start || start <= latest;
}

export const FLOOR_GB = 3;
export const STALE_MINUTES = 120;

/** True when the lock is now ours; false when a live process holds it within the stale limit (a hung child past it loses the lock). */
export function acquire(repo, owner, pid = process.pid, alive = isHolder, { now = Date.now(), staleMinutes = STALE_MINUTES } = {}) {
  const file = lockFile(repo);
  mkdirSync(dirname(file), { recursive: true });
  for (let tries = 0; tries < 3; tries++) {
    try {
      writeFileSync(file, JSON.stringify({ owner, pid, since: now }), { flag: "wx" });
      return true;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    const read = () => { try { return readFileSync(file, "utf8"); } catch { return ""; } };
    const text = read();
    let held;
    try { held = JSON.parse(text); } catch { held = {}; }
    if (held.pid && alive(held.pid, held.since) && !(held.since && now - held.since > staleMinutes * 60000)) return false;
    // The liveness check can take seconds: if another waiter has replaced the lock meanwhile, judge that one instead.
    if (read() === text) rmSync(file, { force: true });
  }
  return false;
}

/** `{ owner, minutes }` of a live holder, for the hub page; null when free. */
export function holder(repo, now = Date.now(), alive = isHolder) {
  try {
    const held = JSON.parse(readFileSync(lockFile(repo), "utf8"));
    if (!held.pid || !alive(held.pid, held.since)) return null;
    return { owner: String(held.owner ?? "?"), minutes: held.since ? Math.max(0, Math.floor((now - held.since) / 60000)) : null };
  } catch { return null; }
}

export function release(repo, pid = process.pid) {
  try {
    if (JSON.parse(readFileSync(lockFile(repo), "utf8")).pid === pid) rmSync(lockFile(repo), { force: true });
  } catch {}
}

export const queueFile = (repo) => join(repo, ".peep", "checks.queue");

/** Live queue entries in arrival order; garbled lines, dead pids and reused pids are skipped. */
export function readQueue(repo, alive = isHolder) {
  let text = "";
  try { text = readFileSync(queueFile(repo), "utf8"); } catch {}
  const out = [];
  for (const line of text.split("\n")) {
    try {
      const e = JSON.parse(line);
      if (e && e.pid && alive(e.pid, e.since)) out.push(e);
    } catch {}
  }
  return out;
}

function enqueue(repo, owner, pid) {
  mkdirSync(dirname(queueFile(repo)), { recursive: true });
  appendFileSync(queueFile(repo), JSON.stringify({ owner, pid, since: Date.now() }) + "\n");
}

function dequeue(repo, pid) {
  try {
    const kept = readFileSync(queueFile(repo), "utf8").split("\n").filter((l) => {
      try { return JSON.parse(l).pid !== pid; } catch { return false; }
    });
    writeFileSync(queueFile(repo), kept.map((l) => l + "\n").join(""));
  } catch {}
}

/** Git Bash on Windows, so `./venv/...`, `(cd x && y)` and `-m pkg.mod` behave as in the repo's docs; null elsewhere or when absent. */
export function bashPath(env = process.env, platform = process.platform, exists = existsSync) {
  if (platform !== "win32") return null;
  for (const p of [env.CLAUDE_CODE_GIT_BASH_PATH, "C:/Program Files/Git/bin/bash.exe"]) if (p && exists(p)) return p;
  return null;
}

/** `[file, args]` to spawn: bash -c with single-quoted words when bash is given, else one cmd/sh line with a leading ./ made native. */
export function commandLine(command, bash, platform = process.platform) {
  if (bash) return [bash, ["-c", command.length === 1 ? command[0] : command.map((c) => (/^[\w./:=@%+-]+$/.test(c) ? c : `'${c.replace(/'/g, "'\\''")}'`)).join(" ")]];
  let line = command.length === 1 ? command[0] : command.map((c) => (/[\s()]/.test(c) ? `"${c}"` : c)).join(" ");
  if (platform === "win32") line = line.replace(/^(\.\.?\/\S*)/, (p) => p.replace(/\//g, "\\"));
  return [line, []];
}

/**
 * A bare repo name (no slash, not a folder here) is looked up in hub.json (`PEEP_HUB_JSON`, else ./.peep/hub.json) by
 * project name or repo folder name, then under `PEEP_PROJECTS_DIR` (default C:/Projects); anything else is used as given.
 */
export function resolveRepo(arg, { env = process.env, cwd = process.cwd(), exists = existsSync, read = (f) => readFileSync(f, "utf8") } = {}) {
  if (!arg || /[\\/]/.test(arg) || isAbsolute(arg) || exists(resolve(cwd, arg))) return arg;
  const hub = resolve(cwd, env.PEEP_HUB_JSON || join(".peep", "hub.json"));
  try {
    const p = JSON.parse(read(hub)).projects?.find((x) => [x.name, basename(String(x.repo))].some((n) => String(n).toLowerCase() === arg.toLowerCase()));
    if (p) return resolve(dirname(hub), p.repo);
  } catch {}
  const guess = join(env.PEEP_PROJECTS_DIR || "C:/Projects", arg);
  return exists(guess) ? guess : arg;
}

/** Minutes a job may hold the machine lock before it is stopped (AV-200). */
export const CAP_MINUTES = 20;
/** The cap a `run` gets when it names none: 20 minutes on the machine lock, 0 (no cap) on a repo's own lock. */
export const defaultCap = (repo, home = machineLockHome()) => (resolve(repo) === resolve(home) ? CAP_MINUTES : 0);

function killTree(pid) {
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  else try { process.kill(-pid, "SIGKILL"); } catch {}
}

/**
 * Spawns one command, echoing its output and keeping the last 8 KB for the retry classifier: `{ code, signal, output }`.
 * Past `maxMinutes` (0 = no cap) it stops the whole process tree and adds `timeout: "TIMEOUT after N min"`.
 */
export function spawnJob(command, cwd, bash = bashPath(), maxMinutes = 0) {
  const [file, args] = commandLine(command, bash);
  return new Promise((done) => {
    let output = "";
    const keep = (out) => (b) => { out.write(b); output = (output + b).slice(-8192); };
    // Off Windows a capped job leads its own process group, so killTree can reach its children.
    const child = spawn(file, args, { cwd, shell: !bash, stdio: ["inherit", "pipe", "pipe"], detached: maxMinutes > 0 && process.platform !== "win32" });
    const timer = maxMinutes > 0 && setTimeout(() => {
      const timeout = `TIMEOUT after ${maxMinutes} min`;
      killTree(child.pid);
      console.error(`checks lock: ${timeout}, job stopped with its child processes`);
      // Exit 1 and "FAILED", not 124: the retry classifier must read a capped job as a failure, never as a transient timeout to run again.
      done({ code: 1, signal: null, output: `${output}\nFAILED: ${timeout}`, timeout });
    }, maxMinutes * 60000);
    child.stdout.on("data", keep(process.stdout));
    child.stderr.on("data", keep(process.stderr));
    child.on("close", (code, signal) => { clearTimeout(timer); done({ code: code ?? 1, signal, output }); });
    child.on("error", (e) => { clearTimeout(timer); done({ code: 1, signal: null, output: output + String(e.message) }); });
  });
}

export async function run(repo, owner, command, opts = {}) {
  return (await runJob(repo, owner, command, opts)).code;
}

/** run() with the child's `{ code, signal, output }`; the lock is held only while the command runs. */
export async function runJob(repo, owner, command, { poll = 3000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), cwd = repo, floor = FLOOR_GB, free = freemem, staleMinutes = STALE_MINUTES, maxMinutes = 0, exec = spawnJob } = {}) {
  const pid = process.pid;
  let queued = false;
  let told = "";
  const tell = (why) => { if (told !== why) console.error((told = why)); };
  const done = () => { release(repo); if (queued) dequeue(repo, pid); };
  process.on("exit", done);
  while (true) {
    let q = readQueue(repo);
    if (!q.some((e) => e.pid === pid)) { enqueue(repo, owner, pid); queued = true; q = readQueue(repo); }
    if (q[0]?.pid === pid) {
      const gb = free() / 2 ** 30;
      if (gb < floor) tell(`checks lock: waiting, ${gb.toFixed(1)} GB free is under the ${floor} GB floor`);
      else if (acquire(repo, owner, pid, isHolder, { staleMinutes })) break;
      else { const h = holder(repo); tell(`checks lock busy: held by ${h?.owner ?? "?"}${h?.minutes != null ? `, ${h.minutes} min` : ""}`); }
    } else tell(`checks lock busy: queue position ${q.findIndex((e) => e.pid === pid) + 1} of ${q.length}`);
    await sleep(poll);
  }
  dequeue(repo, pid);
  queued = false;
  try {
    return await exec(command, cwd, undefined, maxMinutes);
  } finally {
    done();
  }
}

/** Runs under the lock and retries transient failures (AV-217), releasing the lock during each backoff. */
export async function runWithRetry(repo, owner, command, opts = {}, retryOpts = {}) {
  const floor = opts.floor ?? FLOOR_GB;
  const free = opts.free ?? freemem;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const waitMemory = async () => { while (free() / 2 ** 30 < floor) await sleep(opts.poll ?? 3000); };
  let last = {};
  const r = await withRetry(async () => (last = await runJob(repo, owner, command, opts)), { waitMemory, ...retryOpts });
  return last.timeout ? { ...r, cause: last.timeout } : r;
}

// Heavy-job requests (AV-211): a worker queues a named job and moves on; the orchestrator drains the queue one at a time.
export const jobsFile = (home) => join(home, ".peep", "jobs.queue");

export function readJobs(home) {
  let text = "";
  try { text = readFileSync(jobsFile(home), "utf8"); } catch {}
  return text.split("\n").flatMap((l) => { try { const j = JSON.parse(l); return j?.id && Array.isArray(j.command) ? [j] : []; } catch { return []; } });
}

/** Queues `{ name, repo, command, owner, report }` and returns the job with its id; never runs it. */
export function request(home, { name, repo, command, owner = "agent", report = "" }, now = Date.now()) {
  const job = { id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name, repo, command, owner, report, since: now };
  mkdirSync(dirname(jobsFile(home)), { recursive: true });
  appendFileSync(jobsFile(home), JSON.stringify(job) + "\n");
  return job;
}

const dropJob = (home, id) => writeFileSync(jobsFile(home), readJobs(home).filter((j) => j.id !== id).map((j) => JSON.stringify(j) + "\n").join(""));

/** Runs every queued job in arrival order through the lock with retries, appends each result line to the job's report, and returns the lines. */
export async function drain(home, { runOne = (j) => runWithRetry(home, `${j.owner}/${j.name}`, j.command, { cwd: j.repo, maxMinutes: CAP_MINUTES }), now = () => new Date() } = {}) {
  const lines = [];
  for (let job = readJobs(home)[0]; job; job = readJobs(home)[0]) {
    const r = await runOne(job);
    const line = `heavy job ${job.name} (${job.command.join(" ")}): ${r.ok ? "green" : "red"}, ${formatRetry(r)}, ${now().toISOString().slice(0, 16).replace("T", " ")}`;
    if (job.report) { mkdirSync(dirname(job.report), { recursive: true }); appendFileSync(job.report, `\n${line}\n`); }
    dropJob(home, job.id);
    lines.push(line);
  }
  return lines;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const dash = args.indexOf("--");
  const opt = (name) => { const i = args.indexOf(name); return i > 0 && (dash < 0 || i < dash) ? args[i + 1] : undefined; };
  const num = (name, d) => (opt(name) !== undefined && Number.isFinite(Number(opt(name))) ? Number(opt(name)) : d);
  const usage = "usage: node lock.mjs run <repo> [--owner <who>] [--cwd <dir>] [--floor <GB>] [--stale <minutes>] [--max-minutes <N>] [--retry] -- <command...>\n"
    + "       node lock.mjs request <repo> --name <job> [--owner <who>] [--report <file>] -- <command...>\n"
    + "       node lock.mjs drain | jobs";
  const home = machineLockHome();
  if (args[0] === "jobs") {
    for (const j of readJobs(home)) console.log(`${j.name} [${j.owner}] ${j.repo}: ${j.command.join(" ")}`);
    process.exit(0);
  }
  if (args[0] === "drain") {
    for (const l of await drain(home)) console.log(l);
    process.exit(0);
  }
  if (!["run", "request"].includes(args[0]) || !args[1] || dash < 0 || dash === args.length - 1 || (args[0] === "request" && !opt("--name"))) {
    console.error(usage);
    process.exit(2);
  }
  const repo = resolveRepo(args[1]);
  const command = args.slice(dash + 1);
  if (args[0] === "request") {
    const job = request(home, { name: opt("--name"), repo: resolve(repo), command, owner: opt("--owner") ?? "agent", report: opt("--report") ? resolve(opt("--report")) : "" });
    console.log(`queued heavy job ${job.name} (${job.id}); the orchestrator runs it under the lock and writes the result to ${job.report || "its drain output"}`);
    process.exit(0);
  }
  const opts = { cwd: opt("--cwd") ? resolveRepo(opt("--cwd")) : repo, floor: num("--floor", FLOOR_GB), staleMinutes: num("--stale", STALE_MINUTES), maxMinutes: num("--max-minutes", defaultCap(repo, home)) };
  if (args.includes("--retry")) {
    const r = await runWithRetry(repo, opt("--owner") ?? "agent", command, opts);
    console.error(formatRetry(r));
    process.exit(r.code);
  }
  process.exit(await run(repo, opt("--owner") ?? "agent", command, opts));
}
