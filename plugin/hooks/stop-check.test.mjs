import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { check, MAX_TRIES, treeHash } from "./stop-check.mjs";

let tmp, repo;
const oldLockHome = process.env.PEEP_LOCK_HOME;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stop-"));
  repo = path.join(tmp, "repo");
  fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
  process.env.PEEP_LOCK_HOME = tmp;
});
afterEach(() => {
  if (oldLockHome === undefined) delete process.env.PEEP_LOCK_HOME; else process.env.PEEP_LOCK_HOME = oldLockHome;
  fs.rmSync(tmp, { recursive: true, force: true });
});

const setup = (text) => {
  fs.mkdirSync(path.join(repo, ".peep"), { recursive: true });
  fs.writeFileSync(path.join(repo, ".peep", "setup.md"), `---\n${text}\n---\n`);
};
const withScript = (body = "exit 0") => {
  fs.mkdirSync(path.join(repo, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(repo, "scripts", "check.sh"), body + "\n");
  setup("lock.floor: 0");
};
const fail = () => ({ ok: false, output: "1 failing" });
const pass = () => ({ ok: true, output: "" });
let tree = "t1";
const hash = () => tree;
const ev = (extra = {}) => ({ cwd: repo, session_id: "s1", ...extra });

test("does nothing without scripts/check.sh, even when check-fast exists", async () => {
  fs.mkdirSync(path.join(repo, "scripts"));
  fs.writeFileSync(path.join(repo, "scripts", "check-fast"), "exit 1");
  expect(await check(ev(), { run: fail, hash })).toEqual({ code: 0 });
});

test("passes, and exits 2 with the output on failure", async () => {
  withScript();
  tree = "a";
  expect((await check(ev(), { run: fail, hash })).code).toBe(2);
  const r = await check(ev(), { run: fail, hash });
  expect(r.message).toContain("1 failing");
  expect(r.message).toContain("try 2 of 3");
  expect((await check(ev(), { run: pass, hash })).code).toBe(0);
});

test("gives up after 3 tries with a systemMessage, and a green run resets the count", async () => {
  withScript();
  tree = "b";
  const rs = [];
  for (let i = 0; i < MAX_TRIES + 2; i++) rs.push(await check(ev({ stop_hook_active: i > 0 }), { run: fail, hash }));
  expect(rs.map((r) => r.code)).toEqual([2, 2, 2, 0, 0]);
  expect(rs[3].systemMessage).toContain("3 tries");
  expect((await check(ev({ session_id: "other" }), { run: fail, hash })).code).toBe(2);
  expect((await check(ev(), { run: pass, hash })).code).toBe(0);
  tree = "c";
  expect((await check(ev({ stop_hook_active: true }), { run: fail, hash })).code).toBe(2);
});

test("skips the run when the tree matches the last green run", async () => {
  withScript();
  tree = "d";
  let runs = 0;
  const counted = (r) => () => { runs++; return r(); };
  expect((await check(ev(), { run: counted(pass), hash })).code).toBe(0);
  expect((await check(ev(), { run: counted(fail), hash })).code).toBe(0);
  expect(runs).toBe(1);
  tree = "e";
  expect((await check(ev(), { run: counted(fail), hash })).code).toBe(2);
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

test("fails open when the check outlasts the hook's time limit, records no green and frees the lock", async () => {
  withScript("sleep 5; exit 1");
  tree = "f";
  expect((await check(ev(), { hash, timeout: 300 })).code).toBe(0);
  expect(JSON.parse(fs.readFileSync(path.join(repo, ".peep", "stop-check.json"), "utf8")).green).toBeUndefined();
  expect(fs.existsSync(path.join(tmp, ".peep", "checks.lock"))).toBe(false);
});

test("on its timeout the whole check tree is killed, not just bash", async () => {
  const marker = path.join(tmp, "late.txt").replace(/\\/g, "/");
  withScript(`(sleep 3; echo late > "${marker}") &\nwait`);
  tree = "k";
  await check(ev(), { hash, timeout: 1000 });
  await new Promise((r) => setTimeout(r, 4000));
  expect(fs.existsSync(marker)).toBe(false);
}, 15000);

test("fails open when bash cannot start", async () => {
  withScript();
  const old = process.env.CLAUDE_CODE_GIT_BASH_PATH;
  process.env.CLAUDE_CODE_GIT_BASH_PATH = path.join(tmp, "no-such-bash.exe");
  try { expect((await check(ev(), { hash })).code).toBe(0); } finally {
    if (old === undefined) delete process.env.CLAUDE_CODE_GIT_BASH_PATH; else process.env.CLAUDE_CODE_GIT_BASH_PATH = old;
  }
});

test("really runs scripts/check.sh under the lock in the lock home, and lets it go after", async () => {
  withScript("echo boom; exit 1");
  tree = "g";
  const r = await check(ev(), { hash });
  expect([r.code, r.message.includes("boom")]).toEqual([2, true]);
  expect(fs.existsSync(path.join(tmp, ".peep", "checks.lock"))).toBe(false);
});

test("a busy machine lock defers at once: no wait, no green stamp, no block (AV-206)", async () => {
  withScript("echo ran > ran.txt; exit 0");
  tree = "j";
  fs.mkdirSync(path.join(tmp, ".peep"), { recursive: true });
  fs.writeFileSync(path.join(tmp, ".peep", "checks.lock"), JSON.stringify({ owner: "other/check", pid: process.pid, since: Date.now() }));
  const t0 = Date.now();
  const r = await check(ev(), { hash });
  expect([r.code, Date.now() - t0 < 3000, fs.existsSync(path.join(repo, "ran.txt"))]).toEqual([0, true, false]);
  expect(r.systemMessage).toMatch(/deferred[\s\S]*check-gate/);
  expect(JSON.parse(fs.readFileSync(path.join(repo, ".peep", "stop-check.json"), "utf8")).green).toBeUndefined();
});

test("setup stopCheck: off skips the check, a number sets the wait, and a green check-gate stamp is enough (AV-206)", async () => {
  withScript();
  tree = "h";
  let seen = null;
  const spy = (file, root, t) => ((seen = t), fail());
  setup("stopCheck: off");
  expect(await check(ev(), { run: spy, hash })).toEqual({ code: 0 });
  expect(seen).toBe(null);
  setup("stopCheck: 60");
  expect((await check(ev(), { run: spy, hash, gated: () => false })).code).toBe(2);
  expect(seen).toBe(60000);
  seen = null;
  expect(await check(ev(), { run: spy, hash, gated: () => true })).toEqual({ code: 0 });
  expect(seen).toBe(null);
});

test("a check with no result says so and points at check-gate instead of passing silently (AV-206)", async () => {
  withScript();
  tree = "i";
  const r = await check(ev(), { run: () => ({ ok: true, unknown: true, output: "" }), hash, timeout: 30000 });
  expect(r.code).toBe(0);
  expect(r.systemMessage).toMatch(/no result within 30 s[\s\S]*check-gate/);
});
