import { describe, expect, it } from "vitest";
import { driveFor, finishedOn, pipClasses, stepName } from "./drive";

const shoot = { skill: "shoot", steps: ["setup", "questions", "shots", "review", "asserts"], step: 2 };

describe("drive face", () => {
  it("shows one pip per step with the current one, and labels count and name", () => {
    const d = driveFor(shoot)!;
    expect(pipClasses(d)).toEqual(["done", "done", "now", "", ""]);
    expect([d.count, d.name, d.aria]).toEqual(["3/5", "shots", "Shoot, step 3 of 5: shots"]);
    expect(pipClasses(d, true)).toEqual(["done", "done", "done", "done", "done"]);
  });

  it("starts on step 1 and keeps an out-of-range index on the face", () => {
    expect(driveFor({ ...shoot, step: undefined })!.at).toBe(0);
    expect(driveFor({ ...shoot, step: 9 })!.at).toBe(4);
  });

  it("gives the light and no pips for no steps or one step, and nothing without a skill", () => {
    expect(driveFor({ skill: "tweet" })).toEqual({ pips: 0, at: 0, count: "", name: "", aria: "Tweet Tweet" });
    expect(driveFor({ skill: "ducks", steps: ["only"], step: 0 })!.pips).toBe(0);
    expect(driveFor({})).toBeNull();
  });

  it("cuts a name over 10 characters to 9 plus an ellipsis", () => {
    expect(stepName("screenshot")).toBe("screenshot");
    expect(stepName("screenshots")).toBe("screensho…");
  });

  it("holds the finish only for a normal stop on the last step", () => {
    const last = driveFor({ ...shoot, step: 4 });
    expect(finishedOn(last, "success")).toBe(true);
    expect(finishedOn(last, "error")).toBe(false);
    expect(finishedOn(driveFor(shoot), "success")).toBe(false);
    expect(finishedOn(driveFor({ skill: "tweet" }), "success")).toBe(false);
  });
});
