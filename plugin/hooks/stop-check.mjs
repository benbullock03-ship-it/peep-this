#!/usr/bin/env node
// Stop hook: runs the repo's scripts/check-fast and exits 2 on failure so the session carries on (AV-165). Fails open.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const MAX_BLOCKS = 8;
const RUNNERS = { "": ["bash"], ".sh": ["bash"], ".mjs": ["node"], ".js": ["node"], ".cmd": ["cmd", "/c"], ".bat": ["cmd", "/c"] };

export function findScript(cwd) {
  for (let d = path.resolve(cwd); ; d = path.dirname(d)) {
    for (const ext of Object.keys(RUNNERS)) {
      const f = path.join(d, "scripts", "check-fast" + ext);
      if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
    }
    if (fs.existsSync(path.join(d, ".git")) || path.dirname(d) === d) return null;
  }
}

function defaultRun(file, cwd, timeout = 110000) {
  let [cmd, ...pre] = RUNNERS[path.extname(file)];
  if (cmd === "bash" && process.env.CLAUDE_CODE_GIT_BASH_PATH) cmd = process.env.CLAUDE_CODE_GIT_BASH_PATH;
  const r = spawnSync(cmd, [...pre, file], { cwd, encoding: "utf8", timeout });
  // A check that could not start or outlasts the hook is unknown, not failed: fail open.
  if (r.error || r.signal) return { ok: true, output: "" };
  return { ok: r.status === 0 && !r.error, output: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n").slice(-30).join("\n") };
}

/** `{ code, message }`; `counts` is where the per-session block count lives. */
export function check(event, { run = defaultRun, dir = os.tmpdir(), timeout } = {}) {
  const cwd = event.cwd || process.cwd();
  const script = findScript(cwd);
  if (!script) return { code: 0 };
  const counter = path.join(dir, `peep-stop-${String(event.session_id ?? "x").replace(/\W/g, "")}.count`);
  let n = 0;
  try { n = Number(fs.readFileSync(counter, "utf8")) || 0; } catch {}
  if (event.stop_hook_active && n >= MAX_BLOCKS) return { code: 0 };
  const r = run(script, cwd, timeout);
  if (r.ok) {
    try { fs.rmSync(counter, { force: true }); } catch {}
    return { code: 0 };
  }
  if (n >= MAX_BLOCKS) return { code: 0 };
  try { fs.writeFileSync(counter, String(n + 1)); } catch {}
  return { code: 2, message: `scripts/check-fast failed (block ${n + 1} of ${MAX_BLOCKS}). Fix it before stopping:\n${r.output}` };
}

async function main() {
  let raw = "";
  for await (const c of process.stdin) raw += c;
  try {
    const { code, message } = check(JSON.parse(raw));
    if (message) process.stderr.write(message + "\n");
    process.exit(code);
  } catch {
    process.exit(0);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
