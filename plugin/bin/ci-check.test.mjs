import { describe, expect, it } from "vitest";
import { ciVerdict, ciWorkflow } from "./ci-check.mjs";

const HEAD = "abcdef1234567890";
const git = (args) => (args[1] === "HEAD" && args[0] === "rev-parse" && args.length === 2 ? HEAD : "main");

/** A fake gh: `runs` are the successive `run list` answers; every call is recorded. */
function fakeGh(runs, { fail = false, dispatch = 0 } = {}) {
  const calls = [];
  let n = 0;
  const gh = (args) => {
    calls.push(args.slice(0, 2).join(" "));
    if (fail) return { code: 1, stdout: "", stderr: "gh: HTTP 401 Bad credentials\n" };
    if (args[0] === "run" && args[1] === "list") return { code: 0, stdout: JSON.stringify(runs[Math.min(n++, runs.length - 1)]) };
    if (args[0] === "workflow") return { code: dispatch, stdout: "", stderr: dispatch ? "could not create workflow dispatch event" : "" };
    return { code: 0, stdout: "" };
  };
  return { gh, calls };
}

describe("full check in CI mode (AV-210)", () => {
  it("reads ci:<workflow> from a fullCheck and nothing else", () => {
    expect(ciWorkflow("ci:Check full")).toBe("Check full");
    expect(ciWorkflow("npm test")).toBe(null);
    expect(ciWorkflow("none")).toBe(null);
    expect(ciWorkflow(undefined)).toBe(null);
  });

  it("a green run for HEAD is green, after watching one still in progress", () => {
    const { gh, calls } = fakeGh([[{ databaseId: 7, status: "in_progress", conclusion: "" }], [{ databaseId: 7, status: "completed", conclusion: "success", url: "u" }]]);
    expect(ciVerdict("Check full", { gh, git })).toEqual({ verdict: "green", line: "ci-check: green, Check full passed for abcdef1 u" });
    expect(calls).toEqual(["run list", "run watch", "run list"]);
  });

  it("a red run is red", () => {
    const { gh } = fakeGh([[{ databaseId: 7, status: "completed", conclusion: "failure" }]]);
    expect(ciVerdict("Check full", { gh, git }).verdict).toBe("red");
  });

  it("no run for HEAD starts one and reports pending, or says to push when none can start", () => {
    const ok = fakeGh([[]]);
    expect(ciVerdict("Check full", { gh: ok.gh, git })).toMatchObject({ verdict: "pending", line: expect.stringContaining("started Check full on main") });
    expect(ok.calls).toEqual(["run list", "workflow run"]);
    const no = fakeGh([[]], { dispatch: 1 });
    expect(ciVerdict("Check full", { gh: no.gh, git }).line).toMatch(/push the green fast check and wait for CI/);
  });

  it("a gh failure is unknown, never green", () => {
    const { gh } = fakeGh([], { fail: true });
    expect(ciVerdict("Check full", { gh, git })).toEqual({ verdict: "unknown", line: "ci-check: unknown for abcdef1 (Check full): gh: HTTP 401 Bad credentials" });
  });
});
