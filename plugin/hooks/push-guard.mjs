#!/usr/bin/env node
// PreToolUse hook: blocks pushes, merges and deploys (AV-167). Reads the whole command; only allows or blocks, never rewrites it.
import { fileURLToPath } from "node:url";

const WLS = /welsh[\s/]*labour[\s/]*strategy/i;
const GIT_PUSH = /\bgit\b[^;&|\n]*\spush\b/;
const MESSAGE = /\s-m\s+(?:"[^"]*"|'[^']*')/g;
const GH_MERGE = /\bgh\s+pr\s+merge\b/;
const GH_CREATE = /\bgh\s+pr\s+create\b/;
const DEPLOY = /\bwrangler\b[^|;&\n]*\b(deploy|publish)\b/;
const MCP_PUSH = /^mcp__.*(push|merge|deploy|publish)/i;

const norm = (s) => s.replace(/\\+/g, "/");

/** `{ block, reason }` for one tool call: `name` and `input` as in the hook payload. */
export function decide({ tool_name: name = "", tool_input: input = {} }) {
  if (name.startsWith("mcp__")) {
    const hit = MCP_PUSH.test(name);
    const wls = WLS.test(norm(JSON.stringify(input ?? {})));
    if (hit) return { block: true, reason: `${name} pushes or merges` };
    return wls ? { block: true, reason: "Welsh Labour Strategy never leaves the machine" } : { block: false };
  }
  if (name !== "Bash") return { block: false };
  const cmd = norm(String(input.command ?? ""));
  const touchesWls = WLS.test(cmd);
  const push = GIT_PUSH.test(cmd.replace(MESSAGE, " "));
  const merge = GH_MERGE.test(cmd) && !/--auto\b/.test(cmd);
  const deploy = DEPLOY.test(cmd);
  if (touchesWls && (push || GH_MERGE.test(cmd) || GH_CREATE.test(cmd) || deploy)) {
    return { block: true, reason: "Welsh Labour Strategy never leaves the machine" };
  }
  if (push) return { block: true, reason: "git push needs the owner's yes" };
  if (merge) return { block: true, reason: "gh pr merge needs the owner's yes (--auto is allowed)" };
  if (deploy) return { block: true, reason: "wrangler deploy needs the owner's yes" };
  return { block: false };
}

async function main() {
  let raw = "";
  for await (const c of process.stdin) raw += c;
  let event;
  try { event = JSON.parse(raw); } catch { process.exit(0); }
  const { block, reason } = decide(event);
  if (block) {
    process.stderr.write(`peep push guard: ${reason}. Report the command for the owner to run.\n`);
    process.exit(2);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
