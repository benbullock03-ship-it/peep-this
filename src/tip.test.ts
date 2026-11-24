import { describe, expect, it } from "vitest";
import { STATES } from "./model";
import { EARNED_ACCESSORIES } from "./identity";
import { tipFor, UNLOCK_TEXT, unlockFor } from "./tip";

describe("tipFor", () => {
  const s = { tip: "crowded" as const, alive: true };

  it("shows only while idle or done", () => {
    const shown = STATES.filter((st) => tipFor(s, st, false) !== null);
    expect(shown).toEqual(["idle", "success"]);
  });

  it("gives way to a nudge, a dismissal and an ended session", () => {
    expect(tipFor(s, "idle", true)).toBeNull();
    expect(tipFor(s, "idle", false, "crowded")).toBeNull();
    expect(tipFor(s, "idle", false, "helper")).toBe("crowded");
    expect(tipFor({ ...s, alive: false }, "idle", false)).toBeNull();
    expect(tipFor({ alive: true }, "idle", false)).toBeNull();
  });
});

describe("unlockFor", () => {
  const s = { unlock: "packed", alive: true };

  it("has a bubble for every earned accessory", () => {
    for (const a of EARNED_ACCESSORIES) expect(UNLOCK_TEXT[a]).toBeTruthy();
  });

  it("shows like a tip: idle or done, after a nudge, until waved off", () => {
    expect(STATES.filter((st) => unlockFor(s, st, false) !== null)).toEqual(["idle", "success"]);
    expect(unlockFor(s, "idle", true)).toBeNull();
    expect(unlockFor(s, "idle", false, "packed")).toBeNull();
    expect(unlockFor({ ...s, alive: false }, "idle", false)).toBeNull();
    expect(unlockFor({ ...s, unlock: "crown" }, "idle", false)).toBeNull();
  });
});
