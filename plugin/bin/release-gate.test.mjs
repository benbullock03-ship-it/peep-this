import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { releasedAt } from "../hooks/push-guard.mjs";
import { gate } from "./release-gate.mjs";

test("stamps HEAD on a green dry run, ok: false on a red one, and push-guard reads the stamp", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "gate-"));
  const git = (...a) => execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { encoding: "utf8" }).trim();
  git("init", "-q");
  git("commit", "-qm", "a", "--allow-empty");
  const stampFile = path.join(repo, ".peep", "release-gate.json");

  expect(gate([], { cwd: repo }).code).toBe(64);
  const green = gate(["--", "python", "-m", "scripts.release", "--dry-run"], { cwd: repo, run: () => 0, now: () => new Date(0) });
  expect(green.code).toBe(0);
  expect(JSON.parse(fs.readFileSync(stampFile, "utf8"))).toEqual({ head: git("rev-parse", "HEAD"), ok: true, at: "1970-01-01T00:00:00.000Z" });
  expect(releasedAt(repo)).toBe(true);

  expect(gate(["--", "x"], { cwd: repo, run: () => 3 }).code).toBe(3);
  expect(JSON.parse(fs.readFileSync(stampFile, "utf8")).ok).toBe(false);
  expect(releasedAt(repo)).toBe(false);
  fs.rmSync(repo, { recursive: true, force: true });
}, 30000);

test("runs the real command from the CLI and passes its exit code through", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "gate-"));
  execFileSync("git", ["init", "-q", repo]);
  execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "--allow-empty", "-qm", "a"]);
  const cli = fileURLToPath(new URL("./release-gate.mjs", import.meta.url));
  const ok = spawnSync("node", [cli, "--", "node", "-e", "process.exit(0)"], { cwd: repo, encoding: "utf8" });
  expect(ok.status).toBe(0);
  expect(JSON.parse(fs.readFileSync(path.join(repo, ".peep", "release-gate.json"), "utf8")).ok).toBe(true);
  const bad = spawnSync("node", [cli, "--", "node", "-e", "process.exit(5)"], { cwd: repo, encoding: "utf8" });
  expect(bad.status).toBe(5);
  fs.rmSync(repo, { recursive: true, force: true });
}, 30000);
