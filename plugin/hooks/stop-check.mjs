#!/usr/bin/env node
// Stop hook: runs the repo's scripts/check.sh through the heavy-job lock and exits 2 on failure so the session carries on (AV-165, AV-206). Fails open.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { freemem } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { acquire, bashPath, FLOOR_GB, machineLockHome, readQueue, release } from "../hub/lock.mjs";

export const MAX_TRIES = 3;

export function repoRoot(cwd) {
  for (let d = path.resolve(cwd); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, ".git"))) return d;
    if (path.dirname(d) === d) return null;
  }
}

/** Hash of HEAD plus `git status --porcelain` without untracked files, leaving out .peep/ where this hook keeps its state; null outside git. */
export function treeHash(root) {
  try {
    const git = (...a) => execFileSync("git", ["-C", root, ...a], { encoding: "utf8", timeout: 5000 });
    return createHash("sha256").update(git("rev-parse", "HEAD") + git("status", "--porcelain", "--untracked-files=no", "--", ".", ":(exclude).peep")).digest("hex");
  } catch { return null; }
}

/** One flat `key: value` from `.peep/setup.md`, or undefined. */
export function setupKey(root, key) {
  try {
    const m = fs.readFileSync(path.join(root, ".peep", "setup.md"), "utf8").match(new RegExp(`^${key.replace(/\./g, "\\.")}:[ \\t]*(.+)$`, "m"));
    return m?.[1].trim().replace(/^["']|["']$/g, "");
  } catch { return undefined; }
}

/** Generated files the gate's clean-tree test skips: setup key `gate.ignore`, comma-separated paths. */
export const gateIgnore = (root) => (setupKey(root, "gate.ignore") ?? "").replace(/^\[|\]$/g, "").split(",").map((s) => s.trim()).filter(Boolean);

/** No tracked change outside .peep/ and the gate's ignore list. */
export function trackedClean(root, ignore = gateIgnore(root)) {
  try {
    const excl = [".peep", ...ignore].map((p) => `:(exclude)${p}`);
    return !execFileSync("git", ["-C", root, "status", "--porcelain", "--untracked-files=no", "--", ".", ...excl], { encoding: "utf8", timeout: 5000 }).trim();
  } catch { return false; }
}

export const gateFile = (root) => path.join(root, ".peep", "check-gate.json");

/** bin/check-gate.mjs stamped a green check for this HEAD and the tracked tree is still clean (AV-205). */
export function gatedAt(dir) {
  const root = dir && repoRoot(dir);
  if (!root) return false;
  try {
    const stamp = JSON.parse(fs.readFileSync(gateFile(root), "utf8"));
    const head = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8", timeout: 5000 }).trim();
    return stamp.ok === true && stamp.head === head && trackedClean(root);
  } catch { return false; }
}

/** Kills `pid` and every process under it; bash's own kill would leave check.sh's children running outside the lock. */
export function killTree(pid, platform = process.platform) {
  try {
    if (platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(pid)], { stdio: "ignore", timeout: 10000 });
    else process.kill(-pid, "SIGKILL");
  } catch {}
}

const UNKNOWN = { ok: true, unknown: true, output: "" };

/**
 * Tries the machine-wide heavy-job lock once (AV-206); busy, queued or under the memory floor returns `busy` at once rather than
 * wait at every turn end. On the hook's own timeout the whole check tree is killed before the lock is let go.
 */
async function defaultRun(file, root, timeout = 170000, env = process.env) {
  const configured = env.CLAUDE_CODE_GIT_BASH_PATH;
  if (configured && path.isAbsolute(configured) && !fs.existsSync(configured)) return UNKNOWN;
  const home = machineLockHome(env);
  const floor = Number(setupKey(root, "lock.floor") ?? FLOOR_GB);
  if (freemem() / 2 ** 30 < floor || readQueue(home).length || !acquire(home, `${path.basename(root)}/stop-check`)) return { ...UNKNOWN, busy: true };
  try {
    return await new Promise((done) => {
      let output = "";
      const child = spawn(bashPath(env) || "bash", [path.relative(root, file).replace(/\\/g, "/")], { cwd: root, detached: process.platform !== "win32", windowsHide: true });
      child.stdout.on("data", (b) => { output += b; });
      child.stderr.on("data", (b) => { output += b; });
      const timer = setTimeout(() => { killTree(child.pid); done(UNKNOWN); }, timeout);
      child.on("error", () => { clearTimeout(timer); done(UNKNOWN); });
      child.on("close", (code) => {
        clearTimeout(timer);
        done(code === null ? UNKNOWN : { ok: code === 0, output: output.trim().split("\n").slice(-30).join("\n") });
      });
    });
  } finally {
    release(home);
  }
}

const stateFile = (root) => path.join(root, ".peep", "stop-check.json");
function readState(root) {
  try { return JSON.parse(fs.readFileSync(stateFile(root), "utf8")); } catch { return {}; }
}
function writeState(root, s) {
  try {
    fs.mkdirSync(path.dirname(stateFile(root)), { recursive: true });
    fs.writeFileSync(stateFile(root), JSON.stringify(s));
  } catch {}
}

const giveUp = `scripts/check.sh still fails after ${MAX_TRIES} tries, so Peep lets this session stop. Report it as red.`;

/** Setup key `stopCheck`: `off`, or the seconds the hook may wait (queue included), capped under the hook's 180 s. */
function stopCheckSetting(root) {
  const v = setupKey(root, "stopCheck");
  if (v === "off") return { off: true };
  const s = Number(v);
  return Number.isFinite(s) && s > 0 ? { timeout: Math.min(s, 170) * 1000 } : {};
}

const deferred = (secs) => `scripts/check.sh gave no result within ${secs} s (slow, queued behind another heavy job, or bash missing), so nothing was stamped. Run check-gate before pushing to main.`;
const deferredBusy = "scripts/check.sh was deferred: another heavy job holds the machine lock (or memory is under the floor), so nothing was stamped. Run check-gate before pushing to main.";

/** `{ code, message?, systemMessage? }`; `run`, `hash` and `gated` are injectable. */
export async function check(event, { run = defaultRun, hash = treeHash, gated = gatedAt, timeout } = {}) {
  const root = repoRoot(event.cwd || process.cwd());
  const script = root && path.join(root, "scripts", "check.sh");
  if (!script || !fs.existsSync(script)) return { code: 0 };
  const setting = stopCheckSetting(root);
  if (setting.off || gated(root)) return { code: 0 };
  const sid = String(event.session_id ?? "x");
  const state = readState(root);
  const h = hash(root);
  if (h && state.green === h) return { code: 0 };
  const tries = state.tries?.[sid] ?? 0;
  if (event.stop_hook_active && tries >= MAX_TRIES) return { code: 0, systemMessage: giveUp };
  const limit = timeout ?? setting.timeout;
  const r = await run(script, root, limit);
  if (r.ok) {
    const { [sid]: _, ...others } = state.tries ?? {};
    writeState(root, { green: r.unknown ? state.green : h, tries: others });
    return r.unknown ? { code: 0, systemMessage: r.busy ? deferredBusy : deferred(Math.round((limit ?? 170000) / 1000)) } : { code: 0 };
  }
  if (tries >= MAX_TRIES) return { code: 0, systemMessage: giveUp };
  writeState(root, { ...state, tries: { ...state.tries, [sid]: tries + 1 } });
  // The last line keeps stdout-empty, stderr-only output from reading as a missing script.
  return { code: 2, message: `scripts/check.sh failed (try ${tries + 1} of ${MAX_TRIES}). Fix it before stopping:\n${r.output}\nChecks failed` };
}

async function main() {
  let raw = "";
  for await (const c of process.stdin) raw += c;
  try {
    const { code, message, systemMessage } = await check(JSON.parse(raw));
    if (message) process.stderr.write(message + "\n");
    if (systemMessage) process.stdout.write(JSON.stringify({ systemMessage }) + "\n");
    process.exit(code);
  } catch {
    process.exit(0);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
