import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { acquire, lockFile, release, run } from "./lock.mjs";

const repo = () => mkdtempSync(join(tmpdir(), "peep-lock-"));

describe("per-repo check lock", () => {
  it("is held by a live pid, cleared when the pid is dead, and per repo", () => {
    const a = repo();
    const b = repo();
    expect(acquire(a, "one", 111, () => true)).toBe(true);
    expect(JSON.parse(readFileSync(lockFile(a), "utf8"))).toEqual({ owner: "one", pid: 111 });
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
    writeFileSync(q, JSON.stringify({ owner: "first", pid: process.ppid, since: 1 }) + "\n" + "garbage\n");
    let slept = 0;
    const code = await run(a, "later", [process.execPath, "-e", "process.exit(0)"], {
      poll: 1,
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
    const r = spawnSync(process.execPath, [script, "run", a, "--", process.execPath, "-e", "process.exit(0)"], { encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(existsSync(lockFile(a))).toBe(false);
    expect(spawnSync(process.execPath, [script], { encoding: "utf8" }).status).toBe(2);
    const one = spawnSync(process.execPath, [script, "run", a, "--", "echo hi && exit 4"], { encoding: "utf8" });
    expect(one.status).toBe(4);
    expect(one.stdout).toContain("hi");
    const other = repo();
    const moved = spawnSync(process.execPath, [script, "run", a, "--cwd", other, "--", process.execPath, "-e", "console.log(process.cwd())"], { encoding: "utf8" });
    expect(moved.stdout.trim().toLowerCase()).toBe(other.toLowerCase());
    expect(existsSync(lockFile(other))).toBe(false);
  }, 30000); // four child processes, one through a shell: over 5 s on a loaded Windows box
});
