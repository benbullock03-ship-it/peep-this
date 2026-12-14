import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { decide, guardOff } from "./push-guard.mjs";

test("the owner's off switch is the file ~/.peep/push-guard.off", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pg-"));
  expect(guardOff(home)).toBe(false);
  fs.mkdirSync(path.join(home, ".peep"));
  fs.writeFileSync(path.join(home, ".peep", "push-guard.off"), "");
  expect(guardOff(home)).toBe(true);
});

const bash = (command) => decide({ tool_name: "Bash", tool_input: { command } }).block;

test("blocks pushes in any form, including chains and -C", () => {
  expect(bash("git push")).toBe(true);
  expect(bash('git -C "C:\\Projects\\agentview widget" push origin main')).toBe(true);
  expect(bash("git add . && git commit -m x && git push --force")).toBe(true);
  expect(bash("(cd x; git -c a=b push)")).toBe(true);
  expect(bash("git status && git log")).toBe(false);
  expect(bash("git commit -m 'push the button'")).toBe(false);
});

test("blocks merges and deploys but allows pr create and merge --auto", () => {
  expect(bash("gh pr merge 12")).toBe(true);
  expect(bash("gh pr merge 12 --auto --squash")).toBe(false);
  expect(bash("gh pr create --fill")).toBe(false);
  expect(bash("npx wrangler deploy")).toBe(true);
  expect(bash("wrangler pages publish dist")).toBe(true);
  expect(bash("wrangler dev")).toBe(false);
});

test("always blocks Welsh Labour Strategy, either slash style", () => {
  expect(bash("gh pr create --fill && cd 'C:\\Projects\\Welsh Labour Strategy'")).toBe(true);
  expect(bash("git -C C:/Projects/Welsh\\ Labour\\ Strategy push")).toBe(true);
  expect(bash("git -C 'C:/Projects/Welsh Labour Strategy' status")).toBe(false);
});

test("blocks MCP push tools, allows others", () => {
  expect(decide({ tool_name: "mcp__github__push_files", tool_input: {} }).block).toBe(true);
  expect(decide({ tool_name: "mcp__github__merge_pull_request", tool_input: {} }).block).toBe(true);
  expect(decide({ tool_name: "mcp__github__create_pull_request", tool_input: {} }).block).toBe(false);
  expect(decide({ tool_name: "Read", tool_input: {} }).block).toBe(false);
});

test("allows a non-main push only from a repo with branchProtection, never main, Hawk or Welsh Labour (AV-182)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "guard-"));
  const repo = (n) => path.join(dir, n).replace(/\\/g, "/");
  const hubJson = path.join(dir, "hub.json");
  fs.writeFileSync(hubJson, JSON.stringify({ projects: [
    { name: "Peep This", repo: repo("peep"), branchProtection: true },
    { name: "Hawk", repo: repo("hawk"), branchProtection: true },
    { name: "Welsh Labour Strategy", repo: repo("wls"), branchProtection: true },
    { name: "Plain", repo: repo("plain") },
  ] }));
  const env = { hubJson, branchOf: () => "feat/x" };
  const at = (cwd, command) => decide({ tool_name: "Bash", tool_input: { command }, cwd }, env).block;
  expect(at(repo("peep"), "git push -u origin feat/x")).toBe(false);
  expect(at(repo("peep"), "git push origin HEAD")).toBe(false);
  expect(at(repo("peep"), `git -C "${repo("peep")}" push origin feat/x`)).toBe(false);
  expect(at(repo("peep"), "git push origin main")).toBe(true);
  expect(at(repo("peep"), "git push origin feat/x:main")).toBe(true);
  expect(at(repo("peep"), "git push --force origin feat/x")).toBe(true);
  expect(at(repo("peep"), "git push origin feat/x && git push origin main")).toBe(true);
  expect(decide({ tool_name: "Bash", tool_input: { command: "git push origin HEAD" }, cwd: repo("peep") }, { hubJson, branchOf: () => "main" }).block).toBe(true);
  expect(at(repo("hawk"), "git push origin feat/x")).toBe(true);
  expect(at(repo("wls"), "git push origin feat/x")).toBe(true);
  expect(at(repo("plain"), "git push origin feat/x")).toBe(true);
  expect(at(repo("peep"), "git push origin feat/x && gh pr merge 3")).toBe(true);
  expect(decide({ tool_name: "Bash", tool_input: { command: "git push origin feat/x" }, cwd: repo("peep") }, { hubJson: path.join(dir, "none.json") }).block).toBe(true);
});

test("exits 2 for a blocked call, 0 otherwise, and a backslash command is only read", () => {
  const run = (command) =>
    spawnSync("node", [fileURLToPath(new URL("./push-guard.mjs", import.meta.url))], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command } }),
      encoding: "utf8",
      env: { ...process.env, USERPROFILE: os.tmpdir(), HOME: os.tmpdir() },
    });
  const blocked = run("git -C C:\\a\\b push");
  expect([blocked.status, blocked.stdout]).toEqual([2, ""]);
  expect(blocked.stderr).toContain("push guard");
  expect(run("git status").status).toBe(0);
});
