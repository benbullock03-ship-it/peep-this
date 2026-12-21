// Holds pushes to main, releases, merges and deploys for the owner (AV-167), run from pre-tool.mjs. Reads the whole command; never rewrites it.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { gatedAt, repoRoot, setupKey, treeHash } from "./stop-check.mjs";

const GIT_PUSH = /\bgit\b[^;&|\n]*\spush\b/;
const MESSAGE = /\s-m\s+(?:"[^"]*"|'[^']*')/g;
const GH_MERGE = /\bgh\s+pr\s+merge\b/;
const GH_API_MERGE = /\bgh\s+api\b[^;&|\n]*merge/;
const GH_RELEASE = /\bgh\s+release\s+(create|delete|edit|upload)\b/;
const GH_RELEASE_DELETE = /\bgh\s+release\s+delete\b/;
const DEPLOY = /\bwrangler\b[^|;&\n]*\b(deploy|publish)\b|\bfly(ctl)?\b[^|;&\n]*\bdeploy\b/;
const MCP_PUSH = /(^|_)(push|merge|deploy)/i;
const FORCE = /^(--force\S*|-f|--delete|-d|--mirror|--all|--prune|--tags)$/;
const RELEASE_REF = /^(release\S*|explained-release)$/;
const INTERPRETER = /(^|\/)(python[\d.]*|py|node|bash|sh|pwsh|powershell)(\.exe)?$/i;
const SCRIPT = /(^|[/.])(release|push_data)(\.\w+)?$/;

const norm = (s) => s.replace(/\\+/g, "/");
const tokens = (seg) => seg.replace(/[(){}]/g, " ").match(/"[^"]*"|'[^']*'|\S+/g)?.map((t) => t.replace(/^["']|["']$/g, "")) ?? [];

const RUNNER = /(^|\/)(bash|sh|zsh|pwsh|powershell|cmd|ssh|eval|wsl)(\.exe)?$/i;

/**
 * The command's segments, split on ; & | and newlines outside quotes, so `grep -E "a|release"` is one segment. A quoted
 * argument to a shell or ssh is a command too: its segments follow, marked nested, so `bash -c "x && ./release.sh"` is still seen.
 */
export function segments(cmd, nested = false) {
  const out = [];
  for (const text of cmd.match(/(?:"[^"]*"|'[^']*'|[^;&|\n"'])+/g) ?? []) {
    out.push({ text, nested });
    const words = text.replace(/"[^"]*"|'[^']*'|[(){}]/g, " ").split(/\s+/);
    if (words.some((w) => RUNNER.test(w))) for (const q of text.match(/"[^"]*"|'[^']*'/g) ?? []) out.push(...segments(q.slice(1, -1), true));
  }
  return out;
}

const CD = /^(cd|chdir|set-location|sl|push-location|pushd)$/i;
const POP = /^(popd|pop-location)$/i;

/** An absolute or `cur`-relative path for `arg`; "" when it cannot be known (a variable, `-`, or relative to an unknown dir). */
const pathOf = (arg, cur) => {
  if (!arg || arg === "-" || /[$%`]/.test(arg)) return "";
  if (arg.startsWith("~")) return resolve(homedir(), `.${arg.slice(1)}`);
  const p = norm(arg).replace(/^\/([a-zA-Z])\//, "$1:/");
  return cur || isAbsolute(p) ? resolve(cur || "/", p) : "";
};

/**
 * The directory a cd, Set-Location, sl, Push-Location or pushd segment moves to (with -Path, -LiteralPath or positional),
 * "" when it moves somewhere unknown (popd, a variable), or null when the segment does not change directory (AV-204, AV-209).
 */
export const cdTarget = (seg, cur) => {
  const t = tokens(seg);
  if (POP.test(t[0] ?? "")) return "";
  if (!CD.test(t[0] ?? "")) return null;
  const args = t.slice(1);
  const named = args.findIndex((x) => /^-(path|literalpath|lp)$/i.test(x));
  return pathOf(named >= 0 ? args[named + 1] : args.find((x) => x === "-" || !/^\/[dD]$|^-/.test(x)), cur);
};

/** A local clone named after the remote URL or path (`.../pollmapuk.git`), beside the session's repo; "" when there is none. */
export function remoteRepo(remote, cwd) {
  const name = /[/:]/.test(remote ?? "") ? remote.match(/([^/:]+?)(?:\.git)?\/?$/)?.[1] : "";
  if (!name) return "";
  const cand = resolve(repoRoot(cwd) ?? cwd, "..", name);
  return existsSync(join(cand, ".git")) ? cand : "";
}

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
const CHECK_GATE = "run `node <peep plugin>/bin/check-gate.mjs` (or `-- <the repo's fast check>`) on this HEAD with a clean tracked tree, then push";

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

/** Collects one call's findings: any deny wins over an ask, and the first reason of each kind is kept. */
const verdict = () => {
  const v = { deny: null, ask: null };
  return {
    deny: (r) => { v.deny ??= r; },
    ask: (r) => { v.ask ??= r; },
    result: () => (v.deny ? { decision: "deny", reason: v.deny } : v.ask ? { decision: "ask", reason: v.ask } : { decision: "allow" }),
  };
};

// Asks are kept only for what an agent cannot put right and that is hard to undo (AV-207); a missing stamp is a deny naming the fix.
const OWNER_PUSH = "forced, deleting and bulk pushes are the owner's call";

/**
 * Per `git push` segment: forced, deleting and bulk pushes ask; a release push needs a release-gate stamp for HEAD;
 * a push of HEAD to main passes on a green check-gate or stop-check stamp for HEAD with a clean tree, and is denied with the fix otherwise.
 */
export function pushDecision(cmd, env = {}, cwd = process.cwd(), v = verdict()) {
  const branchOf = env.branchOf ?? currentBranch;
  const green = env.green ?? ((d) => gatedAt(d) || greenAt(d));
  const released = env.released ?? releasedAt;
  let cur = cwd;
  for (const { text: seg, nested } of segments(cmd)) {
    if (!nested) cur = cdTarget(seg, cur) ?? cur;
    const toks = tokens(seg);
    const at = toks.findIndex((t, i) => t === "push" && toks.slice(0, i).includes("git"));
    if (at < 0) continue;
    const c = toks.indexOf("-C");
    const rest = toks.slice(at + 1);
    const args = rest.filter((t) => !t.startsWith("-"));
    // An unknown directory is never read as the session's cwd: the push's own -C, then a clone named by the remote, else no stamp.
    const dir = (c >= 0 && c < at ? pathOf(toks[c + 1], cur) : cur) || (env.remoteRepo ?? remoteRepo)(args[0], cwd);
    const known = (f, d) => (d ? f(d) : false);
    if (rest.some((t) => FORCE.test(t))) { v.ask(OWNER_PUSH); continue; }
    const refs = args.slice(1);
    for (const ref of refs.length ? refs : ["HEAD"]) {
      if (ref.startsWith("+")) { v.ask(OWNER_PUSH); continue; }
      const src = ref.split(":")[0];
      let dst = ref.split(":").pop().replace(/^refs\/heads\//, "");
      if (dst === "HEAD") dst = dir ? branchOf(dir) : "";
      if (RELEASE_REF.test(dst)) {
        releaseGate(`a push to ${dst}`, dir, { ...env, released }, v);
        continue;
      }
      const isHead = src === "HEAD" || (Boolean(dir) && src === branchOf(dir));
      if ((!dst || /^(main|master)$/.test(dst)) && !(isHead && known(green, dir))) {
        v.deny(`a push to main needs a green fast check stamped for this HEAD: ${CHECK_GATE}`);
      }
    }
  }
  return v.result();
}

/** `{ decision: "allow" | "ask" | "deny", reason }` for one tool call, as in the hook payload. */
export function decide({ tool_name: name = "", tool_input: input = {}, cwd = process.cwd() }, env = {}) {
  if (name.startsWith("mcp__")) {
    return MCP_PUSH.test(name.split("__").pop()) ? { decision: "deny", reason: `${name} pushes, merges or deploys around the checks; use git or gh in the shell` } : { decision: "allow" };
  }
  if (name !== "Bash" && name !== "PowerShell") return { decision: "allow" };
  const cmd = norm(String(input.command ?? "")).replace(MESSAGE, " ");
  const v = verdict();
  if (GH_MERGE.test(cmd) && !/--auto\b/.test(cmd)) v.ask("gh pr merge without --auto is the owner's call (--auto is allowed)");
  if (GH_API_MERGE.test(cmd)) v.ask("a merge through gh api is the owner's call");
  let cur = cwd;
  for (const { text: seg, nested } of segments(cmd)) {
    if (!nested) cur = cdTarget(seg, cur) ?? cur;
    const what = GH_RELEASE_DELETE.test(seg) ? "delete" : DEPLOY.test(seg) ? "a deploy" : GH_RELEASE.test(seg) ? "a GitHub release" : releaseScript(seg);
    if (what === "delete") v.ask("deleting a GitHub release is the owner's call");
    else if (what) releaseGate(what, cur, env, v);
  }
  return GIT_PUSH.test(cmd) ? pushDecision(cmd, env, cwd, v) : v.result();
}

/** A deploy, GitHub release or release script passes on a green release-gate stamp for HEAD (owner's 20 Dec rule, AV-208), unless the repo's setup keeps releases for the owner. */
function releaseGate(what, dir, env, v) {
  if (!dir) return v.deny(`${what} runs in a folder the guard cannot work out; cd to the repo by its full path, then ${GATE}`);
  if ((env.ownerRelease ?? ownerRelease)(dir)) return v.ask(`${what} from this repo is the owner's call (setup release: owner)`);
  if (!(env.released ?? releasedAt)(dir)) v.deny(`${what} needs a green release dry run: ${GATE}`);
}

/** Setup key `release: owner` keeps a repo's releases and deploys for the owner, whatever the gate says. */
export const ownerRelease = (dir) => {
  const root = repoRoot(dir);
  return Boolean(root) && setupKey(root, "release") === "owner";
};

/** The owner's off switch: while ~/.peep/push-guard.off exists, nothing is held. */
export function guardOff(home = process.env.USERPROFILE ?? process.env.HOME ?? "") {
  return existsSync(join(home, ".peep", "push-guard.off"));
}
