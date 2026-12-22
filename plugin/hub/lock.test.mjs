import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { acquire, bashPath, commandLine, defaultCap, drain, holder, isHolder, lockFile, pidAlive, readJobs, readQueue, release, request, resolveRepo, run, startedAt } from "./lock.mjs";

const repo = () => mkdtempSync(join(tmpdir(), "peep-lock-"));

describe("per-repo check lock", () => {
  it("is held by a live pid, cleared when the pid is dead, and per repo", () => {
    const a = repo();
    const b = repo();
    expect(acquire(a, "one", 111, () => true)).toBe(true);
    expect(JSON.parse(readFileSync(lockFile(a), "utf8"))).toMatchObject({ owner: "one", pid: 111 });
    expect(acquire(a, "two", 222, () => true)).toBe(false);
    expect(acquire(b, "three", 333, () => true)).toBe(true);
    expect(acquire(a, "two", 222, (pid) => pid !== 111)).toBe(true);
    expect(JSON.parse(readFileSync(lockFile(a), "utf8")).owner).toBe("two");
    release(a, 999);
    expect(existsSync(lockFile(a))).toBe(true);
    release(a, 222);
    expect(existsSync(lockFile(a))).toBe(false);
  });

  it("clears a garbled lock file", () => {
    const a = repo();
    acquire(a, "x", 1, () => true);
    writeFileSync(lockFile(a), "not json");
    expect(acquire(a, "y", 2, () => true)).toBe(true);
  });

  it("waits for a held lock, then runs and releases", async () => {
    const a = repo();
    mkdirSync(join(a, ".peep"));
    writeFileSync(lockFile(a), JSON.stringify({ owner: "other", pid: process.pid }));
    let slept = 0;
    const code = await run(a, "me", [process.execPath, "-e", "process.exit(3)"], {
      poll: 1,
      floor: 0,
      sleep: async () => { if (++slept === 2) writeFileSync(lockFile(a), JSON.stringify({ owner: "other", pid: 2 ** 22 + 12345 })); },
    });
    expect(slept).toBeGreaterThanOrEqual(2);
    expect(code).toBe(3);
    expect(existsSync(lockFile(a))).toBe(false);
  });

  it("a later waiter cannot jump an earlier one in the queue", async () => {
    const a = repo();
    mkdirSync(join(a, ".peep"));
    const q = join(a, ".peep", "checks.queue");
    writeFileSync(q, JSON.stringify({ owner: "first", pid: process.ppid, since: Date.now() }) + "\n" + "garbage\n");
    let slept = 0;
    const code = await run(a, "later", [process.execPath, "-e", "process.exit(0)"], {
      poll: 1,
      floor: 0,
      sleep: async () => {
        if (++slept === 3) writeFileSync(q, "");
        else expect(existsSync(lockFile(a))).toBe(false);
      },
    });
    expect(slept).toBe(3);
    expect(code).toBe(0);
    expect(readFileSync(q, "utf8").trim()).toBe("");
  });

  it("the CLI runs a command inside the lock and returns its exit code", () => {
    const a = repo();
    const script = fileURLToPath(new URL("./lock.mjs", import.meta.url));
    const r = spawnSync(process.execPath, [script, "run", a, "--floor", "0", "--", process.execPath, "-e", "process.exit(0)"], { encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(existsSync(lockFile(a))).toBe(false);
    expect(spawnSync(process.execPath, [script], { encoding: "utf8" }).status).toBe(2);
    const one = spawnSync(process.execPath, [script, "run", a, "--floor", "0", "--", "echo hi && exit 4"], { encoding: "utf8" });
    expect(one.status).toBe(4);
    expect(one.stdout).toContain("hi");
    const other = repo();
    const moved = spawnSync(process.execPath, [script, "run", a, "--cwd", other, "--floor", "0", "--", process.execPath, "-e", "console.log(process.cwd())"], { encoding: "utf8" });
    expect(moved.stdout.trim().toLowerCase()).toBe(other.toLowerCase());
    expect(existsSync(lockFile(other))).toBe(false);
  }, 30000); // four child processes, one through a shell: over 5 s on a loaded Windows box

  it("records the holder and its age, and a lock past the stale limit is cleared even with a live pid (AV-206)", () => {
    const a = repo();
    expect(holder(a)).toBe(null);
    acquire(a, "datamap/W-112", 111, () => true, { now: 1000 });
    expect(JSON.parse(readFileSync(lockFile(a), "utf8"))).toEqual({ owner: "datamap/W-112", pid: 111, since: 1000 });
    expect(holder(a, 1000 + 4 * 60000, () => true)).toEqual({ owner: "datamap/W-112", minutes: 4 });
    expect(holder(a, 1000, () => false)).toBe(null);
    expect(acquire(a, "next", 222, () => true, { now: 1000 + 119 * 60000 })).toBe(false);
    expect(acquire(a, "next", 222, () => true, { now: 1000 + 121 * 60000 })).toBe(true);
    expect(holder(a, 1000 + 121 * 60000, () => true).owner).toBe("next");
  });

  it("a reused pid (alive, started after the entry was written) holds neither the lock nor a queue place (AV-199)", () => {
    const a = repo();
    const hour = 3600000;
    const started = () => 10 * hour;
    const alive = (pid, since) => isHolder(pid, since, { alive: () => true, started });
    acquire(a, "gone", 111, () => true, { now: 9 * hour });
    expect(holder(a, 11 * hour, alive)).toBe(null);
    writeFileSync(join(a, ".peep", "checks.queue"), [{ owner: "gone", pid: 111, since: 9 * hour }, { owner: "real", pid: 112, since: 10 * hour }].map((e) => JSON.stringify(e) + "\n").join(""));
    expect(readQueue(a, alive).map((e) => e.owner)).toEqual(["real"]);
    expect(acquire(a, "next", 222, alive, { now: 11 * hour })).toBe(true);
    expect(acquire(a, "later", 333, alive, { now: 11 * hour })).toBe(false);
    expect(isHolder(111, 9 * hour, { alive: () => true, started: () => null })).toBe(true); // start time unknown: never cleared
    expect(isHolder(111, undefined, { alive: () => true, started })).toBe(true);
    expect(isHolder(111, Date.now(), { alive: () => true, started: () => { throw new Error("looked up"); } })).toBe(true); // a fresh entry costs no lookup
  });

  it("does not delete a lock another process took while the old holder was being checked (AV-199)", () => {
    const a = repo();
    acquire(a, "dead", 111, () => true);
    const alive = (pid) => {
      if (pid === 111) writeFileSync(lockFile(a), JSON.stringify({ owner: "winner", pid: 222, since: Date.now() }));
      return pid === 222;
    };
    expect(acquire(a, "loser", 333, alive)).toBe(false);
    expect(JSON.parse(readFileSync(lockFile(a), "utf8")).owner).toBe("winner");
  });

  it.runIf(process.platform === "win32")("reads a real process's start time from Windows (AV-199)", () => {
    const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]);
    try {
      expect(Math.abs(startedAt(child.pid) - Date.now())).toBeLessThan(60000);
      expect(isHolder(child.pid, Date.now())).toBe(true);
      expect(isHolder(child.pid, Date.now() - 3600000)).toBe(false);
    } finally { child.kill(); }
  }, 30000); // starts PowerShell

  it("waits under the memory floor and says why, then runs once memory frees", async () => {
    const a = repo();
    const said = [];
    const err = console.error;
    console.error = (m) => said.push(m);
    let free = 2 * 2 ** 30;
    let slept = 0;
    try {
      const code = await run(a, "me", [process.execPath, "-e", "process.exit(0)"], {
        poll: 1, floor: 3, free: () => free,
        sleep: async () => { expect(existsSync(lockFile(a))).toBe(false); if (++slept === 2) free = 4 * 2 ** 30; },
      });
      expect(code).toBe(0);
    } finally { console.error = err; }
    expect(slept).toBe(2);
    expect(said).toEqual(["checks lock: waiting, 2.0 GB free is under the 3 GB floor"]);
  });

  it("resolves a bare repo name through hub.json, then the projects folder; a path is kept (live bug, 21 Dec)", () => {
    const vault = repo();
    mkdirSync(join(vault, ".peep"));
    writeFileSync(join(vault, ".peep", "hub.json"), JSON.stringify({ projects: [{ name: "datamap.uk", repo: "C:/Projects/datamapuk" }] }));
    const at = (arg, exists = () => false) => resolveRepo(arg, { env: {}, cwd: vault, exists: (p) => p.endsWith("hub.json") || exists(p) });
    expect(at("datamapuk").replace(/\\/g, "/")).toBe("C:/Projects/datamapuk");
    expect(at("datamap.uk").replace(/\\/g, "/")).toBe("C:/Projects/datamapuk");
    expect(resolveRepo("pollmapuk", { env: { PEEP_PROJECTS_DIR: "D:/P" }, cwd: vault, exists: (p) => p.replace(/\\/g, "/") === "D:/P/pollmapuk" }).replace(/\\/g, "/")).toBe("D:/P/pollmapuk");
    expect(resolveRepo("C:/x/y", { env: {}, cwd: vault })).toBe("C:/x/y");
    expect(resolveRepo("nowhere", { env: {}, cwd: vault, exists: () => false })).toBe("nowhere");
  });

  it("runs through bash on Windows when it exists, else makes a leading ./ native for cmd", () => {
    expect(bashPath({}, "linux", () => true)).toBe(null);
    expect(bashPath({ CLAUDE_CODE_GIT_BASH_PATH: "B:/bash.exe" }, "win32", () => true)).toBe("B:/bash.exe");
    expect(bashPath({}, "win32", () => false)).toBe(null);
    expect(commandLine(["./venv/Scripts/python.exe", "-m", "scripts.x"], "B:/bash.exe")).toEqual(["B:/bash.exe", ["-c", "./venv/Scripts/python.exe -m scripts.x"]]);
    expect(commandLine(["node", "-e", "it's (x)"], "B")).toEqual(["B", ["-c", "node -e 'it'\\''s (x)'"]]);
    expect(commandLine(["./venv/Scripts/python.exe -m scripts.x"], null, "win32")).toEqual([".\\venv\\Scripts\\python.exe -m scripts.x", []]);
  });

  it("queues heavy-job requests and drains them in order, writing each result to the worker's report (AV-211)", async () => {
    const home = repo();
    const report = join(home, "reports", "S-1.md");
    request(home, { name: "full", repo: home, command: ["npm", "test"], owner: "datamapuk/S-1", report }, 1);
    request(home, { name: "build", repo: home, command: ["npm", "run", "build"], owner: "pollmap/9" }, 2);
    expect(readJobs(home).map((j) => j.name)).toEqual(["full", "build"]);
    const ran = [];
    const lines = await drain(home, {
      runOne: async (j) => { ran.push(j.name); return j.name === "full" ? { ok: true, code: 0, retries: ["rate limit"], cause: "ok", gaveUp: false } : { ok: false, code: 1, retries: [], cause: "check failed", gaveUp: false }; },
      now: () => new Date("2026-12-21T10:00:00Z"),
    });
    expect(ran).toEqual(["full", "build"]);
    expect(lines[0]).toBe("heavy job full (npm test): green, retries: 1 (rate limit); passed, 2026-12-21 10:00");
    expect(lines[1]).toMatch(/^heavy job build .*: red, retries: 0; stopped: check failed/);
    expect(readFileSync(report, "utf8")).toContain(lines[0]);
    expect(readJobs(home)).toEqual([]);
  });

  it("the CLI queues a request and returns at once", () => {
    const home = repo();
    const script = fileURLToPath(new URL("./lock.mjs", import.meta.url));
    const r = spawnSync(process.execPath, [script, "request", home, "--name", "full", "--owner", "x/T-1", "--", "npm", "test"], { encoding: "utf8", env: { ...process.env, PEEP_LOCK_HOME: home } });
    expect(r.status).toBe(0);
    expect(readJobs(home)).toMatchObject([{ name: "full", owner: "x/T-1", command: ["npm", "test"] }]);
  });

  it("a queued job runs for real under the lock when the orchestrator drains, and its result lands in the report", () => {
    const home = repo();
    const env = { ...process.env, PEEP_LOCK_HOME: home };
    const script = fileURLToPath(new URL("./lock.mjs", import.meta.url));
    const report = join(home, "T-2.md");
    spawnSync(process.execPath, [script, "request", home, "--name", "quick", "--report", report, "--", process.execPath, "-e", "process.exit(0)"], { env });
    const d = spawnSync(process.execPath, [script, "drain"], { encoding: "utf8", env });
    expect(d.status).toBe(0);
    expect(d.stdout).toMatch(/heavy job quick .*: green, retries: 0; passed/);
    expect(readFileSync(report, "utf8")).toMatch(/heavy job quick .*green/);
    expect(existsSync(lockFile(home))).toBe(false);
    expect(readJobs(home)).toEqual([]);
  }, 30000);

  it("a job past --max-minutes is stopped with its children, reported as TIMEOUT, and frees the lock (AV-200)", () => {
    const home = repo();
    const script = fileURLToPath(new URL("./lock.mjs", import.meta.url));
    const pids = join(home, "pids.txt");
    writeFileSync(join(home, "child.cjs"), `require("fs").appendFileSync(${JSON.stringify(pids)}, process.pid + "\\n"); setTimeout(() => {}, 60000);\n`);
    writeFileSync(join(home, "job.cjs"), `require("child_process").spawn(process.execPath, ["child.cjs"], { stdio: "inherit" }); require("./child.cjs");\n`);
    const t0 = Date.now();
    const r = spawnSync(process.execPath, [script, "run", home, "--floor", "0", "--retry", "--max-minutes", "0.05", "--", "node job.cjs; true"], { encoding: "utf8" });
    expect(Date.now() - t0).toBeLessThan(20000);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("TIMEOUT after 0.05 min");
    expect(r.stderr).toContain("retries: 0; stopped: TIMEOUT after 0.05 min");
    expect(existsSync(lockFile(home))).toBe(false);
    const started = readFileSync(pids, "utf8").trim().split("\n").map(Number);
    expect(started).toHaveLength(2);
    expect(started.filter(pidAlive)).toEqual([]);
  }, 30000);

  it("caps jobs on the machine lock at 20 minutes by default, and no other lock (AV-200)", () => {
    expect(defaultCap("C:/Users/x", "C:/Users/x")).toBe(20);
    expect(defaultCap("C:/Projects/y", "C:/Users/x")).toBe(0);
  });

  it("two jobs started together run one after the other", async () => {
    const home = repo();
    const log = join(home, "log.txt");
    const script = fileURLToPath(new URL("./lock.mjs", import.meta.url));
    const job = join(home, "job.cjs");
    writeFileSync(job, `const fs = require("fs"); const log = ${JSON.stringify(log)};\nfs.appendFileSync(log, "start\\n"); setTimeout(() => fs.appendFileSync(log, "end\\n"), 400);\n`);
    const start = () => new Promise((done) => {
      const c = spawn(process.execPath, [script, "run", home, "--floor", "0", "--", process.execPath, job]);
      c.on("exit", done);
    });
    await Promise.all([start(), start()]);
    const lines = readFileSync(log, "utf8").trim().split("\n");
    expect(lines).toEqual(["start", "end", "start", "end"]);
  }, 30000);
});
