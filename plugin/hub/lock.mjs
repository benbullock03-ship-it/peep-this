// Check lock: node lock.mjs run <repo> [--owner <who>] [--cwd <dir>] -- <command...>
// <repo>/.peep/checks.lock holds { owner, pid }; a lock whose pid is dead is cleared. The command runs in <repo>, or in
// --cwd when the lock folder is shared (the hub locks its home so only one heavy job runs on the machine).
// Waiters queue in <repo>/.peep/checks.queue (JSON lines) and take the lock only as the first live entry.
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const lockFile = (repo) => join(repo, ".peep", "checks.lock");

export const pidAlive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
};

/** True when the lock is now ours; false when a live process holds it. */
export function acquire(repo, owner, pid = process.pid, alive = pidAlive) {
  const file = lockFile(repo);
  mkdirSync(dirname(file), { recursive: true });
  for (let tries = 0; tries < 3; tries++) {
    try {
      writeFileSync(file, JSON.stringify({ owner, pid }), { flag: "wx" });
      return true;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
    }
    let held;
    try { held = JSON.parse(readFileSync(file, "utf8")); } catch { held = {}; }
    if (held.pid && alive(held.pid)) return false;
    rmSync(file, { force: true });
  }
  return false;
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

export async function run(repo, owner, command, { poll = 3000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), cwd = repo } = {}) {
  const pid = process.pid;
  let queued = false;
  let told = false;
  const done = () => { release(repo); if (queued) dequeue(repo, pid); };
  process.on("exit", done);
  while (true) {
    let q = readQueue(repo);
    if (!q.some((e) => e.pid === pid)) { enqueue(repo, owner, pid); queued = true; q = readQueue(repo); }
    if (q[0]?.pid === pid && acquire(repo, owner)) break;
    if (!told) { console.error(`checks lock busy: queue position ${q.findIndex((e) => e.pid === pid) + 1} of ${q.length}`); told = true; }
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
    console.error("usage: node lock.mjs run <repo> [--owner <who>] [--cwd <dir>] -- <command...>");
    process.exit(2);
  }
  const opt = (name) => { const i = args.indexOf(name); return i > 0 && i < dash ? args[i + 1] : undefined; };
  process.exit(await run(args[1], opt("--owner") ?? "agent", args.slice(dash + 1), { cwd: opt("--cwd") ?? args[1] }));
}
