import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { decide } from "./push-guard.mjs";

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

test("exits 2 for a blocked call, 0 otherwise, and a backslash command is only read", () => {
  const run = (command) =>
    spawnSync("node", [fileURLToPath(new URL("./push-guard.mjs", import.meta.url))], {
      input: JSON.stringify({ tool_name: "Bash", tool_input: { command } }),
      encoding: "utf8",
    });
  const blocked = run("git -C C:\\a\\b push");
  expect([blocked.status, blocked.stdout]).toEqual([2, ""]);
  expect(blocked.stderr).toContain("push guard");
  expect(run("git status").status).toBe(0);
});
