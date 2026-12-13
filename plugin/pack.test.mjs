import fs from "node:fs";
import { expect, test } from "vitest";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const hub = read("./skills/hub/SKILL.md");
const brief = read("./skills/bigpeep/references/brief.md");

test("agents write their report to a file before handing back (AV-164)", () => {
  expect(hub).toContain("<home>/Runs/agents/<repo>.md");
  expect(hub).toMatch(/hand-back never arrived is read from/);
  expect(brief).toContain(".peep/reports/<ticket id>.md");
  expect(read("./skills/bigpeep/SKILL.md")).toContain(".peep/reports/<id>.md");
  expect(read("../.gitignore")).toContain(".peep/reports/");
});
