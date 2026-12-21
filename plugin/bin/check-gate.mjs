#!/usr/bin/env node
// Usage: node check-gate.mjs [-- <the repo's fast check>]   (default: bash scripts/check.sh)
// Runs the check through the machine-wide heavy-job lock and stamps <repo>/.peep/check-gate.json {head, ok, at};
// push-guard lets a push of HEAD to main through while ok is true, head is HEAD and the tracked tree is clean (AV-205).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gateFile, setupKey } from "../hooks/stop-check.mjs";
import { machineLockHome, runJob, spawnJob } from "../hub/lock.mjs";
import { judge } from "./time-limit.mjs";

/** `{ code, output, seconds }`; seconds covers the command only, not the wait for the lock. */
const defaultRun = (cmd, root, owner) => {
  const floor = setupKey(root, "lock.floor");
  const exec = async (c, cwd) => {
    const t0 = Date.now();
    return { ...(await spawnJob(c, cwd)), seconds: (Date.now() - t0) / 1000 };
  };
  return runJob(machineLockHome(), owner, cmd, { cwd: root, exec, ...(floor && Number.isFinite(Number(floor)) ? { floor: Number(floor) } : {}) });
};

/** `{ code, stamp?, error? }`; a failed run also stamps ok: false, so an older green stamp cannot outlive it. */
export async function gate(argv, { cwd = process.cwd(), run = defaultRun, now = () => new Date() } = {}) {
  const git = (...a) => execFileSync("git", ["-C", cwd, ...a], { encoding: "utf8" }).trim();
  let root, head;
  try {
    root = git("rev-parse", "--show-toplevel");
    head = git("rev-parse", "HEAD");
  } catch { return { code: 1, error: "check-gate: not inside a git repo with a commit" }; }
  const at = argv.indexOf("--");
  let cmd = at >= 0 ? argv.slice(at + 1) : [];
  if (!cmd.length) {
    if (!fs.existsSync(path.join(root, "scripts", "check.sh"))) return { code: 64, error: "check-gate: no scripts/check.sh here; pass -- <the repo's fast check>" };
    cmd = [process.env.CLAUDE_CODE_GIT_BASH_PATH || "bash", "scripts/check.sh"];
  }
  const ran = await run(cmd, root, `${path.basename(root)}/check-gate`);
  const result = typeof ran === "number" ? { code: ran } : ran;
  // Over the fast-check limit fails the gate (AV-220), so no green stamp is written for a check that overran.
  const timed = result.seconds === undefined ? { code: result.code, lines: [] } : judge("fast", result, { root, now });
  for (const l of timed.lines) console.error(l);
  const code = timed.code;
  const stamp = { head, ok: code === 0, at: now().toISOString() };
  fs.mkdirSync(path.join(root, ".peep"), { recursive: true });
  fs.writeFileSync(gateFile(root), JSON.stringify(stamp) + "\n");
  return { code, stamp };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { code, stamp, error } = await gate(process.argv.slice(2));
  if (error) console.error(error);
  else console.error(`check-gate: ${stamp.ok ? "green, stamped" : "failed, stamped not ok"} for ${stamp.head.slice(0, 7)}`);
  process.exitCode = code;
}
