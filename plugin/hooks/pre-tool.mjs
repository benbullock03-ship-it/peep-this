#!/usr/bin/env node
// The one PreToolUse hook: guard-shell and push-guard on shell and push-capable MCP calls, tweet-nudge on edits. Each module loads only for the tools it covers.
import { readFileSync } from "node:fs";
import module from "node:module";
import { fileURLToPath } from "node:url";

// Caches compiled modules on disk (Node 22.1+), cutting the per-call load of the lazy imports below.
module.enableCompileCache?.();

const SHELL = new Set(["Bash", "PowerShell"]);
const EDIT = new Set(["Edit", "Write", "MultiEdit"]);
const out = (fields) => JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", ...fields } });

/** `{ code, stdout?, stderr? }` for one PreToolUse event; `home` holds ~/.peep/push-guard.off. */
export async function handle(event, { home } = {}) {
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
  if (decision === "ask") return { code: 0, stdout: out({ permissionDecision: "ask", permissionDecisionReason: `peep push guard: ${reason}` }) };
  return { code: 2, stderr: `peep push guard: ${reason}. Report the command for the owner to run.` };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let event;
  try { event = JSON.parse(readFileSync(0, "utf8")); } catch { process.exit(0); }
  const { code, stdout, stderr } = await handle(event);
  if (stdout) process.stdout.write(stdout + "\n");
  if (stderr) process.stderr.write(stderr + "\n");
  process.exitCode = code;
}
