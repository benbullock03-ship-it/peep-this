#!/usr/bin/env node
// PreToolUse hook: blocks pushes, merges and deploys (AV-167). Reads the whole command; only allows or blocks, never rewrites it.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const WLS = /welsh[\s/]*labour[\s/]*strategy/i;
const GIT_PUSH = /\bgit\b[^;&|\n]*\spush\b/;
const MESSAGE = /\s-m\s+(?:"[^"]*"|'[^']*')/g;
const GH_MERGE = /\bgh\s+pr\s+merge\b/;
const GH_CREATE = /\bgh\s+pr\s+create\b/;
const DEPLOY = /\bwrangler\b[^|;&\n]*\b(deploy|publish)\b/;
const MCP_PUSH = /^mcp__.*(push|merge|deploy|publish)/i;

const norm = (s) => s.replace(/\\+/g, "/");

const FORCE = /^(--force\S*|-f|--delete|-d|--mirror|--all|--prune|--tags)$/;
const NEVER = /^(hawk|welsh labour strategy)$/i;
const slash = (p) => norm(String(p)).replace(/\/+$/, "").toLowerCase();

/** Repos whose hub.json entry has `branchProtection: true`, as `{ name, path }`. */
export function protectedRepos(file) {
  try {
    const cfg = JSON.parse(readFileSync(file, "utf8"));
    return (cfg.projects ?? []).filter((p) => p.branchProtection === true && !NEVER.test(p.name)).map((p) => ({ name: p.name, path: slash(resolve(dirname(file), p.repo)) }));
  } catch { return []; }
}

const currentBranch = (cwd) => {
  try { return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd, encoding: "utf8", timeout: 3000 }).trim(); } catch { return ""; }
};

/**
 * Null when every `git push` in `cmd` is a plain push of a non-main branch from a repo with branchProtection; else why not.
 * `env`: `{ hubJson, branchOf }`, both injectable.
 */
export function prBranchPush(cmd, env = {}, cwd = process.cwd()) {
  const repos = protectedRepos(env.hubJson ?? process.env.PEEP_HUB_JSON ?? "");
  const branchOf = env.branchOf ?? currentBranch;
  let seen = 0;
  for (const seg of cmd.split(/[;&|\n]+/)) {
    const toks = seg.replace(/[(){}]/g, " ").match(/"[^"]*"|'[^']*'|\S+/g)?.map((t) => t.replace(/^["']|["']$/g, ""));
    const at = toks?.findIndex((t, i) => t === "push" && toks.slice(0, i).includes("git")) ?? -1;
    if (at < 0) continue;
    seen++;
    const c = toks.indexOf("-C");
    const dir = c >= 0 && c < at ? toks[c + 1] : cwd;
    const repo = repos.find((r) => slash(dir) === r.path || slash(dir).startsWith(r.path + "/"));
    if (!repo) return "git push needs the owner's yes (no hub.json entry with branchProtection: true for this repo)";
    const rest = toks.slice(at + 1);
    if (rest.some((t) => FORCE.test(t))) return "forced, deleting or bulk pushes need the owner's yes";
    const pos = rest.filter((t) => !t.startsWith("-"));
    let branch = (pos[1] ?? "HEAD").split(":").pop().replace(/^refs\/heads\//, "").replace(/^\+/, "");
    if (branch === "HEAD") branch = branchOf(dir);
    if (!branch || /^(main|master)$/.test(branch)) return "pushes to main need the owner's yes";
  }
  return seen ? null : "git push needs the owner's yes (command not understood)";
}

/** `{ block, reason }` for one tool call: `name` and `input` as in the hook payload. */
export function decide({ tool_name: name = "", tool_input: input = {}, cwd = process.cwd() }, env = {}) {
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
  if (push) {
    const why = prBranchPush(cmd.replace(MESSAGE, " "), env, cwd);
    if (why) return { block: true, reason: why };
    if (!(merge || deploy)) return { block: false };
  }
  if (merge) return { block: true, reason: "gh pr merge needs the owner's yes (--auto is allowed)" };
  if (deploy) return { block: true, reason: "wrangler deploy needs the owner's yes" };
  return { block: false };
}

/** The owner's off switch: while ~/.peep/push-guard.off exists, nothing is blocked. */
export function guardOff(home = process.env.USERPROFILE ?? process.env.HOME ?? "") {
  return existsSync(join(home, ".peep", "push-guard.off"));
}

async function main() {
  let raw = "";
  for await (const c of process.stdin) raw += c;
  let event;
  try { event = JSON.parse(raw); } catch { process.exit(0); }
  const { block, reason } = decide(event);
  if (block && !guardOff()) {
    process.stderr.write(`peep push guard: ${reason}. Report the command for the owner to run.\n`);
    process.exit(2);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
