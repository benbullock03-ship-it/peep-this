// Check lock: node lock.mjs run <repo> [--owner <who>] [--cwd <dir>] [--floor <GB>] [--stale <minutes>] -- <command...>
// <repo>/.peep/checks.lock holds { owner, pid, since }; a lock whose pid is dead, or older than the stale limit, is cleared.
// The command runs in <repo>, or in --cwd when the lock folder is shared (machineLockHome: one heavy job on the machine).
// Waiters queue in <repo>/.peep/checks.queue (JSON lines) and take the lock only as the first live entry, with free memory at or over the floor.
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { freemem, homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const lockFile = (repo) => join(repo, ".peep", "checks.lock");

/** The folder whose .peep/checks.lock every hook, gate and hub brief shares, so one heavy job runs on the machine. */
export const machineLockHome = (env = process.env) => env.PEEP_LOCK_HOME || homedir();

export const pidAlive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
};

export const FLOOR_GB = 3;
export const STALE_MINUTES = 120;

/** True when the lock is now ours; false when a live process holds it within the stale limit (a hung child past it loses the lock). */
export function acquire(repo, owner, pid = process.pid, alive = pidAlive, { now = Date.now(), staleMinutes = STALE_MINUTES } = {}) {
  const file = lockFile(repo);
  mkdirSync(dirname(file), { recursive: true });
  for (let tries = 0; tries < 3; tries++) {
    try {
      writeFileSync(file, JSON.stringify({ owner, pid, since: now }), { flag: "wx" });
      return true;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    let held;
    try { held = JSON.parse(readFileSync(file, "utf8")); } catch { held = {}; }
    if (held.pid && alive(held.pid) && !(held.since && now - held.since > staleMinutes * 60000)) return false;
    rmSync(file, { force: true });
  }
  return false;
}

/** `{ owner, minutes }` of a live holder, for the hub page; null when free. */
export function holder(repo, now = Date.now(), alive = pidAlive) {
  try {
    const held = JSON.parse(readFileSync(lockFile(repo), "utf8"));
    if (!held.pid || !alive(held.pid)) return null;
    return { owner: String(held.owner ?? "?"), minutes: held.since ? Math.max(0, Math.floor((now - held.since) / 60000)) : null };
  } catch { return null; }
}

export function release(repo, pid = process.pid) {
  try {
    if (JSON.parse(readFileSync(lockFile(repo), "utf8")).pid === pid) rmSync(lockFile(repo), { force: true });
  } catch {}
}

export const queueFile = (repo) => join(repo, ".peep", "checks.queue");

/** Live queue entries in arrival order; garbled lines and dead pids are skipped. */
export function readQueue(repo, alive = pidAlive) {
  let text = "";
  try { text = readFileSync(queueFile(repo), "utf8"); } catch {}
  const out = [];
  for (const line of text.split("\n")) {
    try {
      const e = JSON.parse(line);
      if (e && e.pid && alive(e.pid)) out.push(e);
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

export async function run(repo, owner, command, { poll = 3000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), cwd = repo, floor = FLOOR_GB, free = freemem, staleMinutes = STALE_MINUTES } = {}) {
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
      else if (acquire(repo, owner, pid, pidAlive, { staleMinutes })) break;
      else { const h = holder(repo); tell(`checks lock busy: held by ${h?.owner ?? "?"}${h?.minutes != null ? `, ${h.minutes} min` : ""}`); }
    } else tell(`checks lock busy: queue position ${q.findIndex((e) => e.pid === pid) + 1} of ${q.length}`);
    await sleep(poll);
  }
  dequeue(repo, pid);
  queued = false;
  try {
    return await new Promise((resolve) => {
      const child = spawn(command.length === 1 ? command[0] : command.map((c) => (/[\s()]/.test(c) ? `"${c}"` : c)).join(" "), { cwd, shell: true, stdio: "inherit" });
      child.on("exit", (code) => resolve(code ?? 1));
      child.on("error", () => resolve(1));
    });
  } finally {
    done();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const dash = args.indexOf("--");
  if (args[0] !== "run" || !args[1] || dash < 0 || dash === args.length - 1) {
    console.error("usage: node lock.mjs run <repo> [--owner <who>] [--cwd <dir>] [--floor <GB>] [--stale <minutes>] -- <command...>");
    process.exit(2);
  }
  const opt = (name) => { const i = args.indexOf(name); return i > 0 && i < dash ? args[i + 1] : undefined; };
  const num = (name, d) => (opt(name) !== undefined && Number.isFinite(Number(opt(name))) ? Number(opt(name)) : d);
  process.exit(await run(args[1], opt("--owner") ?? "agent", args.slice(dash + 1), { cwd: opt("--cwd") ?? args[1], floor: num("--floor", FLOOR_GB), staleMinutes: num("--stale", STALE_MINUTES) }));
}
