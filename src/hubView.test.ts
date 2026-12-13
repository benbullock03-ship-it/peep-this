import { describe, expect, it } from "vitest";
import { chickDetail, chickPose, hawkLine, hubGoCommand, needsYou, owedFlagged } from "./hubView";
import type { HubAgent, HubHawk } from "./model";

const agent = (state: string, lastCommit = ""): HubAgent => ({ repo: "Hawk", ticket: "HK-18", state, lastCommit });
const hawk = (extra: Partial<HubHawk> = {}): HubHawk => ({ lit: true, highs: 2, failed: false, lastRun: "2026-12-13T07:30:00Z", pushesToday: 1, page: "x", ...extra });

describe("hub view", () => {
  it("maps agent states to chick poses", () => {
    expect(["working", "done", "red", "needs you", "odd"].map(chickPose)).toEqual(["working", "done", "worried", "waving", "working"]);
  });

  it("finds the agents that need you", () => {
    expect(needsYou([agent("working"), agent("needs you")])).toHaveLength(1);
    expect(needsYou([])).toEqual([]);
  });

  it("flags owed items from the configured day count", () => {
    const o = { id: "S-1", title: "", repo: "r", anchor: "", age: 14 };
    expect(owedFlagged(o, 14)).toBe(true);
    expect(owedFlagged({ ...o, age: 13 }, 14)).toBe(false);
  });

  it("writes the Jump command and the chick detail", () => {
    expect(hubGoCommand("S-298")).toBe("/peep:hub go S-298");
    expect(chickDetail(agent("red", "abc1234"))).toBe("Hawk HK-18 · red · last commit abc1234");
    expect(chickDetail(agent("working"))).toContain("no commit yet");
  });

  it("words the Hawk flyout line", () => {
    const clock = () => "07:30";
    expect(hawkLine(hawk(), clock)).toBe("2 Highs, last run 07:30, 1 auto push today");
    expect(hawkLine(hawk({ highs: 1, pushesToday: 0 }), clock)).toBe("1 High, last run 07:30, 0 auto pushes today");
    expect(hawkLine(hawk({ failed: true, highs: 0 }), clock)).toBe("last run failed, 1 auto push today");
  });
});
