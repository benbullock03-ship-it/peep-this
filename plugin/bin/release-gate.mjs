#!/usr/bin/env node
// Usage: node release-gate.mjs -- <the repo's release dry-run command>
// Runs it and stamps <repo>/.peep/release-gate.json {head, ok, at}; push-guard lets a release through while ok is true and head is HEAD.
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const quote = (a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);

function defaultRun(cmd, cwd) {
  const line = cmd.length === 1 ? cmd[0] : cmd.map(quote).join(" ");
  return spawnSync(line, { cwd, shell: true, stdio: "inherit" }).status ?? 1;
}

/** `{ code, stamp?, error? }`; a failed run also stamps ok: false, so an older green stamp cannot outlive it. */
export function gate(argv, { cwd = process.cwd(), run = defaultRun, now = () => new Date() } = {}) {
  const at = argv.indexOf("--");
  const cmd = at >= 0 ? argv.slice(at + 1) : argv;
  if (!cmd.length) return { code: 64, error: "usage: node release-gate.mjs -- <the repo's release dry-run command>" };
  const git = (...a) => execFileSync("git", ["-C", cwd, ...a], { encoding: "utf8" }).trim();
  let root, head;
  try {
    root = git("rev-parse", "--show-toplevel");
    head = git("rev-parse", "HEAD");
  } catch { return { code: 1, error: "release-gate: not inside a git repo with a commit" }; }
  const code = run(cmd, cwd);
  const stamp = { head, ok: code === 0, at: now().toISOString() };
  fs.mkdirSync(path.join(root, ".peep"), { recursive: true });
  fs.writeFileSync(path.join(root, ".peep", "release-gate.json"), JSON.stringify(stamp) + "\n");
  return { code, stamp };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { code, stamp, error } = gate(process.argv.slice(2));
  if (error) console.error(error);
  else console.error(`release-gate: ${stamp.ok ? "green, stamped" : "failed, stamped not ok"} for ${stamp.head.slice(0, 7)}`);
  process.exitCode = code;
}
