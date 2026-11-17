import { expect, test } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { areaLinks, buildImportMap, callersOf, fromGraphify, layoutAreas, liveSessions, openTweets, parseAreas, parsePatterns, peepLook, readLooks, renderPage, run, tauriLinks } from "./map.mjs";
import { conceptMap, fallbackConcepts, namingState } from "./concepts.mjs";
import { run as runReport } from "./report.mjs";

test("area links fold file imports; layout puts needers left of what they need, cycles bounded", () => {
  const map = { nodes: [{ id: "a1", area: "ui" }, { id: "a2", area: "ui" }, { id: "b", area: "core" }, { id: "c", area: "io" }], edges: [["a1", "b"], ["a2", "b"], ["a1", "a2"], ["b", "c"]] };
  expect(areaLinks(map)).toEqual([["ui", "core"], ["core", "io"]]);
  expect(layoutAreas(["ui", "core", "io", "lone"], areaLinks(map))).toEqual({ ui: [0, 0], core: [1, 0], io: [2, 0], lone: [0, 1] });
  const cyc = layoutAreas(["x", "y"], [["x", "y"], ["y", "x"]]);
  expect(Math.max(cyc.x[0], cyc.y[0])).toBeLessThan(2);
});

test("only open tweets reach the graph page", () => {
  const board = "# Tweets\r\n\r\n## 1 · AV-1 · answered\r\nfrom: AV-1\r\nfiles: a\r\n\r\n## 2 · - · open\r\nfrom: ducks\r\nfiles: src/, docs/x.md\r\nask: who is in src?\r\n";
  expect(openTweets(board)).toEqual([{ from: "ducks", ask: "who is in src?", files: ["src/", "docs/x.md"] }]);
  const html = renderPage({ map: { nodes: [{ id: "src/a.ts", area: "frontend" }], edges: [] }, areas: [{ name: "frontend", prefixes: ["src/"] }], sessions: [], peepJs: "", title: "t", tweets: openTweets(board) });
  expect(html).toContain("Peep This · graph");
  expect(html).toContain("who is in src?");
});

test("import map links ts and rust files and finds callers", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "goose-"));
  const put = (f, s) => {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), s);
  };
  put("src/a.ts", 'import { b } from "./b";\n');
  put("src/b.ts", "export const b = 1;\n");
  put("rs/src/lib.rs", "mod state;\nmod mood;\n");
  put("rs/src/state.rs", "pub struct S;\n");
  put("rs/src/mood.rs", "use crate::state::S;\nuse crate::{state};\n");
  const areas = parseAreas("---\narea.web: src/\narea.core: rs/\n---\n");
  const map = buildImportMap(root, areas);
  expect(map.nodes.find((n) => n.id === "src/a.ts").area).toBe("web");
  expect(callersOf(map, "src/b.ts")).toEqual(["src/a.ts"]);
  expect(callersOf(map, "rs/src/state.rs").sort()).toEqual(["rs/src/lib.rs", "rs/src/mood.rs"]);
  fs.rmSync(root, { recursive: true, force: true });
});

test("a session's peep sits on the areas its recent edits fall in", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "goose-"));
  const root = path.join(tmp, "repo w");
  const sessions = path.join(tmp, "sessions");
  const projects = path.join(tmp, "projects");
  fs.mkdirSync(root);
  fs.mkdirSync(sessions);
  const now = Date.parse("2026-11-16T10:00:00Z");
  const edit = (min, name, file_path) => JSON.stringify({
    type: "assistant", timestamp: new Date(now - min * 60000).toISOString(),
    message: { content: [{ type: "tool_use", name, input: { file_path } }] },
  });
  const session = (pid, sessionId, lines) => {
    fs.writeFileSync(path.join(sessions, pid + ".json"), JSON.stringify({ pid, sessionId, cwd: root, name: "s" + pid, status: "busy" }));
    const dir = path.join(projects, root.replace(/[^A-Za-z0-9]/g, "-"));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, sessionId + ".jsonl"), lines.join("\n") + "\n");
  };
  session(1, "a", [
    edit(90, "Edit", path.join(root, "plugin", "old.mjs")),
    edit(5, "Edit", path.join(root, "src-tauri", "src", "state.rs")),
    edit(2, "Write", "src/new.ts"),
    edit(1, "Read", path.join(root, "docs", "spec.md")),
    edit(1, "Edit", path.join(tmp, "elsewhere.ts")),
  ]);
  session(2, "b", [edit(90, "Edit", path.join(root, "src", "a.ts"))]);
  const areas = parseAreas("---\narea.backend: src-tauri/\narea.frontend: src/\narea.plugin: plugin/\n---\n");
  const got = Object.fromEntries(liveSessions(root, areas, sessions, projects, now).map((s) => [s.name, s.areas]));
  expect(got).toEqual({ s1: ["backend", "frontend"], s2: [] });
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("--graphify folds a graphify graph.json to file edges and writes the page", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "goose-"));
  fs.mkdirSync(path.join(root, ".peep"));
  fs.writeFileSync(path.join(root, ".peep", "setup.md"), "---\narea.backend: src-tauri/\narea.frontend: src/\n---\n");
  // Shape copied from a real graphify 0.9.66 graph.json (node_link_data, source_file repo-relative).
  const node = (id, source_file) => ({ id, label: id, file_type: "code", community: 0, source_file, source_location: "L1" });
  const link = (source, target) => ({ source, target, relation: "calls", confidence: "EXTRACTED", source_file: "x", weight: 1 });
  const graph = {
    directed: false, multigraph: false, graph: {}, hyperedges: [],
    nodes: [
      node("state_apply", "src-tauri/src/state.rs"),
      node("state_enter", "src-tauri/src/state.rs"),
      node("store_save", "src-tauri/src/store.rs"),
      node("main_render", "src/main.ts"),
      node("lonely", "src/lonely.ts"),
      { id: "concept", label: "concept" },
    ],
    links: [
      link("store_save", "state_apply"),
      link("state_apply", "state_enter"),
      link("main_render", "store_save"),
      link("concept", "state_apply"),
    ],
  };
  const gpath = path.join(root, "graph.json");
  fs.writeFileSync(gpath, JSON.stringify(graph));

  const res = run(root, { graphify: gpath, sessionsDir: path.join(root, "none") });
  const map = JSON.parse(fs.readFileSync(path.join(res.outDir, "graph.json"), "utf8"));

  // main.ts -> store.rs has no import behind it, so it is a guess, not a link.
  expect(res).toMatchObject({ source: "graphify", files: 4, edges: 1, sessions: 0 });
  expect(callersOf(map, "src-tauri/src/state.rs")).toEqual(["src-tauri/src/store.rs"]);
  expect(map.guesses).toEqual([["src/main.ts", "src-tauri/src/store.rs"]]);
  expect(map.nodes.find((n) => n.id === "src/lonely.ts").area).toBe("frontend");
  expect(fs.readFileSync(path.join(res.outDir, "index.html"), "utf8")).toContain("src-tauri/src/state.rs");
  fs.rmSync(root, { recursive: true, force: true });
});

test("parsePatterns reads the six pattern rows with lesson and ELI5", () => {
  const md = fs.readFileSync(new URL("../../../references/patterns.md", import.meta.url), "utf8");
  const patterns = parsePatterns(md);
  expect(Object.keys(patterns)).toHaveLength(6);
  expect(patterns["god-file"].eli5).toBeTruthy();
  for (const p of Object.values(patterns)) expect(p.why.split(". ").length).toBeGreaterThanOrEqual(2);
});

test("peepLook matches the widget's hashed identity and honours its look overrides", () => {
  expect(peepLook("F:\\Projects\\agentview widget")).toEqual({ color: "blue", accessory: "none" });
  expect(peepLook("/home/dev/app/")).toEqual({ color: "yellow", accessory: "shades" });
  const looks = { "62cc5ae9": { color: "pink", accessory: "supporter" } };
  expect(peepLook("C:/Users/Dev/Projects/AgentView", looks)).toEqual({ color: "pink", accessory: "supporter" });
  expect(peepLook("C:/Users/Dev/Projects/AgentView", { "62cc5ae9": { color: "red", accessory: "../x" } })).toEqual({ color: "yellow", accessory: "beanie" });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "looks-")), "settings.json");
  fs.writeFileSync(file, JSON.stringify({ alertSound: true, peepLooks: looks }));
  expect(readLooks(file)).toEqual(looks);
  expect(readLooks(file + ".missing")).toEqual({});
});

function tmpRepo(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "goose-c-"));
  for (const [f, s] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), s);
  }
  return root;
}

test("invoke links to the #[tauri::command] fn and listen to its emitter, named", () => {
  const sources = new Map([
    ["src/main.ts", 'await invoke<Snap | null>("get_snapshot");\nlisten<Snap>("sessions", f);\ninvoke("missing");\n'],
    ["rs/src/lib.rs", '#[tauri::command]\nfn get_snapshot() {}\nfn x(app: AppHandle) { app.emit("sessions", 1); }\n'],
    ["rs/src/window.rs", 'app.emit_to(LABEL, "sessions", 2);\n'],
    ["tools/x.test.mjs", 'const fixture = \'invoke("get_snapshot")\';\n'],
  ]);
  expect(tauriLinks(sources).sort()).toEqual([["src/main.ts", "rs/src/lib.rs", "get_snapshot"], ["src/main.ts", "rs/src/lib.rs", "sessions"], ["src/main.ts", "rs/src/window.rs", "sessions"]]);
  const map = buildImportMap("/none", parseAreas("area.web: src/\narea.core: rs/\n---\n"), sources);
  expect(callersOf(map, "rs/src/lib.rs")).toEqual(["src/main.ts"]);
  expect(map.calls).toContainEqual(["src/main.ts", "rs/src/lib.rs", "get_snapshot"]);
});

test("built-in concepts split an area over 15 files by sub-folder", () => {
  const nodes = [...Array.from({ length: 12 }, (_, i) => `be/src/f${i}.rs`), ...Array.from({ length: 6 }, (_, i) => `be/src/ingest/i${i}.rs`), "web/a.ts"];
  const areas = [{ name: "backend", prefixes: ["be/"] }, { name: "web", prefixes: ["web/"] }];
  const map = { nodes: nodes.map((id) => ({ id, area: id.startsWith("be/") ? "backend" : "web" })), edges: [["be/src/ingest/i0.rs", "be/src/f0.rs"]] };
  const defs = fallbackConcepts(map, areas);
  expect(defs.map((d) => d.name)).toEqual(["backend", "be/src/ingest", "web"]);
  const cm = conceptMap(map, defs);
  expect(cm.concepts.find((c) => c.id === "be/src/ingest").files).toHaveLength(6);
  expect(cm.links).toEqual([["be/src/ingest", "backend"]]);
});

test("concepts group graphify communities; guesses stay behind the toggle", () => {
  const node = (id, f, community) => ({ id, label: id + "()", file_type: "code", source_file: f, community });
  const link = (source, target, confidence = "EXTRACTED", relation = "calls") => ({ source, target, relation, confidence });
  const graph = {
    built_at_commit: "abc",
    nodes: [node("apply", "rs/state.rs", 1), node("save", "rs/store.rs", 1), node("decide", "rs/approve.rs", 2), node("t", "src/shelf.ts", 3), node("nudge", "src/hooks.ts", 3)],
    links: [link("save", "apply"), link("decide", "apply"), link("nudge", "t"), link("decide", "save", "INFERRED", "indirect_call")],
  };
  const map = fromGraphify(graph, "/none", [], { nodes: [], edges: [], calls: [] });
  expect(map.nodes.find((n) => n.id === "rs/approve.rs").community).toBe(2);
  expect(map.guesses).toContainEqual(["src/hooks.ts", "src/shelf.ts"]);
  const defs = [{ name: "State engine", purpose: "p", communities: [1] }, { name: "Approvals", paths: ["rs/approve.rs"] }, { name: "Rows", communities: [3] }];
  const cm = conceptMap(map, defs);
  expect(cm.concepts.map((c) => [c.id, c.files.length])).toEqual([["State engine", 2], ["Approvals", 1], ["Rows", 2]]);
  expect(cm.links).toEqual([["Approvals", "State engine"]]);
  expect(cm.concepts[1].callsOut).toEqual([{ concept: "State engine", name: "apply", file: "rs/state.rs", n: 1 }]);
  expect(namingState({ built_at_commit: "abc", concepts: defs }, graph)).toBe("named");
  expect(namingState({ built_at_commit: "old", concepts: defs }, graph)).toBe("stale");
  expect(namingState(null, graph)).toBe("fallback");
});

test("map.md and the page carry each concept's card, files and the offer line without graphify", () => {
  const root = tmpRepo({
    ".peep/setup.md": "area.web: src/\narea.core: rs/\n---\n",
    ".peep/graph/concepts.json": JSON.stringify({ concepts: [{ name: "Rows", purpose: "Session rows.", paths: ["src/"] }, { name: "Approvals", purpose: "Permission decisions.", paths: ["rs/"] }] }),
    "src/main.ts": 'invoke("decide_approval");\n',
    "rs/src/lib.rs": "mod approve;\n",
    "rs/src/approve.rs": "#[tauri::command]\npub fn decide_approval() {}\n",
  });
  const none = path.join(root, "none");
  const out = runReport("map", root, { sessionsDir: none, projectsDir: none });
  expect(out).toMatchObject({ concepts: 2, links: 1, naming: "named" });
  const md = fs.readFileSync(path.join(root, ".peep", "graph", "map.md"), "utf8");
  expect(md).toContain("## Approvals\n\nPermission decisions.");
  expect(md).toContain("- Entry points: command decide_approval");
  expect(md).toContain("- Needs (1): Approvals");
  expect(md).toContain("rs/src/approve.rs");
  expect(md).toContain("install graphify");
  const html = fs.readFileSync(path.join(root, ".peep", "graph", "map.html"), "utf8");
  const d = JSON.parse(html.match(/<script type="application\/json" id="report">(.*?)<\/script>/s)[1]);
  expect(d.areas.find((a) => a.id === "Approvals").fileList).toEqual(["rs/src/approve.rs", "rs/src/lib.rs"]);
  expect(d.offer).toContain("graphify");
  expect(html).toContain("show-guesses");
  fs.rmSync(root, { recursive: true, force: true });
});
