import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkHandoff, morningPrompt } from "./handoff.mjs";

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
    mkdirSync(join(home, ".peep", "runs"), { recursive: true });
    mkdirSync(join(home, "Runs"));
    writeFileSync(join(home, ".peep", "handoff.md"), HANDOFF);
    writeFileSync(join(home, "Now.md"), "# Now\n");
    writeFileSync(join(home, ".peep", "runs", "2026-12-21 2200 summary.md"), "# Hub run\n");
    writeFileSync(join(home, "Runs", "2026-12-21 2210 evening.md"), NOTE);
    writeFileSync(join(home, "Runs", "2026-12-21 2300 other.md"), "# no handoff\n");
    const p = morningPrompt(home, join(home, "Runs"));
    expect(p).toMatch(/^\/peep:hub go-all\n/);
    for (const f of [".peep/handoff.md", "Now.md", "2200 summary.md", "2210 evening.md"]) expect(p).toContain(f);
    expect(p).not.toContain("2300 other");
    expect(p).toContain("never --resume");
  });
});
