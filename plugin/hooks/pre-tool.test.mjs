import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { handle, headless } from "./pre-tool.mjs";

const run = (tool_name, tool_input, entry = "cli") =>
  spawnSync("node", [fileURLToPath(new URL("./pre-tool.mjs", import.meta.url))], {
    input: JSON.stringify({ tool_name, tool_input, cwd: os.tmpdir(), session_id: "t" }),
    encoding: "utf8",
    env: { ...process.env, USERPROFILE: os.tmpdir(), HOME: os.tmpdir(), CLAUDE_CODE_ENTRYPOINT: entry },
  });

test("exits 2 for a push-guard denial, prints an ask decision, 0 otherwise", () => {
  const denied = run("Bash", { command: "npx wrangler deploy" });
  expect([denied.status, denied.stdout]).toEqual([2, ""]);
  expect(denied.stderr).toContain("peep push guard");
  const asked = run("PowerShell", { command: "git -C C:\\a\\b push --force origin feat/x" });
  expect(asked.status).toBe(0);
  expect(JSON.parse(asked.stdout).hookSpecificOutput).toMatchObject({ hookEventName: "PreToolUse", permissionDecision: "ask" });
  expect(run("Bash", { command: "git status" })).toMatchObject({ status: 0, stdout: "" });
  expect(run("Edit", { file_path: "a.md" })).toMatchObject({ status: 0, stderr: "" });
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

test("headless: an ask becomes a deny naming the exact command, filed in .peep/asks.jsonl for the hub (AV-207)", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pt-home-"));
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "pt-repo-"));
  fs.mkdirSync(path.join(repo, ".git"));
  fs.mkdirSync(path.join(repo, "sub"));
  const event = { tool_name: "Bash", tool_input: { command: "git push --force origin feat/x" }, cwd: path.join(repo, "sub"), session_id: "s9" };
  const r = await handle(event, { home, env: { CLAUDE_CODE_ENTRYPOINT: "sdk-cli" } });
  expect(r.code).toBe(2);
  expect(r.stderr).toContain("headless");
  expect(r.stderr).toMatch(/run: git push --force origin feat\/x$/);
  const filed = fs.readFileSync(path.join(repo, ".peep", "asks.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  expect(filed).toEqual([expect.objectContaining({ session: "s9", command: "git push --force origin feat/x", reason: expect.stringContaining("owner's call") })]);
  const asked = await handle(event, { home, env: { CLAUDE_CODE_ENTRYPOINT: "cli" } });
  expect(JSON.parse(asked.stdout).hookSpecificOutput.permissionDecision).toBe("ask");
  expect(headless({})).toBe(false);
});

test("a green-stamped push to main never asks, interactive or headless (AV-207)", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "pt-home-"));
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "pt-green-"));
  const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("commit", "-qm", "a", "--allow-empty");
  fs.mkdirSync(path.join(repo, ".peep"));
  fs.writeFileSync(path.join(repo, ".peep", "check-gate.json"), JSON.stringify({ head: git("rev-parse", "HEAD"), ok: true }));
  const event = { tool_name: "Bash", tool_input: { command: "git push origin main" }, cwd: repo };
  for (const entry of ["cli", "sdk-cli"]) expect(await handle(event, { home, env: { CLAUDE_CODE_ENTRYPOINT: entry } })).toEqual({ code: 0 });
}, 30000);

test("a bad payload passes", () => {
  const r = spawnSync("node", [fileURLToPath(new URL("./pre-tool.mjs", import.meta.url))], { input: "not json", encoding: "utf8" });
  expect(r.status).toBe(0);
});
