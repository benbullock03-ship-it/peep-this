import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { format, plan } from "./format-edit.mjs";

let repo;
beforeEach(() => {
  repo = fs.mkdtempSync(path.join(os.tmpdir(), "fmt-"));
  fs.mkdirSync(path.join(repo, ".git"));
});
afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

const file = (name) => {
  const f = path.join(repo, name);
  fs.writeFileSync(f, "x");
  return f;
};

test("ruff only when the repo configures it", () => {
  const f = file("a.py");
  expect(plan(f)).toBeNull();
  fs.writeFileSync(path.join(repo, "pyproject.toml"), "[tool.ruff]\nline-length = 100\n");
  expect(plan(f)).toEqual(["ruff", ["format", f]]);
});

test("prettier needs a config and a local install", () => {
  const f = file("a.ts");
  fs.writeFileSync(path.join(repo, ".prettierrc"), "{}");
  expect(plan(f)).toBeNull();
  const bin = path.join(repo, "node_modules", ".bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, process.platform === "win32" ? "prettier.cmd" : "prettier"), "");
  expect(plan(f)[1]).toEqual(["--write", f]);
});

test("other extensions and missing files are ignored, and a failing formatter never throws", () => {
  expect(plan(file("a.md"))).toBeNull();
  expect(format({ tool_input: { file_path: path.join(repo, "gone.py") } })).toBeNull();
  fs.writeFileSync(path.join(repo, "ruff.toml"), "");
  const f = file("b.py");
  const calls = [];
  expect(format({ tool_input: { file_path: f } }, (c, a) => { calls.push(c); throw new Error("no ruff"); })).not.toBeNull();
  expect(calls).toEqual(["ruff"]);
});
