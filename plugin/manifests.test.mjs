import fs from "node:fs";
import { expect, test } from "vitest";

const json = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));

test("the manifests parse and the private marketplace pins a 40-hex sha (AV-177)", () => {
  expect(json("../.claude-plugin/marketplace.json").plugins[0].source).toBe("./plugin");
  expect(json("./.claude-plugin/plugin.json").name).toBe("peep");
  const src = json("../private-marketplace/.claude-plugin/marketplace.json").plugins[0].source;
  expect(src.sha).toMatch(/^[0-9a-f]{40}$/);
  expect(src.url).toMatch(/^https:\/\//);
});

test("HARNESS-REVIEW.md names every hook and /goal", () => {
  const text = fs.readFileSync(new URL("../HARNESS-REVIEW.md", import.meta.url), "utf8");
  for (const k of ["push-guard", "stop-check", "session-start", "format-edit", "tweet-nudge", "/goal"]) expect(text).toContain(k);
});
