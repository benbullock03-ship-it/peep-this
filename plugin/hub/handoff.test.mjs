import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkHandoff, morningPrompt, runSession } from "./handoff.mjs";

const HANDOFF = "Pack Up note, 2026-12-21. Carry on from here.\nOpen workers: datamap.uk S-339 (doing)\nQueued lock jobs: none\nOwed: S-5 gh secret set CF_TOKEN\nNext picks: AV-215, 109\nStart: /peep:hub go-all\n";
const NOTE = "---\ndate: 2026-12-21\nprojects: [\"[[Peep This]]\"]\ntickets: [AV-218]\n---\n\n## Peep This\n- AV-218 done\n\n## Handoff\nStart: /peep:hub go-all\n";

describe("daily orchestrator handoff (AV-218)", () => {
  it("passes a handoff and Runs note with every required section", () => {
    expect(checkHandoff(HANDOFF, NOTE)).toEqual([]);
  });

  it("names each missing section", () => {
    expect(checkHandoff(HANDOFF.replace(/^Queued lock jobs:.*\n/m, ""))).toEqual(["handoff: Queued lock jobs"]);
    expect(checkHandoff(HANDOFF, NOTE.replace("tickets: [AV-218]\n", "").replace("## Handoff\nStart: /peep:hub go-all\n", "## Handoff\nnothing\n"))).toEqual(["runs note: frontmatter tickets", "runs note: Start: line in ## Handoff"]);
    expect(checkHandoff(HANDOFF, `${NOTE}\n## Later\nx\n`)).toEqual(["runs note: final ## Handoff"]);
  });

  it("starts the morning session from the handoff, Now.md, the run summary and the last Runs note only, never --resume", () => {
    const home = mkdtempSync(join(tmpdir(), "peep-am-"));
    mkdirSync(join(home, ".peep", "summaries"), { recursive: true });
    mkdirSync(join(home, "Runs"));
    writeFileSync(join(home, ".peep", "handoff.md"), HANDOFF);
    writeFileSync(join(home, "Now.md"), "# Now\n");
    writeFileSync(join(home, ".peep", "summaries", "2026-12-21 2200 summary.md"), "# Hub run\n");
    writeFileSync(join(home, "Runs", "2026-12-21 2210 evening.md"), NOTE);
    writeFileSync(join(home, "Runs", "2026-12-21 2300 other.md"), "# no handoff\n");
    const p = morningPrompt(home, join(home, "Runs"));
    expect(p).toMatch(/^\/peep:hub go-all\n/);
    for (const f of [".peep/handoff.md", "Now.md", "2200 summary.md", "2210 evening.md"]) expect(p).toContain(f);
    expect(p).not.toContain("2300 other");
    expect(p).toContain("never --resume");
  });

  it("run starts a fresh claude session in the home folder, and the evening one fails unless it leaves a complete handoff", () => {
    const home = mkdtempSync(join(tmpdir(), "peep-pm-"));
    mkdirSync(join(home, ".peep"), { recursive: true });
    mkdirSync(join(home, "Runs"));
    writeFileSync(join(home, ".peep", "hub.json"), JSON.stringify({ home: "..", projects: [] }));
    const now = new Date(2026, 11, 21, 21, 30);
    const calls = [];
    const go = (which, write = () => {}) => runSession(which, join(home, ".peep", "hub.json"), { now, exec: (args, input, cwd, env) => { calls.push({ args, input, cwd, env }); write(); return 0; } });
    expect(go("evening")).toEqual({ code: 1, line: "evening: no handoff written this run" });
    expect(go("evening", () => {
      writeFileSync(join(home, ".peep", "handoff.md"), HANDOFF.replace(/^Owed:.*\n/m, ""));
      writeFileSync(join(home, "Runs", "2026-12-21 2130 evening handoff.md"), NOTE);
    })).toEqual({ code: 1, line: "evening: missing handoff: Owed" });
    expect(go("evening", () => writeFileSync(join(home, ".peep", "handoff.md"), HANDOFF)).line).toContain("runs note: final ## Handoff"); // yesterday's note does not count
    expect(go("evening", () => {
      writeFileSync(join(home, ".peep", "handoff.md"), HANDOFF);
      writeFileSync(join(home, "Runs", "2026-12-21 2131 evening handoff.md"), NOTE);
    }).code).toBe(0);
    expect(go("morning").code).toBe(0);
    for (const c of calls) {
      expect(c.args).toEqual(["-p", "--permission-mode", "auto"]);
      expect(c.cwd).toBe(home);
      expect(c.env).toEqual({ PEEP_HUB_JSON: join(home, ".peep", "hub.json") }); // else the machine's own value names another hub
    }
    expect(calls[0].input).toMatch(/^\/peep:packup\n/);
    expect(calls[0].input).toContain("Runs/2026-12-21 2130 evening handoff.md");
    expect(calls.at(-1).input).toMatch(/^\/peep:hub go-all\n/);
  });
});
