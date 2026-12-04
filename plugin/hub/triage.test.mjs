import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "./hub.mjs";
import { applyTriage, setFields } from "./triage.mjs";

describe("triage apply", () => {
  it("sets and replaces frontmatter fields", () => {
    expect(setFields("---\nid: A-1\nstatus: todo\n---\nbody\n", { triage: "do", status: "deferred" })).toBe(
      "---\nid: A-1\nstatus: deferred\ntriage: do\n---\nbody\n",
    );
  });

  it("marks do, park and drop, archives a drop, and rejects unknowns", () => {
    const root = mkdtempSync(join(tmpdir(), "peep-triage-"));
    mkdirSync(join(root, "r", "tickets", "archive"), { recursive: true });
    for (const n of [1, 2, 3]) writeFileSync(join(root, "r", "tickets", `A-${n}-x.md`), `---\nid: A-${n}\ntitle: T${n}\nstatus: todo\n---\n`);
    writeFileSync(join(root, "hub.json"), JSON.stringify({ projects: [{ name: "R", repo: "r", priority: 1, indexCmd: "npm run tickets" }] }));
    const { done, bad } = applyTriage(loadConfig(join(root, "hub.json")), ["A-1=do", "A-2=park", "A-3=drop", "A-9=do", "A-1=maybe"], "2026-12-04");
    const t = (f) => readFileSync(join(root, "r", "tickets", f), "utf8");
    expect(t("A-1-x.md")).toContain("triage: do");
    expect(t("A-2-x.md")).toMatch(/status: deferred\ntriage: park\nreason: Parked by the owner, 2026-12-04/);
    expect(existsSync(join(root, "r", "tickets", "A-3-x.md"))).toBe(false);
    expect(t("archive/A-3-x.md")).toContain("status: withdrawn");
    expect(done.map((d) => d.id)).toEqual(["A-1", "A-2", "A-3"]);
    expect(bad).toHaveLength(2);
  });
});
