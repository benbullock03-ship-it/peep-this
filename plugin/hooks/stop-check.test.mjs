import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { check, MAX_BLOCKS } from "./stop-check.mjs";

let tmp, repo;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stop-"));
  repo = path.join(tmp, "repo");
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const withScript = () => {
  fs.mkdirSync(path.join(repo, "scripts"));
  fs.writeFileSync(path.join(repo, "scripts", "check-fast.mjs"), "process.exit(0)");
};
const fail = () => ({ ok: false, output: "1 failing" });
const pass = () => ({ ok: true, output: "" });
const ev = (extra = {}) => ({ cwd: repo, session_id: "s1", ...extra });

test("does nothing without scripts/check-fast", () => {
  expect(check(ev(), { run: fail, dir: tmp })).toEqual({ code: 0 });
});

test("passes, and exits 2 with the output on failure", () => {
  withScript();
  expect(check(ev(), { run: pass, dir: tmp }).code).toBe(0);
  const r = check(ev(), { run: fail, dir: tmp });
  expect(r.code).toBe(2);
  expect(r.message).toContain("1 failing");
});

test("stops blocking after the cap of 8", () => {
  withScript();
  const codes = Array.from({ length: MAX_BLOCKS + 2 }, (_, i) => check(ev({ stop_hook_active: i > 0 }), { run: fail, dir: tmp }).code);
  expect(codes).toEqual([2, 2, 2, 2, 2, 2, 2, 2, 0, 0]);
  expect(check(ev(), { run: pass, dir: tmp }).code).toBe(0);
  expect(check(ev({ stop_hook_active: true }), { run: fail, dir: tmp }).code).toBe(2);
});

test("fails open when the check outlasts the hook's time limit", () => {
  withScript();
  fs.writeFileSync(path.join(repo, "scripts", "check-fast.mjs"), "setTimeout(() => process.exit(1), 5000)");
  expect(check(ev(), { dir: tmp, timeout: 300 }).code).toBe(0);
});

test("fails open when the runner cannot start", () => {
  withScript();
  fs.renameSync(path.join(repo, "scripts", "check-fast.mjs"), path.join(repo, "scripts", "check-fast"));
  const old = process.env.CLAUDE_CODE_GIT_BASH_PATH;
  process.env.CLAUDE_CODE_GIT_BASH_PATH = path.join(tmp, "no-such-bash.exe");
  try { expect(check(ev(), { dir: tmp }).code).toBe(0); } finally {
    if (old === undefined) delete process.env.CLAUDE_CODE_GIT_BASH_PATH; else process.env.CLAUDE_CODE_GIT_BASH_PATH = old;
  }
});

test("really runs a node check script", () => {
  withScript();
  expect(check(ev(), { dir: tmp }).code).toBe(0);
  fs.writeFileSync(path.join(repo, "scripts", "check-fast.mjs"), "console.log('boom'); process.exit(1)");
  const r = check(ev(), { dir: tmp });
  expect([r.code, r.message.includes("boom")]).toEqual([2, true]);
});
