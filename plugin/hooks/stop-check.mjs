#!/usr/bin/env node
// Stop hook: runs the repo's scripts/check.sh and exits 2 on failure so the session carries on (AV-165). Fails open.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

function defaultRun(file, cwd, timeout = 170000) {
  const bash = process.env.CLAUDE_CODE_GIT_BASH_PATH || "bash";
  const r = spawnSync(bash, [file], { cwd, encoding: "utf8", timeout });
  // A check that could not start or outlasts the hook is unknown, not failed: fail open.
  if (r.error || r.signal || r.status === null) return { ok: true, unknown: true, output: "" };
  return { ok: r.status === 0, output: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-30).join("\n") };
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

/** `{ code, message?, systemMessage? }`; `run` and `hash` are injectable. */
export function check(event, { run = defaultRun, hash = treeHash, timeout } = {}) {
  const root = repoRoot(event.cwd || process.cwd());
  const script = root && path.join(root, "scripts", "check.sh");
  if (!script || !fs.existsSync(script)) return { code: 0 };
  const sid = String(event.session_id ?? "x");
  const state = readState(root);
  const h = hash(root);
  if (h && state.green === h) return { code: 0 };
  const tries = state.tries?.[sid] ?? 0;
  if (event.stop_hook_active && tries >= MAX_TRIES) return { code: 0, systemMessage: giveUp };
  const r = run(script, root, timeout);
  if (r.ok) {
    const { [sid]: _, ...others } = state.tries ?? {};
    writeState(root, { green: r.unknown ? state.green : h, tries: others });
    return { code: 0 };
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
    const { code, message, systemMessage } = check(JSON.parse(raw));
    if (message) process.stderr.write(message + "\n");
    if (systemMessage) process.stdout.write(JSON.stringify({ systemMessage }) + "\n");
    process.exit(code);
  } catch {
    process.exit(0);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
