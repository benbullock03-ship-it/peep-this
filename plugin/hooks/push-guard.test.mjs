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

const on = (branch) => (command, tool = "Bash") => decide({ tool_name: tool, tool_input: { command }, cwd: "C:/x" }, { branchOf: () => branch }).decision;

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

const run = (tool_name, command) =>
  spawnSync("node", [fileURLToPath(new URL("./push-guard.mjs", import.meta.url))], {
    input: JSON.stringify({ tool_name, tool_input: { command }, cwd: os.tmpdir() }),
    encoding: "utf8",
    env: { ...process.env, USERPROFILE: os.tmpdir(), HOME: os.tmpdir() },
  });

test("exits 2 for a denied call, prints an ask decision, 0 otherwise", () => {
  const denied = run("Bash", "npx wrangler deploy");
  expect([denied.status, denied.stdout]).toEqual([2, ""]);
  expect(denied.stderr).toContain("push guard");
  const asked = run("PowerShell", "git -C C:\\a\\b push origin main");
  expect(asked.status).toBe(0);
  expect(JSON.parse(asked.stdout).hookSpecificOutput).toMatchObject({ hookEventName: "PreToolUse", permissionDecision: "ask" });
  expect(run("Bash", "git status")).toMatchObject({ status: 0, stdout: "" });
});
