import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { context } from "./session-start.mjs";

let repo;
beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "start-"));
  fs.mkdirSync(path.join(repo, ".git"));
  fs.mkdirSync(path.join(repo, "tickets"));
});
afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

const put = (name, status) => fs.writeFileSync(path.join(repo, "tickets", name), `---\nid: ${name.slice(0, 5)}\nstatus: ${status}\n---\n# t\n`);

test("names the doing ticket and its INDEX line", () => {
  put("AV-01-a.md", "done");
  put("AV-02-b.md", "doing");
  fs.writeFileSync(path.join(repo, "tickets", "INDEX.md"), "| AV-01 | a | done |\n| AV-02 | b | doing |\n");
  const out = context(repo);
  expect(out).toContain(path.join(repo, "tickets", "AV-02-b.md"));
  expect(out).toContain("INDEX: | AV-02 | b | doing |");
  expect(out).not.toContain("AV-01-a");
});

test("finds a ticket in any in-progress status the hub uses, not only doing (AV-224)", () => {
  put("AV-03-c.md", "in-progress");
  put("AV-04-d.md", "started");
  put("AV-05-e.md", "blocked");
  const out = context(repo);
  expect([out.includes("AV-03-c.md"), out.includes("AV-04-d.md"), out.includes("AV-05-e.md")]).toEqual([true, true, false]);
});

test("prints nothing without a doing ticket or a tickets folder", () => {
  put("AV-01-a.md", "open");
  expect(context(repo)).toBe("");
  fs.rmSync(path.join(repo, "tickets"), { recursive: true });
  expect(context(repo)).toBe("");
});
