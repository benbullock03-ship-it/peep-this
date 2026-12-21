// A git worktree per hub worker (AV-213): add under a per-run folder with the repo's untracked assets linked or copied,
// land the worker's branch through the orchestrator's one landing step, and remove it with no stray worktree left.
// CLI: node worktree.mjs add <repo> <runDir> <worker> [--link a,b] [--copy c] | land <repo> <dir> | remove <repo> <dir>
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, statSync, symlinkSync, unlinkSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
export const slugOf = (s) => String(s).toLowerCase().replace(/[^a-z0-9.-]+/g, "-").replace(/^-+|-+$/g, "");
const MANIFEST = ".peep-worktree.json";

/**
 * `git worktree add -b peep/<worker> <runDir>/<worker> HEAD`, then each `link` path is joined in (a junction on Windows,
 * a symlink elsewhere; a file is copied, since file links need admin on Windows) and each `copy` path copied.
 * Returns `{ dir, branch, linked, copied, missing }`.
 */
export function addWorktree(repo, runDir, worker, { link = [], copy = [] } = {}) {
  const dir = resolve(runDir, slugOf(worker));
  const branch = `peep/${slugOf(worker)}`;
  mkdirSync(runDir, { recursive: true });
  git(repo, "worktree", "add", "-b", branch, dir, "HEAD");
  const out = { dir, branch, linked: [], copied: [], missing: [] };
  for (const [rel, mode] of [...link.map((r) => [r, "link"]), ...copy.map((r) => [r, "copy"])]) {
    const src = join(repo, rel);
    const dst = join(dir, rel);
    if (!existsSync(src)) { out.missing.push(rel); continue; }
    if (existsSync(dst)) rmSync(dst, { recursive: true, force: true });
    mkdirSync(dirname(dst), { recursive: true });
    if (mode === "link" && statSync(src).isDirectory()) {
      symlinkSync(src, dst, "junction");
      out.linked.push(rel);
    } else {
      if (statSync(src).isDirectory()) cpSync(src, dst, { recursive: true });
      else copyFileSync(src, dst);
      out.copied.push(rel);
    }
  }
  writeFileSync(join(dir, MANIFEST), JSON.stringify({ branch, linked: out.linked }) + "\n");
  return out;
}

/** The orchestrator's one landing step: rebase the worker's branch on the repo's current branch, then fast-forward it. */
export function land(repo, dir) {
  const { branch } = JSON.parse(readFileSync(join(dir, MANIFEST), "utf8"));
  const target = git(repo, "rev-parse", "--abbrev-ref", "HEAD");
  git(dir, "rebase", target);
  git(repo, "merge", "--ff-only", branch);
  return git(repo, "rev-parse", "HEAD");
}

/** Unlinks the joined paths first (so their targets survive), then removes the worktree and its branch. */
export function removeWorktree(repo, dir, { keepBranch = false } = {}) {
  let manifest = { linked: [] };
  try { manifest = JSON.parse(readFileSync(join(dir, MANIFEST), "utf8")); } catch {}
  for (const rel of manifest.linked) {
    const p = join(dir, rel);
    try { if (lstatSync(p).isSymbolicLink()) unlinkSync(p); } catch {}
  }
  if (existsSync(dir)) git(repo, "worktree", "remove", "--force", dir);
  git(repo, "worktree", "prune");
  if (manifest.branch && !keepBranch) {
    try { git(repo, "branch", "-D", manifest.branch); } catch {}
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [cmd, repo, a, b] = process.argv.slice(2);
  const list = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1].split(",").filter(Boolean) : []; };
  if (cmd === "add" && repo && a && b) console.log(JSON.stringify(addWorktree(repo, a, b, { link: list("--link"), copy: list("--copy") })));
  else if (cmd === "land" && repo && a) console.log(land(repo, a));
  else if (cmd === "remove" && repo && a) removeWorktree(repo, a);
  else {
    console.error("usage: node worktree.mjs add <repo> <runDir> <worker> [--link a,b] [--copy c] | land <repo> <dir> | remove <repo> <dir>");
    process.exit(2);
  }
}
