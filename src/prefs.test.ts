import { describe, expect, it } from "vitest";
import { addWidth, PACK_SKILLS, radioStep, removeWidth, savedAt, toggleOff } from "./prefs";

describe("PACK_SKILLS", () => {
  it("lists every floppy but Walk, in sheet order", () => {
    const ids = PACK_SKILLS.map((s) => s.skill);
    expect(ids).not.toContain("walk");
    expect(ids.slice(0, 6)).toEqual(["ducks", "qt", "ticket", "shoot", "packup", "coderot"]);
    expect(PACK_SKILLS.find((s) => s.skill === "tweet")?.name).toBe("Tweet Tweet");
  });
});

describe("toggleOff", () => {
  it("adds and removes a skill, keeping sheet order", () => {
    expect(toggleOff([], "goose")).toEqual(["goose"]);
    expect(toggleOff(["goose"], "ducks")).toEqual(["ducks", "goose"]);
    expect(toggleOff(["ducks", "goose"], "ducks")).toEqual(["goose"]);
  });
});

describe("widths", () => {
  it("adds a width in range, sorted, unique, at most 5", () => {
    expect(addWidth([375, 1280], "768")).toEqual([375, 768, 1280]);
    expect(addWidth([375], "319")).toBeNull();
    expect(addWidth([375], "3841")).toBeNull();
    expect(addWidth([375], "375")).toBeNull();
    expect(addWidth([375], "wide")).toBeNull();
    expect(addWidth([375], "")).toBeNull();
    expect(addWidth([320, 375, 768, 1024, 1280], "1440")).toBeNull();
  });

  it("never removes the last width", () => {
    expect(removeWidth([375, 1280], 375)).toEqual([1280]);
    expect(removeWidth([1280], 1280)).toBeNull();
  });
});

describe("savedAt", () => {
  it("is the local time as HH:MM", () => {
    expect(savedAt(new Date(2026, 10, 24, 9, 5))).toBe("saved 09:05");
  });
});

describe("radioStep", () => {
  it("wraps along a row and jumps with Home and End", () => {
    expect(radioStep("ArrowRight", 2, 3)).toBe(0);
    expect(radioStep("ArrowUp", 0, 3)).toBe(2);
    expect(radioStep("End", 0, 6)).toBe(5);
    expect(radioStep("Enter", 0, 6)).toBeNull();
  });

  it("moves a row with Up and Down in a grid, stopping at the edges", () => {
    expect(radioStep("ArrowDown", 1, 21, 7)).toBe(8);
    expect(radioStep("ArrowUp", 1, 21, 7)).toBe(1);
    expect(radioStep("ArrowDown", 15, 21, 7)).toBe(15);
    expect(radioStep("ArrowLeft", 0, 21, 7)).toBe(20);
  });
});
