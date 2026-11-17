// Goose concepts: files grouped into the 8 to 12 things a person or agent thinks in, named in .peep/graph/concepts.json
// (written once per graphify build by the model, per SKILL.md), else a deterministic folder split.
import fs from "node:fs";
import path from "node:path";
import { layoutAreas } from "./map.mjs";

const BIG = 15;
const SKIP = new Set(["node_modules", "target", ".git", "dist", ".peep", "graphify-out", "build", "coverage"]);
const norm = (p) => p.replace(/\\/g, "/");
const dirOf = (f) => (f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "");

// Each area as one concept, split by sub-folder while a group holds more than about 15 files.
export function fallbackConcepts(map, areas) {
  const order = [...areas.map((a) => a.name), "other"];
  const out = [];
  const split = (files, dir, name) => {
    const groups = new Map();
    for (const f of files) {
      const rest = dir ? f.slice(dir.length + 1) : f;
      const seg = rest.includes("/") ? rest.split("/")[0] : "";
      groups.set(seg, [...(groups.get(seg) || []), f]);
    }
    for (const [seg, list] of groups) {
      const sub = seg ? (dir ? dir + "/" + seg : seg) : dir;
      if (seg && list.length > BIG && list.some((f) => dirOf(f) !== sub)) split(list, sub, sub);
      else out.push({ name: seg ? sub : name, purpose: `Files in ${(seg ? sub : dir) || "the repo root"}/.`, paths: [seg ? sub + "/" : dir ? dir + "/" : ""] });
    }
  };
  for (const a of order) {
    const files = map.nodes.filter((n) => n.area === a).map((n) => n.id);
    if (!files.length) continue;
    const prefix = areas.find((x) => x.name === a)?.prefixes;
    if (files.length <= BIG || !prefix || prefix.length !== 1) {
      out.push({ name: a, purpose: prefix ? `Files under ${prefix.join(", ")}.` : "Files outside every setup area.", paths: prefix || files });
      continue;
    }
    let dir = files.map(dirOf).reduce((x, y) => { while (x && y !== x && !y.startsWith(x + "/")) x = dirOf(x); return x; });
    split(files, dir, a);
  }
  return out;
}

// A concept path is a file, a folder ending in "/", or a stem ending in "*" (no deeper folders); the longest wins.
function matcher(defs) {
  const rules = defs.flatMap((d) => (d.paths || []).map((p) => [norm(p), d.name])).sort((x, y) => y[0].replace("*", "").length - x[0].replace("*", "").length);
  const hit = (p, f) => p.endsWith("*") ? f.startsWith(p.slice(0, -1)) && !f.slice(p.length - 1).includes("/") : p === "" || p.endsWith("/") ? f.startsWith(p) : f === p || f.startsWith(p + "/");
  return (f, community) => (rules.find(([p]) => hit(p, f)) || [])[1]
    || (community != null && defs.find((d) => (d.communities || []).includes(community))?.name) || "other";
}

export function readConcepts(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, ".peep", "graph", "concepts.json"), "utf8")); } catch { return null; }
}

// "named" when concepts.json fits this engine's build, "stale" after a newer graphify build, "fallback" without it.
export function namingState(saved, graphify) {
  if (!saved?.concepts?.length) return "fallback";
  if (graphify?.built_at_commit && saved.built_at_commit !== graphify.built_at_commit) return "stale";
  return "named";
}

function findSkills(root, dir = root, out = [], depth = 0) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    if (!e.isDirectory() || SKIP.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (path.basename(dir) === "skills" && fs.existsSync(path.join(full, "SKILL.md"))) out.push(norm(path.relative(root, path.join(full, "SKILL.md"))));
    else if (depth < 4) findSkills(root, full, out, depth + 1);
  }
  return out;
}

// Entry points by file: Tauri commands, loopback routes, and each skill's SKILL.md as /<plugin>:<skill>.
export function entryPoints(root, sources) {
  const out = new Map();
  const add = (f, e) => out.set(f, [...(out.get(f) || []), e]);
  for (const [f, src] of sources) {
    if (!f.endsWith(".rs")) continue;
    for (const m of src.matchAll(/#\[tauri::command[^\]]*\]\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+(\w+)/g)) add(f, "command " + m[1]);
    for (const m of src.matchAll(/\bpath\s*==\s*"(\/[a-z][\w/-]*)"/g)) add(f, "route " + m[1]);
    for (const m of src.matchAll(/\bpath\.strip_prefix\(\s*"(\/[a-z][\w/-]*)"\s*\)/g)) add(f, "route " + m[1] + "*");
  }
  for (const s of findSkills(root)) {
    const name = s.split("/").slice(-2)[0];
    let plugin = "";
    try { plugin = JSON.parse(fs.readFileSync(path.join(root, s, "..", "..", "..", ".claude-plugin", "plugin.json"), "utf8")).name || ""; } catch { /* bare skill */ }
    add(s, `skill /${plugin ? plugin + ":" : ""}${name}`);
  }
  return out;
}

// Concepts with their card fields, concept links (extracted only) and guessed links (only behind the toggle).
export function conceptMap(map, defs, entries = new Map()) {
  const of = matcher(defs);
  const at = new Map(map.nodes.map((n) => [n.id, of(n.id, n.community)]));
  const names = [...defs.map((d) => d.name), "other"].filter((n, i, a) => a.indexOf(n) === i && [...at.values()].includes(n));
  const degree = new Map();
  for (const [a, b] of map.edges) { degree.set(a, (degree.get(a) || 0) + 1); degree.set(b, (degree.get(b) || 0) + 1); }
  const pairs = (list) => {
    const w = new Map();
    for (const [a, b] of list) { const x = at.get(a), y = at.get(b); if (x && y && x !== y) w.set(x + "\t" + y, (w.get(x + "\t" + y) || 0) + 1); }
    return w;
  };
  const linkW = pairs(map.edges);
  const links = [...linkW.keys()].map((k) => k.split("\t"));
  const guesses = [...pairs(map.guesses || []).keys()].filter((k) => !linkW.has(k)).map((k) => k.split("\t"));
  // Strongest = used by the most distinct files; `file` is where the name lives (out) or its first caller (in).
  const named = (c, dir) => {
    const w = new Map();
    for (const [f, t, name] of map.calls || []) {
      const [mine, other, file] = dir === "out" ? [f, t, t] : [t, f, f];
      if (at.get(mine) !== c || !at.get(other) || at.get(other) === c) continue;
      const k = at.get(other) + "\t" + name;
      const e = w.get(k) || { concept: at.get(other), name, file, users: new Set() };
      e.users.add(f);
      w.set(k, e);
    }
    return [...w.values()].map(({ users, ...e }) => ({ ...e, n: users.size }))
      .sort((x, y) => y.n - x.n || x.name.localeCompare(y.name)).slice(0, 8);
  };
  const concepts = names.map((id) => {
    const def = defs.find((d) => d.name === id) || {};
    const files = map.nodes.filter((n) => at.get(n.id) === id).map((n) => n.id);
    const ent = [...entries].filter(([f]) => of(f) === id).flatMap(([, e]) => e);
    return {
      id, purpose: def.purpose || "Files outside every named concept.", files,
      key: [...files].sort((x, y) => (degree.get(y) || 0) - (degree.get(x) || 0) || x.localeCompare(y)).slice(0, 3),
      entries: ent, needs: links.filter((l) => l[0] === id).map((l) => l[1]), usedBy: links.filter((l) => l[1] === id).map((l) => l[0]),
      callsOut: named(id, "out"), callsIn: named(id, "in"),
    };
  });
  return { concepts, links, guesses, weight: Object.fromEntries(linkW), of: (f) => at.get(f) || of(f) };
}

// Columns for a dense concept graph: keep the heaviest links that leave it acyclic, then needers left of what they need.
export function layoutConcepts(order, links, weight = {}) {
  const kept = [];
  const reach = (from, to) => {
    const seen = new Set([from]), stack = [from];
    while (stack.length) { const x = stack.pop(); if (x === to) return true; for (const [a, b] of kept) if (a === x && !seen.has(b)) { seen.add(b); stack.push(b); } }
    return false;
  };
  for (const [a, b] of [...links].sort((x, y) => (weight[y.join("\t")] || 0) - (weight[x.join("\t")] || 0))) if (!reach(b, a)) kept.push([a, b]);
  return layoutAreas(order, kept);
}

// What the model reads before naming: graphify communities (or the fallback groups) with their files and top labels.
export function communitySummary(json, root, map, areas) {
  if (!json) return fallbackConcepts(map, areas).map((d) => ({ group: d.name, files: map.nodes.filter((n) => matcher([d])(n.id) === d.name).map((n) => n.id) }));
  const by = new Map();
  for (const n of json.nodes || []) {
    if (n.community == null || !n.source_file) continue;
    const c = by.get(n.community) || { community: n.community, size: 0, files: new Map(), labels: [] };
    const f = norm(path.relative(root, path.resolve(root, n.source_file)));
    c.size++; c.files.set(f, (c.files.get(f) || 0) + 1);
    if (c.labels.length < 6 && n.file_type === "code") c.labels.push(n.label);
    by.set(n.community, c);
  }
  return [...by.values()].sort((a, b) => a.community - b.community).map((c) => ({ ...c, files: [...c.files].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([f]) => f) }));
}

const list = (xs, none = "none") => (xs.length ? xs.join(", ") : none);

// The agent's digest: every concept with its card fields, files and named links.
export function mapMarkdown({ repo, date, commit, engine, naming, concepts, guesses, offer }) {
  const out = [
    `# Code map: ${repo}`, "",
    `Written by /peep:goose on ${date} at ${commit || "no commit"} from ${engine}; concepts ${naming === "fallback" ? "are folder groups (no `concepts.json` yet)" : "and names come from `.peep/graph/concepts.json` (edit it to rename)"}.`,
    "Links are real calls, imports and Tauri invoke/emit pairs; `from -> to` means from needs to." + (engine === "graphify" ? " For detail: `graphify query \"<question>\"`, `graphify explain \"<name>\"`." : ""),
  ];
  if (offer) out.push("", offer);
  for (const c of concepts) {
    out.push("", `## ${c.id}`, "", c.purpose, "",
      `- Key files: ${list(c.key)}`,
      `- Entry points: ${list(c.entries)}`,
      `- Needs (${c.needs.length}): ${list(c.needs)}`,
      `- Used by (${c.usedBy.length}): ${list(c.usedBy)}`,
      `- Calls out: ${list(c.callsOut.map((x) => `${x.name} -> ${x.concept} (${x.file})`))}`,
      `- Called from: ${list(c.callsIn.map((x) => `${x.concept} (${x.file}${x.n > 1 ? ` +${x.n - 1}` : ""}) -> ${x.name}`))}`,
      `- Files (${c.files.length}): ${list(c.files)}`);
  }
  if (guesses.length) out.push("", "## Guessed links (not drawn)", "", ...guesses.map(([a, b]) => `- ${a} -> ${b}`));
  return out.join("\n") + "\n";
}
