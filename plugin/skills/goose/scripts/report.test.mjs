import { expect, test } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fixPrompt, rankCandidates, run, sliceOf, strength } from "./report.mjs";

const data = (html) => JSON.parse(html.match(/<script type="application\/json" id="report">(.*?)<\/script>/s)[1]);

function repo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "goose-report-"));
  const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };
  put(".peep/setup.md", "area.ui: src/ui/\narea.core: src/core/\n---\n");
  put("src/ui/a.ts", 'import { b } from "../core/b";\n');
  put("src/core/b.ts", "export const b = 1;\n");
  return root;
}

test("map writes graph.json and a page with areas, links and no network", () => {
  const root = repo();
  const none = path.join(root, "none");
  const out = run("map", root, { sessionsDir: none, projectsDir: none });
  expect(out.kind).toBe("map");
  const html = fs.readFileSync(path.join(root, ".peep", "graph", "map.html"), "utf8");
  const d = data(html);
  expect(d.areas.map((a) => a.id)).toEqual(["ui", "core"]);
  expect(d.edges).toEqual([["ui", "core"]]);
  expect(d.sessions).toEqual([]);
  expect(html).not.toMatch(/(src|href)="https?:/);
  expect(fs.existsSync(path.join(root, ".peep", "graph", "graph.json"))).toBe(true);
});

const card = (name, signals, extra = {}) => ({ name, signals, pattern: "god-file", files: ["src/ui/a.ts"], problem: "p", fix: "f", target: "t", hurts: "h", ...extra,
  benefits: { locality: "lo", leverage: "le", tests: "te" }, before: { nodes: ["a", "b"], edges: [[0, 1]] }, after: { nodes: ["ab"], edges: [], deep: 0 } });

test("health keeps candidates.json additive and turns its cards into recommendation cards", () => {
  const root = repo();
  const candidates = { top: 1, topWhy: "start here", commands: { build: "npm run build", test: "npm test" }, cards: [
    card("weak", { hot: true }), card("strong", { hot: true, concentrates: true, tests: true }, { adr: "0003: hold" }),
    card("mid", { hot: true, tests: true }), card("x4", { hot: true }), card("x5", { hot: true }), card("x6", { hot: true })] };
  const file = path.join(root, "h.json");
  fs.writeFileSync(file, JSON.stringify({ lead: "l", cards: [{ title: "Hot spots", clear: "none", rows: [] }], candidates }));
  const out = run("health", root, { dataFile: file });
  const g = path.join(root, ".peep", "graph");
  const saved = JSON.parse(fs.readFileSync(path.join(g, "candidates.json"), "utf8"));
  expect(saved.cards.map((c) => c.name)).toEqual(["strong", "mid", "weak", "x4", "x5"]);
  expect(saved.cards.map((c) => c.pattern)).toEqual(Array(5).fill("god-file"));
  expect(saved.cards[0]).toMatchObject({ badge: "Strong", problem: "p", fix: "f", hurts: "h" });
  expect(saved.top).toBe(0);
  expect(out.top).toBe("strong");
  const html = fs.readFileSync(path.join(g, "health.html"), "utf8");
  const d = data(html);
  expect(d.top).toEqual({ index: 0, why: "start here" });
  const [r] = d.recs;
  expect(r).toMatchObject({ badge: "Strong", hurts: "h", eli5: expect.any(String), source: expect.stringContaining("heuristic 3.2"), patternWhy: expect.any(String), adr: "0003: hold" });
  expect(r.benefits).toEqual({ locality: "lo", leverage: "le", tests: "te" });
  expect(r.prompt).toContain("kb/ui.md");
  expect(d.recs.map((x) => x.badge)).toEqual(["Strong", "Worth exploring", "Speculative", "Speculative", "Speculative"]);
  expect(html).not.toMatch(/(src|href)="https?:|cdn\.|@import|url\(https?:/);
});

test("strength follows the three signals", () => {
  expect(strength({ hot: true, concentrates: true, tests: true })).toBe("Strong");
  expect(strength({ concentrates: true, tests: true })).toBe("Worth exploring");
  expect(strength({ tests: true })).toBe("Speculative");
});

test("the fix prompt names the files, problem, target and checks, reads back, runs Question Time and offers the rejection line", () => {
  const p = fixPrompt({ name: "n", badge: "Strong", files: ["a.rs", "b.rs"], problem: "leaks", target: "one module", dont: "state.rs" }, { build: "B", test: "T" }, "kb/backend.md");
  expect(p).toContain("Files: a.rs, b.rs");
  expect(p).toContain("Problem: leaks");
  expect(p).toContain("Target shape: one module");
  expect(p).toContain("Leave alone: state.rs");
  expect(p).toContain("B, then T");
  expect(p).toMatch(/Do not edit anything yet\. Read those files and tell me/);
  expect(p).toContain("/peep:qt");
  expect(p.trim().split("\n").pop()).toBe("If we don't do it, add a `Considered, rejected: <why>` line to kb/backend.md.");
  expect(rankCandidates({ top: 9, cards: [{ badge: "Speculative" }] }).top).toBe(0);
});

test("topic slice keeps only the named areas and their links", () => {
  const full = { areas: [{ id: "a", col: 0, row: 0 }, { id: "b", col: 1, row: 0 }, { id: "c", col: 2, row: 0 }], edges: [["a", "b"], ["b", "c"]] };
  const s = sliceOf(full, ["a", "b"]);
  expect(s.edges).toEqual([["a", "b"]]);
  expect(s.note).toBe("2 of 3 concepts.");
});
