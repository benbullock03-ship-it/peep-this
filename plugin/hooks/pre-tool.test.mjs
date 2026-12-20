import { spawnSync } from "node:child_process";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { handle } from "./pre-tool.mjs";

const run = (tool_name, tool_input) =>
  spawnSync("node", [fileURLToPath(new URL("./pre-tool.mjs", import.meta.url))], {
    input: JSON.stringify({ tool_name, tool_input, cwd: os.tmpdir(), session_id: "t" }),
    encoding: "utf8",
    env: { ...process.env, USERPROFILE: os.tmpdir(), HOME: os.tmpdir() },
  });

test("exits 2 for a push-guard denial, prints an ask decision, 0 otherwise", () => {
  const denied = run("Bash", { command: "npx wrangler deploy" });
  expect([denied.status, denied.stdout]).toEqual([2, ""]);
  expect(denied.stderr).toContain("peep push guard");
  const asked = run("PowerShell", { command: "git -C C:\\a\\b push origin main" });
  expect(asked.status).toBe(0);
  expect(JSON.parse(asked.stdout).hookSpecificOutput).toMatchObject({ hookEventName: "PreToolUse", permissionDecision: "ask" });
  expect(run("Bash", { command: "git status" })).toMatchObject({ status: 0, stdout: "" });
});

test("exits 2 with the allowed route for a guard-shell block, on Bash and PowerShell", () => {
  const r = run("Bash", { command: "sed -i s/a/b/ a.md" });
  expect(r.status).toBe(2);
  expect(r.stderr).toMatch(/^guard_shell: sed -i edits a file in place; use the Edit tool/);
  expect(run("PowerShell", { command: "Set-Content a.md 'x'" }).status).toBe(2);
  expect(run("Bash", { command: "npm test > /tmp/out.txt 2>&1" }).status).toBe(0);
});

test("dispatches by tool: edits go to tweet-nudge only, MCP to push-guard only, others pass", async () => {
  const home = os.tmpdir();
  expect(await handle({ tool_name: "Edit", tool_input: { file_path: "a.md" }, cwd: home, session_id: "t" }, { home })).toEqual({ code: 0 });
  expect((await handle({ tool_name: "mcp__github__push_files", tool_input: {} }, { home })).code).toBe(2);
  expect(await handle({ tool_name: "mcp__claude_ai_TickTick__update_task", tool_input: {} }, { home })).toEqual({ code: 0 });
  expect(await handle({ tool_name: "Read", tool_input: { file_path: "a" } }, { home })).toEqual({ code: 0 });
  expect(await handle({ tool_name: "Write", tool_input: { file_path: "a.md", content: "echo x > b.md" }, cwd: home }, { home })).toEqual({ code: 0 });
});

test("a bad payload passes", () => {
  const r = spawnSync("node", [fileURLToPath(new URL("./pre-tool.mjs", import.meta.url))], { input: "not json", encoding: "utf8" });
  expect(r.status).toBe(0);
});
