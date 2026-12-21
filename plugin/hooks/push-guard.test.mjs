import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { decide, greenAt, guardOff, releasedAt } from "./push-guard.mjs";
import { treeHash } from "./stop-check.mjs";

test("the owner's off switch is the file ~/.peep/push-guard.off", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pg-"));
  expect(guardOff(home)).toBe(false);
  fs.mkdirSync(path.join(home, ".peep"));
  fs.writeFileSync(path.join(home, ".peep", "push-guard.off"), "");
  expect(guardOff(home)).toBe(true);
});

const on = (branch, stamps = {}) => (command, tool = "Bash") =>
  decide({ tool_name: tool, tool_input: { command }, cwd: "C:/x" }, { branchOf: () => branch, green: () => false, released: () => false, ...stamps }).decision;

test("asks before a push to main, in any form, from Bash or PowerShell", () => {
  const sh = on("feat/x");
  expect(sh("git push origin main")).toBe("ask");
  expect(sh('git -C "C:\\Projects\\agentview widget" push origin feat/x:main')).toBe("ask");
  expect(sh("git push origin main", "PowerShell")).toBe("ask");
  expect(sh("git push origin feat/x && git push origin master")).toBe("ask");
  expect(on("main")("git push")).toBe("ask");
  expect(on("main")("(cd x; git -c a=b push)")).toBe("ask");
  expect(on("")("git push")).toBe("ask");
});

test("allows other branches, including Welsh Labour Strategy (D-195)", () => {
  const sh = on("feat/x");
  expect(sh("git push -u origin feat/x")).toBe("allow");
  expect(sh("git push origin HEAD")).toBe("allow");
  expect(sh("git -C 'C:/Projects/Welsh Labour Strategy' push origin feat/x")).toBe("allow");
  expect(sh("git status && git log")).toBe("allow");
  expect(sh("git commit -m 'push the button'")).toBe("allow");
});

test("denies forced, bulk and release pushes", () => {
  const sh = on("main");
  expect(sh("git add . && git commit -m x && git push --force")).toBe("deny");
  expect(sh("git push origin +feat/x")).toBe("deny");
  expect(sh("git push --tags")).toBe("deny");
  expect(sh("git push origin main:release")).toBe("deny");
  expect(sh("git push origin main:release-2026-12")).toBe("deny");
  expect(sh("git push origin HEAD:explained-release")).toBe("deny");
  expect(on("explained-release")("git push")).toBe("deny");
});

test("denies merges, deploys and release scripts, not reading them", () => {
  const sh = on("feat/x");
  expect(sh("gh pr merge 12")).toBe("deny");
  expect(sh("gh pr merge 12 --auto --squash")).toBe("allow");
  expect(sh("gh pr create --fill")).toBe("allow");
  expect(sh("gh api repos/o/r/pulls/3/merge -X PUT")).toBe("deny");
  expect(sh("gh release create v1")).toBe("deny");
  expect(sh("npx wrangler pages deploy dist")).toBe("deny");
  expect(sh("wrangler pages publish dist")).toBe("deny");
  expect(sh("wrangler dev")).toBe("allow");
  expect(sh("fly deploy -a datamap-cymru")).toBe("deny");
  expect(sh("python scripts/release.py")).toBe("deny");
  expect(sh("venv/Scripts/python.exe -m scripts.release --edition 2026")).toBe("deny");
  expect(sh("python -m scripts.push_data")).toBe("deny");
  expect(sh("bash scripts/release.sh")).toBe("deny");
  expect(sh("& .\\scripts\\release.ps1", "PowerShell")).toBe("deny");
  expect(sh("npm run release")).toBe("deny");
  expect(sh("python -m scripts.release --dry-run")).toBe("allow");
  expect(sh("cat scripts/release.py && grep push_data scripts/*.py")).toBe("allow");
  expect(sh("python scripts/smoke_release.py")).toBe("allow");
});

test("MCP: denies tools that push, merge or deploy; publishing artifacts, Shopify and TickTick pass", () => {
  const mcp = (tool_name) => decide({ tool_name, tool_input: { path: "C:/Projects/Welsh Labour Strategy" } }).decision;
  expect(mcp("mcp__github__push_files")).toBe("deny");
  expect(mcp("mcp__github__merge_pull_request")).toBe("deny");
  expect(mcp("mcp__cloudflare__create_deployment")).toBe("deny");
  expect(mcp("mcp__cloudflare__deploy_worker")).toBe("deny");
  expect(mcp("mcp__github__create_pull_request")).toBe("allow");
  expect(mcp("mcp__claude-artifacts__publish_version")).toBe("allow");
  expect(mcp("mcp__claude-artifacts__publish_files")).toBe("allow");
  expect(mcp("mcp__plugin_small-business_shopify__theme_publish")).toBe("allow");
  expect(mcp("mcp__claude_ai_TickTick__update_task")).toBe("allow");
  expect(decide({ tool_name: "Read", tool_input: {} }).decision).toBe("allow");
});

test("a green stop-check run for HEAD lets a push of HEAD to main through silently (AV-197)", () => {
  const sh = on("main", { green: () => true });
  expect(sh("git push origin main")).toBe("allow");
  expect(sh("git push")).toBe("allow");
  expect(sh("git push origin HEAD:main")).toBe("allow");
  expect(on("feat/x", { green: () => true })("git push origin other:main")).toBe("ask");
  expect(sh("git push --force origin main")).toBe("deny");
  expect(sh("gh pr merge 12")).toBe("deny");
  expect(sh("git push origin main:release")).toBe("deny");
});

test("a release-gate stamp for HEAD lets release pushes and release scripts through; force, merges and deploys stay blocked", () => {
  const sh = on("main", { released: () => true });
  expect(sh("git push origin main:release")).toBe("allow");
  expect(sh("git push origin HEAD:explained-release")).toBe("allow");
  expect(sh("python -m scripts.release --edition 2026")).toBe("allow");
  expect(sh("npm run release")).toBe("allow");
  expect(sh("git push origin +main:release")).toBe("deny");
  expect(sh("git push --force origin main:release")).toBe("deny");
  expect(sh("gh pr merge 12")).toBe("deny");
  expect(sh("npx wrangler deploy")).toBe("deny");
  expect(sh("git push origin main")).toBe("ask");
});

test("a leading cd <dir> picks the repo whose stamps are read, for release scripts and pushes (AV-204)", () => {
  const seen = [];
  const env = { branchOf: () => "main", green: (d) => (seen.push(d), true), released: (d) => (seen.push(d), true) };
  const run = (command) => (seen.length = 0, decide({ tool_name: "Bash", tool_input: { command }, cwd: "C:/other" }, env));
  const norm = (d) => d.replace(/\\/g, "/");
  run("cd C:/Projects/pollmapuk && sh scripts/release.sh");
  expect(seen.map(norm)).toEqual(["C:/Projects/pollmapuk"]);
  run('cd "C:\\Projects\\poll map"; git push origin main');
  expect(seen.map(norm)).toEqual(["C:/Projects/poll map"]);
  run("cd C:\\Projects\\pollmapuk && git push origin main");
  expect(seen.map(norm)).toEqual(["C:/Projects/pollmapuk"]);
  run("cd C:/a && cd sub && git push origin main");
  expect(seen.map(norm)).toEqual(["C:/a/sub"]);
  run("git push origin main");
  expect(seen.map(norm)).toEqual(["C:/other"]);
  expect(run("cd C:/Projects/pollmapuk && git push origin main").decision).toBe("allow");
  expect(decide({ tool_name: "Bash", tool_input: { command: "cd C:/p && sh scripts/release.sh" }, cwd: "C:/other" }, { released: (d) => /\/p$/.test(norm(d)) }).decision).toBe("allow");
  expect(decide({ tool_name: "Bash", tool_input: { command: "cd C:/p && sh scripts/release.sh" }, cwd: "C:/other" }, { released: (d) => /other$/.test(norm(d)) }).decision).toBe("deny");
});

test("greenAt and releasedAt read the stamps against a real repo's HEAD and tree", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "pg-repo-"));
  const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
  git("init", "-q");
  fs.writeFileSync(path.join(repo, "a.txt"), "a");
  git("add", ".");
  git("commit", "-qm", "a");
  fs.mkdirSync(path.join(repo, ".peep"));
  expect(greenAt(repo)).toBe(false);
  fs.writeFileSync(path.join(repo, ".peep", "stop-check.json"), JSON.stringify({ green: treeHash(repo) }));
  expect(greenAt(repo)).toBe(true);
  fs.writeFileSync(path.join(repo, "b.txt"), "untracked");
  expect(greenAt(repo)).toBe(true);
  expect(treeHash(repo)).toBe(JSON.parse(fs.readFileSync(path.join(repo, ".peep", "stop-check.json"), "utf8")).green);
  fs.rmSync(path.join(repo, "b.txt"));
  fs.writeFileSync(path.join(repo, "a.txt"), "changed");
  expect(greenAt(repo)).toBe(false);
  fs.writeFileSync(path.join(repo, "a.txt"), "a");
  expect(greenAt(repo)).toBe(true);

  const stamp = (s) => fs.writeFileSync(path.join(repo, ".peep", "release-gate.json"), JSON.stringify(s));
  expect(releasedAt(repo)).toBe(false);
  stamp({ head: git("rev-parse", "HEAD"), ok: true, at: "x" });
  expect(releasedAt(repo)).toBe(true);
  stamp({ head: git("rev-parse", "HEAD"), ok: false, at: "x" });
  expect(releasedAt(repo)).toBe(false);
  stamp({ head: git("rev-parse", "HEAD"), ok: true, at: "x" });
  git("commit", "-qm", "b", "--allow-empty");
  expect(releasedAt(repo)).toBe(false);
  expect(greenAt(repo)).toBe(false);
  fs.rmSync(repo, { recursive: true, force: true });
}, 30000);
