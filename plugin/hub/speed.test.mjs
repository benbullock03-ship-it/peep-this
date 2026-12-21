import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { speedLine } from "./page.mjs";
import { editToLive, speedOf } from "./speed.mjs";

const LIMITS = { stop: 60, fast: 300, ci: 600, live: 900, poll: 3600 };
const NOW = Date.parse("2026-12-21T12:00:00Z");
const repo = (rows = [], report = "") => {
  const d = mkdtempSync(join(tmpdir(), "speed-"));
  mkdirSync(join(d, ".peep", "reports"), { recursive: true });
  writeFileSync(join(d, ".peep", "check-times.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\nnot json\n");
  writeFileSync(join(d, ".peep", "reports", "X-1.md"), report);
  return d;
};
const row = (tier, seconds, daysAgo = 0) => ({ tier, tests: 1, seconds, at: new Date(NOW - daysAgo * 86400000).toISOString() });
const by = (s) => Object.fromEntries(s.map((x) => [x.key, x]));

test("over-limit numbers go red, within-limit do not, a missing number says no data (AV-219)", () => {
  const live = "live: commit 2026-12-21T10:00:00Z gate 2026-12-21T10:05:00Z live 2026-12-21T10:10:00Z";
  const s = by(speedOf(repo([row("fast", 301), row("ci", 100)], live), { limits: LIMITS, now: NOW }));
  expect(s.live).toMatchObject({ seconds: 600, state: "ok" });
  expect(s.fast).toMatchObject({ seconds: 301, state: "red", why: "over 300 s" });
  expect(s.ci.state).toBe("ok");
  expect(s.stop).toBeUndefined();

  const none = by(speedOf(repo(), { limits: LIMITS, now: NOW }));
  expect([none.live.state, none.fast.state, none.fast.seconds]).toEqual(["nodata", "nodata", null]);
  expect(speedLine(speedOf(repo(), { limits: LIMITS, now: NOW }))).toContain("no data");
  expect(speedLine(speedOf(repo([row("fast", 400)]), { limits: LIMITS, now: NOW }))).toMatch(/class="bad"[^>]*><b>fast check<\/b> 7 min over 300 s/);
});

test("a fast check that grew 20 % on last week is red under its limit; edit-to-live is the median of release lines", () => {
  const grew = by(speedOf(repo([row("fast", 100, 10), row("fast", 125, 1)]), { limits: LIMITS, now: NOW }));
  expect(grew.fast).toMatchObject({ state: "red", trend: "+25%", why: "grew 20 % in a week" });
  expect(by(speedOf(repo([row("fast", 100, 10), row("fast", 110, 1)]), { limits: LIMITS, now: NOW })).fast.state).toBe("ok");
  const l = (a, b) => `live: commit=2026-12-21T${a}:00Z live=2026-12-21T${b}:00Z`;
  expect(editToLive([l("10:00", "10:02"), l("10:00", "10:10"), l("10:00", "10:30")])).toEqual([120, 600, 1800]);
});
