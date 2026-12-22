import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildSummary, closeRun, latestSummary } from "./summary.mjs";

const NOW = new Date("2026-12-21T18:30:00Z");
const home = () => { const h = mkdtempSync(join(tmpdir(), "peep-sum-")); mkdirSync(join(h, ".peep")); return h; };

describe("one summary per run (AV-216)", () => {
  it("builds landed, failed and needs-you lists and sends exactly one notification, counts 1/1/1", () => {
    const h = home();
    const agents = [
      { repo: "Peep", ticket: "AV-1", state: "done", lastCommit: "abc1234" },
      { repo: "Pollmap", ticket: "9", state: "red", retry: "retries: 3 (rate limit, rate limit, rate limit); gave up: rate limit" },
    ];
    const reports = { "AV-1": "AV-1 | done | 2026-12-21 18:00 | check.sh passed\nlive: https://x.example; rollback: git revert abc1234", 9: "9 | red | 2026-12-21 18:10 | npm test: 2 failed" };
    const owed = [{ id: "S-5", title: "Paste the token", repo: "datamap.uk", commands: ["gh secret set CF_TOKEN"] }];
    const s = buildSummary(agents, (a) => reports[a.ticket], owed);
    expect(s.landed).toEqual([{ repo: "Peep", ticket: "AV-1", commit: "abc1234", live: "live: https://x.example; rollback: git revert abc1234" }]);
    expect(s.failed).toEqual([{ repo: "Pollmap", ticket: "9", reason: "npm test: 2 failed", retry: agents[1].retry }]);
    expect(s.needsYou[0]).toMatchObject({ ticket: "S-5", commands: ["gh secret set CF_TOKEN"] });

    writeFileSync(join(h, ".peep", "runs"), "packup: 1\n"); // the skills' run counts are a file of this name (AV-218)
    writeFileSync(join(h, ".peep", "hub-run.json"), JSON.stringify({ agents }));
    const first = closeRun(h, s, NOW);
    expect(first.notify).toBe(`Peep run: 1 landed, 1 failed, 1 needs you. ${first.file}`);
    const page = readFileSync(first.file, "utf8");
    expect(page).toContain("## Landed\n- Peep AV-1 abc1234 (live: https://x.example");
    expect(page).toContain("## Failed\n- Pollmap 9: npm test: 2 failed [retries: 3 (rate limit");
    expect(page).toContain("## Needs you\n- datamap.uk S-5 Paste the token\n  - `gh secret set CF_TOKEN`");
    expect(closeRun(h, s, NOW).notify).toBe(null);
    expect(readdirSync(join(h, ".peep", "summaries"))).toHaveLength(1);
    expect(latestSummary(h)).toBe(first.file);
  });

  it("still sends one notification when everything landed, and hides a private repo's detail", () => {
    const h = home();
    const s = buildSummary([{ repo: "WLS", ticket: "W-1", state: "done", lastCommit: "f00" }], () => "W-1 | done | t | secret line\nlive: secret", [{ id: "W-2", title: "Secret", repo: "WLS", commands: ["x y"] }], new Set(["WLS"]));
    expect(s.landed).toEqual([{ repo: "WLS", ticket: "W-1", commit: "f00", live: "" }]);
    expect(s.needsYou).toEqual([{ repo: "WLS", ticket: "W-2", title: "", commands: [] }]);
    const ok = buildSummary([{ repo: "A", ticket: "A-1", state: "done" }], () => "", []);
    expect(closeRun(h, ok, NOW).notify).toMatch(/^Peep run: 1 landed, 0 failed, 0 need you\./);
  });
});
