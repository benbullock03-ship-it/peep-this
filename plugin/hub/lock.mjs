// Per-repo check lock: node lock.mjs run <repo> [--owner <who>] -- <command...>
// <repo>/.peep/checks.lock holds { owner, pid }; a lock whose pid is dead is cleared. Repos never wait on each other.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

export async function run(repo, owner, command, { poll = 3000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  while (!acquire(repo, owner)) await sleep(poll);
  const done = () => release(repo);
  process.on("exit", done);
  try {
    return await new Promise((resolve) => {
      const child = spawn(command.length === 1 ? command[0] : command.map((c) => (/[\s()]/.test(c) ? `"${c}"` : c)).join(" "), { cwd: repo, shell: true, stdio: "inherit" });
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
    console.error("usage: node lock.mjs run <repo> [--owner <who>] -- <command...>");
    process.exit(2);
  }
  const o = args.indexOf("--owner");
  process.exit(await run(args[1], o > 0 && o < dash ? args[o + 1] : "agent", args.slice(dash + 1)));
}
