import { describe, expect, it } from "vitest";
import { classify, formatRetry, withRetry } from "./retry.mjs";

const fail = (output, code = 1, signal = null) => ({ code, signal, output });
const OK = { code: 0, signal: null, output: "done" };

/** An attempt that yields the given results in turn, counting calls. */
function script(results) {
  let n = 0;
  const attempt = async () => results[Math.min(n++, results.length - 1)];
  return { attempt, calls: () => n };
}

describe("retry policy (AV-217)", () => {
  it("classifies each transient kind and each deterministic one", () => {
    expect(classify(fail("HTTP 429 Too Many Requests"))).toMatchObject({ transient: true, cause: "rate limit" });
    expect(classify(fail("upstream answered 503 Service Unavailable"))).toMatchObject({ transient: true, cause: "server error" });
    expect(classify(fail("request timed out after 60s"))).toMatchObject({ transient: true, cause: "timeout" });
    expect(classify(fail("Error: read ECONNRESET"))).toMatchObject({ transient: true, cause: "network" });
    expect(classify(fail("getaddrinfo ENOTFOUND api.github.com"))).toMatchObject({ transient: true, cause: "network" });
    expect(classify(fail("", 137))).toMatchObject({ transient: true, cause: "memory" });
    expect(classify(fail("checks lock: waiting, 2.0 GB free is under the 3 GB floor"))).toMatchObject({ transient: true, cause: "memory" });
    expect(classify(fail(" FAIL  src/a.test.ts > network retries\n Tests  1 failed | 4 passed"))).toMatchObject({ transient: false, cause: "check failed" });
    expect(classify(fail("src/x.ts(3,1): error TS2304: Cannot find name"))).toMatchObject({ transient: false, cause: "check failed" });
    expect(classify(fail("guard_shell: shell write to a.md"))).toMatchObject({ transient: false, cause: "guard refused" });
    expect(classify(fail("something odd", 2))).toMatchObject({ transient: false, cause: "exit 2" });
    expect(classify(OK)).toMatchObject({ ok: true });
  });

  for (const [kind, out, code] of [["rate limit", "429", 1], ["server error", "502 Bad Gateway", 1], ["timeout", "ETIMEDOUT", 1], ["network", "ECONNREFUSED", 1], ["memory", "", 137]]) {
    it(`retries a ${kind} and succeeds, or gives up after 3`, async () => {
      const waits = [];
      const sleep = async (ms) => { waits.push(ms); };
      const ok = script([fail(out, code), OK]);
      const r = await withRetry(ok.attempt, { sleep, random: () => 0 });
      expect(r).toMatchObject({ ok: true, code: 0, retries: [kind], gaveUp: false });
      expect(ok.calls()).toBe(2);
      expect(waits).toEqual([60000]);

      waits.length = 0;
      const bad = script([fail(out, code)]);
      const g = await withRetry(bad.attempt, { sleep, random: () => 0 });
      expect(bad.calls()).toBe(4);
      expect(g).toMatchObject({ ok: false, gaveUp: true, cause: kind, retries: [kind, kind, kind] });
      expect(waits).toEqual([60000, 240000, 960000]);
      expect(formatRetry(g)).toBe(`retries: 3 (${kind}, ${kind}, ${kind}); gave up: ${kind}`);
    });
  }

  it("stops a failing test at once with no retry", async () => {
    const s = script([fail("FAIL test/a.test.mjs\nTests 1 failed")]);
    let slept = false;
    const r = await withRetry(s.attempt, { sleep: async () => { slept = true; } });
    expect(s.calls()).toBe(1);
    expect(slept).toBe(false);
    expect(formatRetry(r)).toBe("retries: 0; stopped: check failed");
  });

  it("waits for the memory floor before retrying a memory kill", async () => {
    let waited = 0;
    const s = script([fail("", 137), OK]);
    await withRetry(s.attempt, { sleep: async () => {}, waitMemory: async () => { waited++; } });
    expect(waited).toBe(1);
  });
});
