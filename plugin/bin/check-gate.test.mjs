import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { decide } from "../hooks/push-guard.mjs";
import { gate } from "./check-gate.mjs";

function repo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cgate-"));
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  fs.writeFileSync(path.join(dir, "a.txt"), "a");
  fs.writeFileSync(path.join(dir, "Tickets.md"), "t");
  git("add", ".");
  git("commit", "-qm", "a");
  return { dir, git };
}

const push = (command, cwd) => decide({ tool_name: "Bash", tool_input: { command }, cwd }).decision;

test("commit, check-gate, push passes in the session's repo and from another repo; red and stale stamps do not", async () => {
  const { dir, git } = repo();
  const stampFile = path.join(dir, ".peep", "check-gate.json");
  expect(push("git push origin main", dir)).not.toBe("allow");

  const green = await gate(["--", "x"], { cwd: dir, run: async () => 0, now: () => new Date(0) });
  expect(green.code).toBe(0);
  expect(JSON.parse(fs.readFileSync(stampFile, "utf8"))).toEqual({ head: git("rev-parse", "HEAD"), ok: true, at: "1970-01-01T00:00:00.000Z" });
  expect(push("git push origin main", dir)).toBe("allow");
  expect(push(`cd "${dir}" && git push origin main`, os.tmpdir())).toBe("allow");
  fs.writeFileSync(path.join(dir, "untracked.txt"), "u");
  expect(push("git push", dir)).toBe("allow");

  fs.writeFileSync(path.join(dir, "a.txt"), "changed");
  expect(push("git push origin main", dir)).not.toBe("allow");
  fs.writeFileSync(path.join(dir, "a.txt"), "a");

  git("commit", "-qm", "b", "--allow-empty");
  expect(push("git push origin main", dir)).not.toBe("allow");

  expect((await gate(["--", "x"], { cwd: dir, run: async () => 2 })).code).toBe(2);
  expect(JSON.parse(fs.readFileSync(stampFile, "utf8")).ok).toBe(false);
  expect(push("git push origin main", dir)).not.toBe("allow");
  fs.rmSync(dir, { recursive: true, force: true });
}, 30000);

test("generated files on the setup's gate.ignore list do not spoil a green stamp; other tracked files do", async () => {
  const { dir } = repo();
  await gate(["--", "x"], { cwd: dir, run: async () => 0 });
  fs.writeFileSync(path.join(dir, "Tickets.md"), "regenerated");
  expect(push("git push origin main", dir)).not.toBe("allow");
  fs.writeFileSync(path.join(dir, ".peep", "setup.md"), "---\nprefix: X\ngate.ignore: Tickets.md, out/\n---\n");
  expect(push("git push origin main", dir)).toBe("allow");
  fs.writeFileSync(path.join(dir, "a.txt"), "changed");
  expect(push("git push origin main", dir)).not.toBe("allow");
  fs.rmSync(dir, { recursive: true, force: true });
}, 30000);

test("defaults to scripts/check.sh, refuses without one, and the CLI runs through the lock and passes the exit code", async () => {
  const { dir } = repo();
  expect((await gate([], { cwd: dir, run: async () => 0 })).code).toBe(64);
  fs.mkdirSync(path.join(dir, "scripts"));
  fs.writeFileSync(path.join(dir, "scripts", "check.sh"), "exit 0\n");
  let seen;
  await gate([], { cwd: dir, run: async (cmd, root, owner) => ((seen = { cmd, owner }), 0) });
  expect(seen.cmd.at(-1)).toBe("scripts/check.sh");
  expect(seen.owner).toBe(`${path.basename(dir)}/check-gate`);

  const cli = fileURLToPath(new URL("./check-gate.mjs", import.meta.url));
  const lockHome = fs.mkdtempSync(path.join(os.tmpdir(), "cgate-lock-"));
  const env = { ...process.env, PEEP_LOCK_HOME: lockHome };
  fs.mkdirSync(path.join(dir, ".peep"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".peep", "setup.md"), "---\nlock.floor: 0\n---\n");
  const ok = spawnSync("node", [cli, "--", "node", "-e", "process.exit(0)"], { cwd: dir, encoding: "utf8", env });
  expect(ok.status).toBe(0);
  expect(JSON.parse(fs.readFileSync(path.join(dir, ".peep", "check-gate.json"), "utf8")).ok).toBe(true);
  expect(fs.existsSync(path.join(lockHome, ".peep", "checks.lock"))).toBe(false);
  const bad = spawnSync("node", [cli, "--", "node", "-e", "process.exit(5)"], { cwd: dir, encoding: "utf8", env });
  expect(bad.status).toBe(5);
  fs.rmSync(dir, { recursive: true, force: true });
}, 30000);
