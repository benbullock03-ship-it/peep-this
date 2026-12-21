import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatPass, pass, shouldNotify, supervise } from "./supervisor.mjs";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const MIN = 60000;

describe("hub supervisor pass (AV-208)", () => {
  it("flags stuck, red and silent workers and leaves healthy, queued and done ones alone", () => {
    const reports = {
      "A/1": { status: "doing", mtime: NOW - 40 * MIN },
      "B/2": { status: "doing", mtime: NOW - 5 * MIN },
      "C/3": { status: "red", mtime: NOW - 1 * MIN },
      "F/6": { status: "red", mtime: NOW - 90 * MIN },
    };
    const agents = [
      { repo: "A", ticket: "1", state: "working" },
      { repo: "B", ticket: "2", state: "working" },
      { repo: "C", ticket: "3", state: "working" },
      { repo: "D", ticket: "4", state: "working", started: new Date(NOW - 30 * MIN).toISOString() },
      { repo: "E", ticket: "5", state: "working", started: new Date(NOW - 10 * MIN).toISOString() },
      { repo: "F", ticket: "6", state: "done" },
      { repo: "G", ticket: "7", state: "queued" },
      { repo: "H", ticket: "8", state: "red" },
    ];
    const found = supervise(agents, (a) => reports[`${a.repo}/${a.ticket}`] ?? null, NOW);
    expect(found).toEqual({ stuck: ["A/1"], red: ["C/3", "H/8"], silent: ["D/4"] });
    expect(supervise([{ repo: "X", ticket: "9", state: "working" }], () => null, NOW, { since: NOW - 26 * MIN }).silent).toEqual(["X/9"]);
  });

  it("a worker with no report is silent only once its pid has exited, never while it is alive (AV-225)", () => {
    const a = { repo: "D", ticket: "4", state: "working", pid: 4242, started: new Date(NOW - 30 * MIN).toISOString() };
    expect(supervise([a], () => null, NOW, { alive: () => true }).silent).toEqual([]);
    expect(supervise([a], () => null, NOW, { alive: () => false }).silent).toEqual(["D/4"]);
  });

  it("sends one notification per run: the first pass with a finding, or close-out, never twice", () => {
    const none = { stuck: [], red: [], silent: [] };
    const some = { ...none, stuck: ["A/1"] };
    expect(shouldNotify(none)).toBe(false);
    expect(shouldNotify(some)).toBe(true);
    expect(shouldNotify(some, { notified: true })).toBe(false);
    expect(shouldNotify(none, { closing: true })).toBe(true);
    expect(shouldNotify(none, { closing: true, notified: true })).toBe(false);
  });

  it("a run with a stuck worker produces exactly one notification across passes and close-out", () => {
    const root = mkdtempSync(join(tmpdir(), "peep-sup-"));
    const repo = join(root, "alpha");
    mkdirSync(join(repo, ".peep", "reports"), { recursive: true });
    mkdirSync(join(root, "home", ".peep"), { recursive: true });
    const report = join(repo, ".peep", "reports", "A-1.md");
    writeFileSync(report, "A-1 | doing | 2026-12-21 11:00 | building\n");
    utimesSync(report, new Date(NOW - 50 * MIN), new Date(NOW - 50 * MIN));
    writeFileSync(join(root, "home", ".peep", "hub-run.json"), JSON.stringify({ agents: [{ repo: "Alpha", ticket: "A-1", state: "working" }] }));
    const cfg = { home: join(root, "home"), projects: [{ name: "Alpha", repo }] };
    const passes = [pass(cfg, new Date(NOW)), pass(cfg, new Date(NOW + 25 * MIN)), pass(cfg, new Date(NOW + 50 * MIN), { closing: true })];
    expect(passes.map((p) => p.stuck)).toEqual([["Alpha/A-1"], ["Alpha/A-1"], ["Alpha/A-1"]]);
    expect(passes.filter((p) => p.notify)).toHaveLength(1);
    expect(JSON.parse(readFileSync(join(root, "home", ".peep", "hub-run.json"), "utf8")).notified).toBe(new Date(NOW).toISOString());
    expect(formatPass(passes[0])).toBe("stuck: Alpha/A-1\nred: none\nsilent: none\nnotify: yes, send the run's one notification now");
  });
});
