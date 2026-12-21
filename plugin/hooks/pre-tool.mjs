#!/usr/bin/env node
// The one PreToolUse hook: guard-shell and push-guard on shell and push-capable MCP calls, tweet-nudge on edits. Each module loads only for the tools it covers.
import fs, { readFileSync } from "node:fs";
import module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Caches compiled modules on disk (Node 22.1+), cutting the per-call load of the lazy imports below.
module.enableCompileCache?.();

const SHELL = new Set(["Bash", "PowerShell"]);
const EDIT = new Set(["Edit", "Write", "MultiEdit"]);
const out = (fields) => JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", ...fields } });

/** `{ code, stdout?, stderr? }` for one PreToolUse event; `home` holds ~/.peep/push-guard.off. */
export async function handle(event, { home, env = process.env } = {}) {
  const name = String(event.tool_name ?? "");
  if (EDIT.has(name)) {
    const { liveNudge } = await import("./tweet-nudge.mjs");
    const ctx = liveNudge(event);
    return ctx ? { code: 0, stdout: out({ additionalContext: ctx }) } : { code: 0 };
  }
  if (SHELL.has(name)) {
    const { reason } = await import("./guard-shell.mjs");
    const why = reason(String(event.tool_input?.command ?? ""));
    if (why) return { code: 2, stderr: `guard_shell: ${why}` };
  } else if (!name.startsWith("mcp__")) {
    return { code: 0 };
  }
  const { decide, guardOff } = await import("./push-guard.mjs");
  const { decision, reason } = decide(event);
  if (decision === "allow" || guardOff(home)) return { code: 0 };
  if (decision === "ask" && !headless(env)) return { code: 0, stdout: out({ permissionDecision: "ask", permissionDecisionReason: `peep push guard: ${reason}` }) };
  if (decision === "ask") {
    const command = String(event.tool_input?.command ?? event.tool_name);
    const file = fileAsk(event, reason, command);
    return { code: 2, stderr: `peep push guard: ${reason}. This run is headless, so nobody can answer an ask: it is filed for the owner${file ? ` in ${file}` : ""}. Do not retry; report this exact command for the owner to run: ${command}` };
  }
  return { code: 2, stderr: `peep push guard: ${reason}. Report the command for the owner to run.` };
}

/** `claude -p` and SDK runs set CLAUDE_CODE_ENTRYPOINT to sdk-*; the interactive CLI sets cli. */
export const headless = (env = process.env) => /^sdk/.test(env.CLAUDE_CODE_ENTRYPOINT ?? "");

/** Appends the unanswerable ask to <repo>/.peep/asks.jsonl, which the hub files as an `owed: you` ticket; the file path, or "" on failure. */
export function fileAsk(event, reason, command, now = new Date()) {
  try {
    let root = path.resolve(event.cwd || process.cwd());
    while (!fs.existsSync(path.join(root, ".git")) && path.dirname(root) !== root) root = path.dirname(root);
    const file = path.join(root, ".peep", "asks.jsonl");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at: now.toISOString(), session: event.session_id ?? "", reason, command }) + "\n");
    return file;
  } catch { return ""; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let event;
  try { event = JSON.parse(readFileSync(0, "utf8")); } catch { process.exit(0); }
  const { code, stdout, stderr } = await handle(event);
  if (stdout) process.stdout.write(stdout + "\n");
  if (stderr) process.stderr.write(stderr + "\n");
  process.exitCode = code;
}
