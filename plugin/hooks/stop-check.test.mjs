import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { check, MAX_TRIES, treeHash } from "./stop-check.mjs";

let tmp, repo;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stop-"));
  repo = path.join(tmp, "repo");
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const withScript = (body = "exit 0") => {
  fs.mkdirSync(path.join(repo, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(repo, "scripts", "check.sh"), body + "\n");
};
const fail = () => ({ ok: false, output: "1 failing" });
const pass = () => ({ ok: true, output: "" });
let tree = "t1";
const hash = () => tree;
const ev = (extra = {}) => ({ cwd: repo, session_id: "s1", ...extra });

test("does nothing without scripts/check.sh, even when check-fast exists", () => {
  fs.mkdirSync(path.join(repo, "scripts"));
  fs.writeFileSync(path.join(repo, "scripts", "check-fast"), "exit 1");
  expect(check(ev(), { run: fail, hash })).toEqual({ code: 0 });
});

test("passes, and exits 2 with the output on failure", () => {
  withScript();
  tree = "a";
  expect(check(ev(), { run: fail, hash }).code).toBe(2);
  const r = check(ev(), { run: fail, hash });
  expect(r.message).toContain("1 failing");
  expect(r.message).toContain("try 2 of 3");
  expect(check(ev(), { run: pass, hash }).code).toBe(0);
});

test("gives up after 3 tries with a systemMessage, and a green run resets the count", () => {
  withScript();
  tree = "b";
  const rs = Array.from({ length: MAX_TRIES + 2 }, (_, i) => check(ev({ stop_hook_active: i > 0 }), { run: fail, hash }));
  expect(rs.map((r) => r.code)).toEqual([2, 2, 2, 0, 0]);
  expect(rs[3].systemMessage).toContain("3 tries");
  expect(check(ev({ session_id: "other" }), { run: fail, hash }).code).toBe(2);
  expect(check(ev(), { run: pass, hash }).code).toBe(0);
  tree = "c";
  expect(check(ev({ stop_hook_active: true }), { run: fail, hash }).code).toBe(2);
});

test("skips the run when the tree matches the last green run", () => {
  withScript();
  tree = "d";
  let runs = 0;
  const counted = (r) => () => { runs++; return r(); };
  expect(check(ev(), { run: counted(pass), hash }).code).toBe(0);
  expect(check(ev(), { run: counted(fail), hash }).code).toBe(0);
  expect(runs).toBe(1);
  tree = "e";
  expect(check(ev(), { run: counted(fail), hash }).code).toBe(2);
  expect(runs).toBe(2);
  expect(JSON.parse(fs.readFileSync(path.join(repo, ".peep", "stop-check.json"), "utf8")).green).toBe("d");
});

test("the tree hash follows HEAD and edits but not .peep/", () => {
  const g = path.join(tmp, "g");
  fs.mkdirSync(g);
  const git = (...a) => execFileSync("git", ["-C", g, "-c", "user.name=t", "-c", "user.email=t@t", ...a]);
  git("init", "-q");
  fs.writeFileSync(path.join(g, "a.txt"), "1");
  git("add", ".");
  git("commit", "-qm", "x");
  const h0 = treeHash(g);
  fs.mkdirSync(path.join(g, ".peep"));
  fs.writeFileSync(path.join(g, ".peep", "stop-check.json"), "{}");
  expect(treeHash(g)).toBe(h0);
  fs.writeFileSync(path.join(g, "a.txt"), "2");
  expect(treeHash(g)).not.toBe(h0);
});

test("fails open when the check outlasts the hook's time limit, and records no green", () => {
  withScript("sleep 5; exit 1");
  tree = "f";
  expect(check(ev(), { hash, timeout: 300 }).code).toBe(0);
  expect(JSON.parse(fs.readFileSync(path.join(repo, ".peep", "stop-check.json"), "utf8")).green).toBeUndefined();
});

test("fails open when bash cannot start", () => {
  withScript();
  const old = process.env.CLAUDE_CODE_GIT_BASH_PATH;
  process.env.CLAUDE_CODE_GIT_BASH_PATH = path.join(tmp, "no-such-bash.exe");
  try { expect(check(ev(), { hash }).code).toBe(0); } finally {
    if (old === undefined) delete process.env.CLAUDE_CODE_GIT_BASH_PATH; else process.env.CLAUDE_CODE_GIT_BASH_PATH = old;
  }
});

test("really runs scripts/check.sh", () => {
  withScript("echo boom; exit 1");
  tree = "g";
  const r = check(ev(), { hash });
  expect([r.code, r.message.includes("boom")]).toEqual([2, true]);
});
