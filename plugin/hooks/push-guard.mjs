#!/usr/bin/env node
// PreToolUse hook: holds pushes to main, releases, merges and deploys for the owner (AV-167). Reads the whole command; never rewrites it.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const GIT_PUSH = /\bgit\b[^;&|\n]*\spush\b/;
const MESSAGE = /\s-m\s+(?:"[^"]*"|'[^']*')/g;
const GH_MERGE = /\bgh\s+pr\s+merge\b/;
const GH_API_MERGE = /\bgh\s+api\b[^;&|\n]*merge/;
const GH_RELEASE = /\bgh\s+release\s+(create|delete|edit|upload)\b/;
const DEPLOY = /\bwrangler\b[^|;&\n]*\b(deploy|publish)\b|\bfly(ctl)?\b[^|;&\n]*\bdeploy\b/;
const MCP_PUSH = /(^|_)(push|merge|deploy)/i;
const FORCE = /^(--force\S*|-f|--delete|-d|--mirror|--all|--prune|--tags)$/;
const RELEASE_REF = /^(release\S*|explained-release)$/;
const INTERPRETER = /(^|\/)(python[\d.]*|py|node|bash|sh|pwsh|powershell)(\.exe)?$/i;
const SCRIPT = /(^|[/.])(release|push_data)(\.\w+)?$/;

const norm = (s) => s.replace(/\\+/g, "/");
const tokens = (seg) => seg.replace(/[(){}]/g, " ").match(/"[^"]*"|'[^']*'|\S+/g)?.map((t) => t.replace(/^["']|["']$/g, "")) ?? [];

const currentBranch = (cwd) => {
  try { return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd, encoding: "utf8", timeout: 3000 }).trim(); } catch { return ""; }
};

/** The release or push_data script a segment runs, if any; reading the file (cat, grep) does not count. */
function releaseScript(seg) {
  const t = tokens(seg);
  while (t.length && (t[0] === "&" || /^\w+=/.test(t[0]))) t.shift();
  if (!t.length) return null;
  if (/^(npm|pnpm|yarn)$/.test(t[0])) return t.find((x, i) => i > 1 && /^(release|deploy)\b/.test(x) && t.slice(1, i).includes("run")) ?? null;
  let i = 0;
  if (INTERPRETER.test(t[0])) {
    i = 1;
    while (i < t.length && t[i].startsWith("-") && t[i] !== "-m") i++;
    if (t[i] === "-m") i++;
  }
  const target = t[i] ?? "";
  if (!SCRIPT.test(target)) return null;
  return t.slice(i + 1).some((x) => /^--dry(-run)?$/.test(x)) ? null : target;
}

/** Per `git push` segment: deny forced, bulk and release pushes, ask for main, allow other branches. */
export function pushDecision(cmd, env = {}, cwd = process.cwd()) {
  const branchOf = env.branchOf ?? currentBranch;
  let ask = null;
  for (const seg of cmd.split(/[;&|\n]+/)) {
    const toks = tokens(seg);
    const at = toks.findIndex((t, i) => t === "push" && toks.slice(0, i).includes("git"));
    if (at < 0) continue;
    const c = toks.indexOf("-C");
    const dir = c >= 0 && c < at ? toks[c + 1] : cwd;
    const rest = toks.slice(at + 1);
    if (rest.some((t) => FORCE.test(t))) return { decision: "deny", reason: "forced, deleting or bulk pushes need the owner's yes" };
    const refs = rest.filter((t) => !t.startsWith("-")).slice(1);
    for (const ref of refs.length ? refs : ["HEAD"]) {
      if (ref.startsWith("+")) return { decision: "deny", reason: "forced pushes need the owner's yes" };
      let dst = ref.split(":").pop().replace(/^refs\/heads\//, "");
      if (dst === "HEAD") dst = branchOf(dir);
      if (RELEASE_REF.test(dst)) return { decision: "deny", reason: `a push to ${dst} is a release and needs the owner's yes` };
      if (!dst || /^(main|master)$/.test(dst)) ask = "a push to main needs a green fast check, and Peep keeps no record of one: confirm the check is green";
    }
  }
  return ask ? { decision: "ask", reason: ask } : { decision: "allow" };
}

/** `{ decision: "allow" | "ask" | "deny", reason }` for one tool call, as in the hook payload. */
export function decide({ tool_name: name = "", tool_input: input = {}, cwd = process.cwd() }, env = {}) {
  if (name.startsWith("mcp__")) {
    return MCP_PUSH.test(name.split("__").pop()) ? { decision: "deny", reason: `${name} pushes, merges or deploys` } : { decision: "allow" };
  }
  if (name !== "Bash" && name !== "PowerShell") return { decision: "allow" };
  const cmd = norm(String(input.command ?? "")).replace(MESSAGE, " ");
  if (GH_MERGE.test(cmd) && !/--auto\b/.test(cmd)) return { decision: "deny", reason: "gh pr merge needs the owner's yes (--auto is allowed)" };
  if (GH_API_MERGE.test(cmd)) return { decision: "deny", reason: "a merge through gh api needs the owner's yes" };
  if (DEPLOY.test(cmd)) return { decision: "deny", reason: "deploys need the owner's yes" };
  if (GH_RELEASE.test(cmd)) return { decision: "deny", reason: "GitHub releases need the owner's yes" };
  for (const seg of cmd.split(/[;&|\n]+/)) {
    const s = releaseScript(seg);
    if (s) return { decision: "deny", reason: `${s} releases or pushes data and needs the owner's yes` };
  }
  return GIT_PUSH.test(cmd) ? pushDecision(cmd, env, cwd) : { decision: "allow" };
}

/** The owner's off switch: while ~/.peep/push-guard.off exists, nothing is held. */
export function guardOff(home = process.env.USERPROFILE ?? process.env.HOME ?? "") {
  return existsSync(join(home, ".peep", "push-guard.off"));
}

async function main() {
  let raw = "";
  for await (const c of process.stdin) raw += c;
  let event;
  try { event = JSON.parse(raw); } catch { process.exit(0); }
  const { decision, reason } = decide(event);
  if (decision === "allow" || guardOff()) return;
  if (decision === "ask") {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: `peep push guard: ${reason}` } }) + "\n");
    return;
  }
  process.stderr.write(`peep push guard: ${reason}. Report the command for the owner to run.\n`);
  process.exit(2);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
