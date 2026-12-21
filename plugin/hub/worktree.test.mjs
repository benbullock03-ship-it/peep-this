import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { gate } from "../bin/check-gate.mjs";
import { addWorktree, land, removeWorktree } from "./worktree.mjs";

const ID = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
const git = (cwd, ...a) => execFileSync("git", ["-C", cwd, ...a], { encoding: "utf8", env: { ...process.env, ...ID } }).trim();

function repo() {
  const r = mkdtempSync(join(tmpdir(), "peep-wt-"));
  git(r, "init", "-q", "-b", "main");
  writeFileSync(join(r, "a.txt"), "a\n");
  writeFileSync(join(r, ".gitignore"), "data/\n.env\n.peep/\n.peep-worktree.json\n");
  git(r, "add", "a.txt", ".gitignore");
  git(r, "commit", "-qm", "init");
  mkdirSync(join(r, "data"));
  writeFileSync(join(r, "data", "gb.db"), "big");
  writeFileSync(join(r, ".env"), "KEY=1\n");
  return r;
}

describe("a worktree per worker (AV-213)", () => {
  it("two workers on one repo get their own worktree and stamp, both land, and cleanup leaves no stray worktree", async () => {
    Object.assign(process.env, ID);
    const r = repo();
    const run = join(r, "..", `${r.split(/[\\/]/).pop()}-run`);
    const opts = { link: ["data", "venv"], copy: [".env"] };
    const one = addWorktree(r, run, "S-1", opts);
    const two = addWorktree(r, run, "S-2", opts);
    expect(one.dir).not.toBe(two.dir);
    expect(one).toMatchObject({ branch: "peep/s-1", linked: ["data"], copied: [".env"], missing: ["venv"] });
    expect(lstatSync(join(one.dir, "data")).isSymbolicLink()).toBe(true);
    expect(readFileSync(join(two.dir, "data", "gb.db"), "utf8")).toBe("big");
    expect(readFileSync(join(two.dir, ".env"), "utf8")).toBe("KEY=1\n");

    writeFileSync(join(one.dir, "one.txt"), "1\n");
    git(one.dir, "add", "one.txt");
    git(one.dir, "commit", "-qm", "S-1: one");
    writeFileSync(join(two.dir, "two.txt"), "2\n");
    git(two.dir, "add", "two.txt");
    git(two.dir, "commit", "-qm", "S-2: two");
    const stamps = [];
    for (const w of [one, two]) {
      const { stamp } = await gate(["--", "fast-check"], { cwd: w.dir, run: async () => 0 });
      expect(JSON.parse(readFileSync(join(w.dir, ".peep", "check-gate.json"), "utf8")).head).toBe(git(w.dir, "rev-parse", "HEAD"));
      stamps.push(stamp.head);
    }
    expect(stamps[0]).not.toBe(stamps[1]);
    expect(existsSync(join(r, ".peep", "check-gate.json"))).toBe(false);

    land(r, one.dir);
    land(r, two.dir);
    expect(git(r, "log", "--format=%s").split("\n")).toEqual(["S-2: two", "S-1: one", "init"]);

    removeWorktree(r, one.dir);
    removeWorktree(r, two.dir);
    expect(git(r, "worktree", "list").split("\n")).toHaveLength(1);
    expect(git(r, "branch", "--list", "peep/*")).toBe("");
    expect(readFileSync(join(r, "data", "gb.db"), "utf8")).toBe("big");
    expect(existsSync(one.dir)).toBe(false);
  }, 60000);
});
