import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { limited, slowest, testCount } from "./time-limit.mjs";

const LIMITS = { stop: 60, fast: 300, ci: 600, live: 900, poll: 3600 };
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "tlimit-"));
const rows = (d) => fs.readFileSync(path.join(d, ".peep", "check-times.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const PYTEST = "12 passed in 9s\n0.50s call tests/a.py::slow\n9.25s call tests/b.py::slowest\n0.01s setup tests/a.py::slow";

test("under the limit passes, over it fails with one line and the slowest tests, and each run appends a row (AV-220)", async () => {
  const d = dir();
  const ok = await limited(["stop", "--", "x"], { cwd: d, limits: LIMITS, run: async () => ({ code: 0, output: PYTEST }) });
  expect(ok).toEqual({ code: 0, lines: [] });

  // Date.now is read for the elapsed time, so fake a 61 s run by moving the clock inside the command.
  const real = Date.now;
  let t = 0;
  Date.now = () => t;
  try {
    const over = await limited(["stop", "--", "x"], { cwd: d, limits: LIMITS, run: async () => ((t += 61000), { code: 0, output: PYTEST }) });
    expect(over.code).toBe(1);
    expect(over.lines[0]).toBe("time-limit: stop check took 61.0 s, over its 60 s limit (only the owner raises it)");
    expect(over.lines[1]).toContain("9.25 s  tests/b.py::slowest");
    expect(over.lines).toHaveLength(4);
  } finally { Date.now = real; }

  expect(rows(d).map((r) => [r.tier, r.tests, r.seconds >= 61])).toEqual([["stop", 12, false], ["stop", 12, true]]);
});

test("a failing check keeps its code, --limit and an unknown tier are refused, and the parsers read pytest, vitest and unittest", async () => {
  const d = dir();
  expect((await limited(["fast", "--", "x"], { cwd: d, limits: LIMITS, run: async () => ({ code: 3, output: "" }) })).code).toBe(3);
  expect((await limited(["fast", "--limit", "999", "--", "x"], { cwd: d, limits: LIMITS, run: async () => ({ code: 0 }) })).lines[0]).toContain("--limit is refused");
  expect((await limited(["nope", "--", "x"], { cwd: d, limits: LIMITS, run: async () => ({ code: 0 }) })).code).toBe(64);
  expect(slowest(" ✓ a b 1200ms\n 0.5s call t::x")).toEqual([{ name: "a b", seconds: 1.2 }, { name: "t::x", seconds: 0.5 }]);
  expect([testCount("Tests  2 failed | 5 passed (7)"), testCount("Ran 31 tests in 2s"), testCount("nothing")]).toEqual([5, 31, null]);
});
