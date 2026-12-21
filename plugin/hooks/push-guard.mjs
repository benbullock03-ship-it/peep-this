// Holds pushes to main, releases, merges and deploys for the owner (AV-167), run from pre-tool.mjs. Reads the whole command; never rewrites it.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { repoRoot, treeHash } from "./stop-check.mjs";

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

/** The directory a `cd <dir>` segment moves to, relative to `cur`, or null when the segment is not a cd. */
const cdTarget = (seg, cur) => {
  const t = tokens(seg);
  if (t[0] !== "cd") return null;
  const arg = t.slice(1).find((x) => !/^\/[dD]$|^-[LP]$/.test(x));
  return arg ? resolve(cur, norm(arg).replace(/^\/([a-zA-Z])\//, "$1:/")) : null;
};

const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", timeout: 3000 });
const currentBranch = (dir) => {
  try { return git(dir, "rev-parse", "--abbrev-ref", "HEAD").trim(); } catch { return ""; }
};
const readJson = (file) => {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return {}; }
};

/** stop-check's last green run (.peep/stop-check.json) is this HEAD with no tracked changes outside .peep/ (AV-197). */
export function greenAt(dir) {
  const root = repoRoot(dir);
  if (!root) return false;
  try {
    if (git(root, "status", "--porcelain", "--untracked-files=no", "--", ".", ":(exclude).peep").trim()) return false;
  } catch { return false; }
  const green = readJson(join(root, ".peep", "stop-check.json")).green;
  return Boolean(green) && green === treeHash(root);
}

/** bin/release-gate.mjs recorded a green release dry run (.peep/release-gate.json) for this HEAD. */
export function releasedAt(dir) {
  const root = repoRoot(dir);
  if (!root) return false;
  const stamp = readJson(join(root, ".peep", "release-gate.json"));
  try { return stamp.ok === true && stamp.head === git(root, "rev-parse", "HEAD").trim(); } catch { return false; }
}

const GATE = "run `node <peep plugin>/bin/release-gate.mjs -- <the repo's release dry run>` on this HEAD first";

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

/**
 * Per `git push` segment: deny forced and bulk pushes; a release push needs a release-gate stamp for HEAD;
 * a push of HEAD to main passes on stop-check's green run for HEAD with a clean tree, and asks otherwise.
 */
export function pushDecision(cmd, env = {}, cwd = process.cwd()) {
  const branchOf = env.branchOf ?? currentBranch;
  const green = env.green ?? greenAt;
  const released = env.released ?? releasedAt;
  let ask = null;
  let cur = cwd;
  for (const seg of cmd.split(/[;&|\n]+/)) {
    cur = cdTarget(seg, cur) ?? cur;
    const toks = tokens(seg);
    const at = toks.findIndex((t, i) => t === "push" && toks.slice(0, i).includes("git"));
    if (at < 0) continue;
    const c = toks.indexOf("-C");
    const dir = resolve(cur, c >= 0 && c < at ? toks[c + 1] : ".");
    const rest = toks.slice(at + 1);
    if (rest.some((t) => FORCE.test(t))) return { decision: "deny", reason: "forced, deleting or bulk pushes need the owner's yes" };
    const refs = rest.filter((t) => !t.startsWith("-")).slice(1);
    for (const ref of refs.length ? refs : ["HEAD"]) {
      if (ref.startsWith("+")) return { decision: "deny", reason: "forced pushes need the owner's yes" };
      const src = ref.split(":")[0];
      let dst = ref.split(":").pop().replace(/^refs\/heads\//, "");
      if (dst === "HEAD") dst = branchOf(dir);
      if (RELEASE_REF.test(dst)) {
        if (released(dir)) continue;
        return { decision: "deny", reason: `a push to ${dst} is a release: ${GATE}` };
      }
      const isHead = src === "HEAD" || src === branchOf(dir);
      if ((!dst || /^(main|master)$/.test(dst)) && !(isHead && green(dir))) {
        ask = "a push to main needs a green fast check, and .peep/stop-check.json has no green run for this HEAD with a clean tree: commit, let scripts/check.sh pass, then push, or confirm the check is green";
      }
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
  let cur = cwd;
  for (const seg of cmd.split(/[;&|\n]+/)) {
    cur = cdTarget(seg, cur) ?? cur;
    const s = releaseScript(seg);
    if (s && !(env.released ?? releasedAt)(cur)) return { decision: "deny", reason: `${s} releases or pushes data: ${GATE}` };
  }
  return GIT_PUSH.test(cmd) ? pushDecision(cmd, env, cwd) : { decision: "allow" };
}

/** The owner's off switch: while ~/.peep/push-guard.off exists, nothing is held. */
export function guardOff(home = process.env.USERPROFILE ?? process.env.HOME ?? "") {
  return existsSync(join(home, ".peep", "push-guard.off"));
}
