import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { monthSpend, readHawk, staleView, timerView } from "./hawk.mjs";
import { hawkPanel } from "./page.mjs";

const NOW = new Date("2026-12-21T10:00:00Z");

describe("hawk panel", () => {
  it("counts each site and keeps the five most-behind stale sources", () => {
    const sources = [3, 40, 9, 1, 12, 7].map((lag, i) => ({ site: "datamap.uk", name: `S${i}`, status: "stale", lag_days: lag }));
    sources.push({ site: "pollmap.uk", name: "H", status: "held", lag_days: 99 });
    const v = staleView({ today: "2026-12-21", summary: { "pollmap.uk": { fresh: 15, stale: 8, "no-probe": 5 } }, sources });
    expect(v.sites).toEqual([{ site: "pollmap.uk", fresh: 15, stale: 8, noProbe: 5 }]);
    expect(v.worst.map((w) => w.lag)).toEqual([40, 12, 9, 7, 3]);
  });

  it("keeps hawk timers only, with never for a timer that has not run", () => {
    const t = timerView(JSON.stringify([
      { unit: "launchpadlib-cache-clean.timer", next: 1, last: 1 },
      { unit: "hawk-pollmap-nightly.timer", next: 1797910200000000, last: 0 },
    ]));
    expect(t).toEqual([{ unit: "pollmap-nightly", next: "2026-12-22T03:30:00.000Z", last: "" }]);
  });

  it("sums this month's calls and skips alert rows and other months", () => {
    const log = [
      { month: "2026-12", model: "claude-haiku-5-5", cost_usd: 1.5 },
      { month: "2026-12", event: "alert", level: 60 },
      { month: "2026-11", model: "claude-haiku-5-5", cost_usd: 9 },
      { month: "2026-12", model: "claude-sonnet-5-5", cost_usd: 2.25 },
    ].map((r) => JSON.stringify(r)).join("\n");
    expect(monthSpend(log, NOW)).toBe(3.75);
  });

  it("reads a Hawk folder without network and says when the server does not answer", () => {
    const home = mkdtempSync(join(tmpdir(), "peep-hawk-"));
    mkdirSync(join(home, "logs"));
    writeFileSync(join(home, "logs", "stale.json"), JSON.stringify({ today: "2026-12-21", summary: { "siambr.cymru": { fresh: 3 } }, sources: [] }));
    const h = readHawk(home, null, NOW, { refresh: false });
    expect(h.stale.sites[0].fresh).toBe(3);
    expect(h.timers).toBeNull();
    expect(h.spend).toEqual({ usd: 0, cap: 80 });
    const html = hawkPanel(h);
    expect(html).toContain("Server not answering");
    expect(html).toContain("$0.00</b> of $80");
  });
});
