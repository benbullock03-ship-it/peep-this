import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { cdTarget, decide, greenAt, guardOff, ownerRelease, releasedAt, remoteRepo } from "./push-guard.mjs";
import { gatedAt, treeHash } from "./stop-check.mjs";

test("the owner's off switch is the file ~/.peep/push-guard.off", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pg-"));
  expect(guardOff(home)).toBe(false);
  fs.mkdirSync(path.join(home, ".peep"));
  fs.writeFileSync(path.join(home, ".peep", "push-guard.off"), "");
  expect(guardOff(home)).toBe(true);
});

const on = (branch, stamps = {}) => (command, tool = "Bash") =>
  decide({ tool_name: tool, tool_input: { command }, cwd: "C:/x" }, { branchOf: () => branch, green: () => false, released: () => false, ownerRelease: () => false, ...stamps }).decision;

test("denies an unstamped push to main, in any form, from Bash or PowerShell, naming the fix instead of asking (AV-207)", () => {
  const sh = on("feat/x");
  expect(sh("git push origin main")).toBe("deny");
  expect(sh('git -C "C:\\Projects\\agentview widget" push origin feat/x:main')).toBe("deny");
  expect(sh("git push origin main", "PowerShell")).toBe("deny");
  expect(sh("git push origin feat/x && git push origin master")).toBe("deny");
  expect(on("main")("git push")).toBe("deny");
  expect(on("main")("(cd x; git -c a=b push)")).toBe("deny");
  expect(on("")("git push")).toBe("deny");
});

test("the only asks left are forced, deleting and bulk pushes and merges by hand; a deny in the same call wins (AV-207)", () => {
  const sh = on("main", { green: () => true });
  expect(sh("git push --force")).toBe("ask");
  expect(sh("git push origin --delete old")).toBe("ask");
  expect(sh("git push --tags")).toBe("ask");
  expect(sh("git push origin +feat/x")).toBe("ask");
  expect(sh("gh pr merge 12")).toBe("ask");
  expect(sh("gh api repos/o/r/pulls/3/merge -X PUT")).toBe("ask");
  expect(sh("git push origin main")).toBe("allow");
  expect(on("main")("git push --force origin feat/x && git push origin main")).toBe("deny");
  expect(on("main")("gh pr merge 12 && git push origin main")).toBe("deny");
});

test("a push to main without a green stamp names check-gate as the fix (AV-205)", () => {
  const r = decide({ tool_name: "Bash", tool_input: { command: "git push origin main" }, cwd: "C:/x" }, { branchOf: () => "main", green: () => false });
  expect(r.reason).toContain("bin/check-gate.mjs");
});

test("gatedAt reads check-gate's stamp: green for HEAD and a clean tracked tree, not when red or stale (AV-205)", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "pg-gate-"));
  const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
  git("init", "-q");
  fs.writeFileSync(path.join(repo, "a.txt"), "a");
  git("add", ".");
  git("commit", "-qm", "a");
  fs.mkdirSync(path.join(repo, ".peep"));
  const stamp = (s) => fs.writeFileSync(path.join(repo, ".peep", "check-gate.json"), JSON.stringify(s));
  expect(gatedAt(repo)).toBe(false);
  stamp({ head: git("rev-parse", "HEAD"), ok: true });
  expect(gatedAt(repo)).toBe(true);
  stamp({ head: git("rev-parse", "HEAD"), ok: false });
  expect(gatedAt(repo)).toBe(false);
  stamp({ head: "0".repeat(40), ok: true });
  expect(gatedAt(repo)).toBe(false);
  expect(gatedAt(null)).toBe(false);
  fs.rmSync(repo, { recursive: true, force: true });
}, 30000);

test("allows other branches, including Welsh Labour Strategy (D-195)", () => {
  const sh = on("feat/x");
  expect(sh("git push -u origin feat/x")).toBe("allow");
  expect(sh("git push origin HEAD")).toBe("allow");
  expect(sh("git -C 'C:/Projects/Welsh Labour Strategy' push origin feat/x")).toBe("allow");
  expect(sh("git status && git log")).toBe("allow");
  expect(sh("git commit -m 'push the button'")).toBe("allow");
});

test("asks for forced and bulk pushes, denies ungated release pushes", () => {
  const sh = on("main");
  expect(sh("git add . && git commit -m x && git push --force")).toBe("ask");
  expect(sh("git push origin +feat/x")).toBe("ask");
  expect(sh("git push --tags")).toBe("ask");
  expect(sh("git push origin main:release")).toBe("deny");
  expect(sh("git push origin main:release-2026-12")).toBe("deny");
  expect(sh("git push origin HEAD:explained-release")).toBe("deny");
  expect(on("explained-release")("git push")).toBe("deny");
});

test("asks for merges by hand; denies ungated deploys and release scripts, not reading them", () => {
  const sh = on("feat/x");
  expect(sh("gh pr merge 12")).toBe("ask");
  expect(sh("gh pr merge 12 --auto --squash")).toBe("allow");
  expect(sh("gh pr create --fill")).toBe("allow");
  expect(sh("gh api repos/o/r/pulls/3/merge -X PUT")).toBe("ask");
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

test("a | inside quotes is not a separator, but a quoted command for a shell or ssh is still read (AV-223)", () => {
  const sh = on("feat/x");
  expect(sh('grep -E "bundle|deploy|release" scripts/*.sh')).toBe("allow");
  expect(sh("rg 'release|push_data' -n . | head")).toBe("allow");
  expect(sh('bash -c "cd x && ./release.sh"')).toBe("deny");
  expect(sh("pwsh -c 'cd C:/x; git push origin main'")).toBe("deny");
  expect(sh('ssh box "./release.sh | tee log"')).toBe("deny");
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
  expect(on("feat/x", { green: () => true })("git push origin other:main")).toBe("deny");
  expect(sh("git push --force origin main")).toBe("ask");
  expect(sh("gh pr merge 12")).toBe("ask");
  expect(sh("git push origin main:release")).toBe("deny");
});

test("a release-gate stamp for HEAD lets release pushes and release scripts through; force and merges still ask", () => {
  const sh = on("main", { released: () => true });
  expect(sh("git push origin main:release")).toBe("allow");
  expect(sh("git push origin HEAD:explained-release")).toBe("allow");
  expect(sh("python -m scripts.release --edition 2026")).toBe("allow");
  expect(sh("npm run release")).toBe("allow");
  expect(sh("git push origin +main:release")).toBe("ask");
  expect(sh("git push --force origin main:release")).toBe("ask");
  expect(sh("gh pr merge 12")).toBe("ask");
  expect(sh("npx wrangler deploy")).toBe("allow");
  expect(sh("git push origin main")).toBe("deny");
});

test("deploys and GitHub releases pass on a green release-gate stamp for HEAD and are denied with the fix otherwise (AV-208)", () => {
  const green = on("main", { released: () => true });
  for (const c of ["npx wrangler deploy", "wrangler pages publish dist", "fly deploy -a datamap-cymru", "gh release create v1 --notes x", "gh release upload v1 a.zip", "bash scripts/release.sh"]) expect(green(c)).toBe("allow");
  expect(green("gh release delete v1")).toBe("ask");
  const red = (command) => decide({ tool_name: "Bash", tool_input: { command }, cwd: "C:/x" }, { released: () => false, ownerRelease: () => false });
  for (const c of ["npx wrangler deploy", "fly deploy", "gh release create v1"]) {
    expect(red(c).decision).toBe("deny");
    expect(red(c).reason).toContain("bin/release-gate.mjs");
  }
  const seen = [];
  decide({ tool_name: "Bash", tool_input: { command: "cd C:/p && npx wrangler deploy" }, cwd: "C:/other" }, { released: (d) => (seen.push(d.replace(/\\/g, "/")), true), ownerRelease: () => false });
  expect(seen).toEqual(["C:/p"]);
});

test("setup release: owner keeps a repo's releases and deploys for the owner even when the gate is green (AV-208)", () => {
  const owner = on("main", { released: () => true, ownerRelease: () => true });
  expect(owner("npx wrangler deploy")).toBe("ask");
  expect(owner("python -m scripts.release")).toBe("ask");
  expect(owner("git push origin main:release")).toBe("ask");
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "pg-owner-"));
  fs.mkdirSync(path.join(repo, ".git"));
  expect(ownerRelease(repo)).toBe(false);
  fs.mkdirSync(path.join(repo, ".peep"));
  fs.writeFileSync(path.join(repo, ".peep", "setup.md"), "---\nrelease: owner\n---\n");
  expect(ownerRelease(repo)).toBe(true);
  fs.rmSync(repo, { recursive: true, force: true });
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

test("PowerShell Set-Location, sl, Push-Location and pushd pick the repo whose stamp is read (AV-209)", () => {
  const seen = [];
  const env = { branchOf: () => "main", green: (d) => (seen.push(d.replace(/\\/g, "/")), true), remoteRepo: () => "" };
  const dirOf = (command) => {
    seen.length = 0;
    const r = decide({ tool_name: "PowerShell", tool_input: { command }, cwd: "C:/session" }, env);
    return [r.decision, seen[0]];
  };
  expect(dirOf("Set-Location C:\\Projects\\pollmapuk; git push origin main")).toEqual(["allow", "C:/Projects/pollmapuk"]);
  expect(dirOf("Set-Location -Path 'C:\\Projects\\poll map'; git push origin main")).toEqual(["allow", "C:/Projects/poll map"]);
  expect(dirOf('Set-Location -LiteralPath "C:\\Projects\\a[1]"; git push origin main')).toEqual(["allow", "C:/Projects/a[1]"]);
  expect(dirOf("sl C:/Projects/hawk; git push origin main")).toEqual(["allow", "C:/Projects/hawk"]);
  expect(dirOf("Push-Location -Path C:/Projects/siambr; git push origin main; Pop-Location")).toEqual(["allow", "C:/Projects/siambr"]);
  expect(dirOf("pushd C:\\Projects\\datamapuk && git push origin main && popd")).toEqual(["allow", "C:/Projects/datamapuk"]);
  expect(dirOf("Set-Location C:/a; Set-Location sub; git push origin main")).toEqual(["allow", "C:/a/sub"]);
  expect(cdTarget("git status", "C:/a")).toBe(null);
  expect(cdTarget("popd", "C:/a")).toBe("");
  expect(cdTarget("Set-Location $repo", "C:/a")).toBe("");
});

test("an unresolvable target falls back to the push's own -C, then the repo the remote names, never the session's cwd (AV-209)", () => {
  const seen = [];
  const env = (found = "") => ({ branchOf: () => "main", green: (d) => (seen.push(d.replace(/\\/g, "/")), true), released: () => true, ownerRelease: () => false, remoteRepo: () => found });
  const run = (command, found) => (seen.length = 0, decide({ tool_name: "PowerShell", tool_input: { command }, cwd: "C:/session" }, env(found)).decision);
  expect(run("Set-Location $env:REPO; git push origin main")).toBe("deny");
  expect(seen).toEqual([]);
  expect(run("Set-Location $env:REPO; git -C C:/Projects/pollmapuk push origin main")).toBe("allow");
  expect(seen).toEqual(["C:/Projects/pollmapuk"]);
  expect(run("Set-Location $env:REPO; git push https://github.com/o/pollmapuk.git main", "C:/Projects/pollmapuk")).toBe("allow");
  expect(seen).toEqual(["C:/Projects/pollmapuk"]);
  expect(run("cd -; git push origin main")).toBe("deny");
  expect(run("Set-Location $env:REPO; npx wrangler deploy")).toBe("deny");
  expect(run("Set-Location $env:REPO; git push origin feat/x")).toBe("allow");

  const projects = fs.mkdtempSync(path.join(os.tmpdir(), "pg-remote-"));
  for (const r of ["session", "pollmapuk"]) fs.mkdirSync(path.join(projects, r, ".git"), { recursive: true });
  const session = path.join(projects, "session");
  expect(remoteRepo("git@github.com:o/pollmapuk.git", session)).toBe(path.join(projects, "pollmapuk"));
  expect(remoteRepo("https://github.com/o/pollmapuk", session)).toBe(path.join(projects, "pollmapuk"));
  expect(remoteRepo("https://github.com/o/missing.git", session)).toBe("");
  expect(remoteRepo("origin", session)).toBe("");
  fs.rmSync(projects, { recursive: true, force: true });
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
