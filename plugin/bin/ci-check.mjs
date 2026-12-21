#!/usr/bin/env node
// Usage: node ci-check.mjs <workflow> [--no-trigger] [--no-watch]   (run in the repo)
// The full check in CI mode (AV-210): a repo whose hub.json fullCheck is "ci:<workflow>" closes out on CI's verdict for
// HEAD, running nothing heavy locally. Prints one line; exit 0 green, 1 red, 3 pending (no run for HEAD yet), 2 unknown.
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const CODES = { green: 0, red: 1, unknown: 2, pending: 3 };

/** The workflow name when a fullCheck declares CI mode (`ci:<workflow>`), else null. */
export const ciWorkflow = (fullCheck) => (/^ci:\s*\S/.test(String(fullCheck ?? "")) ? String(fullCheck).replace(/^ci:\s*/, "").trim() : null);

const defaultGh = (args, cwd) => {
  const r = spawnSync("gh", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr || r.error?.message || "" };
};
const defaultGit = (args, cwd) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();

const RED = new Set(["failure", "cancelled", "timed_out", "startup_failure", "action_required"]);

/** `{ verdict, line }`: green, red, pending or unknown. A gh failure or an odd answer is "unknown", never green. */
export function ciVerdict(workflow, { cwd = process.cwd(), gh = defaultGh, git = defaultGit, trigger = true, watch = true } = {}) {
  let head, branch;
  try { head = git(["rev-parse", "HEAD"], cwd); branch = git(["rev-parse", "--abbrev-ref", "HEAD"], cwd); }
  catch { return { verdict: "unknown", line: "ci-check: unknown, not inside a git repo with a commit" }; }
  const short = head.slice(0, 7);
  const list = () => {
    const r = gh(["run", "list", "--workflow", workflow, "--commit", head, "--json", "databaseId,status,conclusion,url", "--limit", "1"], cwd);
    if (r.code !== 0) return { error: (r.stderr || r.stdout).trim().split("\n")[0] || `gh exit ${r.code}` };
    try { return { run: JSON.parse(r.stdout)[0] ?? null }; } catch { return { error: "gh gave no JSON" }; }
  };
  let got = list();
  if (got.error) return { verdict: "unknown", line: `ci-check: unknown for ${short} (${workflow}): ${got.error}` };
  if (!got.run) {
    if (!trigger) return { verdict: "pending", line: `ci-check: pending, no ${workflow} run for ${short}; push the green fast check and wait for CI` };
    const t = gh(["workflow", "run", workflow, "--ref", branch], cwd);
    return t.code === 0
      ? { verdict: "pending", line: `ci-check: pending, started ${workflow} on ${branch} for ${short}; run ci-check again for its verdict` }
      : { verdict: "pending", line: `ci-check: pending, no ${workflow} run for ${short} and none could start (${(t.stderr || "").trim().split("\n")[0]}); push the green fast check and wait for CI` };
  }
  if (got.run.status !== "completed" && watch) {
    gh(["run", "watch", String(got.run.databaseId), "--exit-status"], cwd);
    got = list();
    if (got.error || !got.run) return { verdict: "unknown", line: `ci-check: unknown for ${short} (${workflow}): ${got.error ?? "run vanished"}` };
  }
  const { status, conclusion, url = "" } = got.run;
  if (status !== "completed") return { verdict: "pending", line: `ci-check: pending, ${workflow} ${status} for ${short} ${url}`.trim() };
  if (conclusion === "success") return { verdict: "green", line: `ci-check: green, ${workflow} passed for ${short} ${url}`.trim() };
  if (RED.has(conclusion)) return { verdict: "red", line: `ci-check: red, ${workflow} ${conclusion} for ${short} ${url}`.trim() };
  return { verdict: "unknown", line: `ci-check: unknown, ${workflow} ended ${conclusion || "without a conclusion"} for ${short}` };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  const workflow = ciWorkflow(args[0]) ?? args[0];
  if (!workflow || workflow.startsWith("--")) {
    console.error("usage: node ci-check.mjs <workflow | ci:workflow> [--no-trigger] [--no-watch]");
    process.exit(64);
  }
  const { verdict, line } = ciVerdict(workflow, { trigger: !args.includes("--no-trigger"), watch: !args.includes("--no-watch") });
  console.log(line);
  process.exitCode = CODES[verdict];
}
