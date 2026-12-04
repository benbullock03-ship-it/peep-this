// Apply triage marks: node plugin/hub/triage.mjs <config.json> <id>=do|park|drop ...
// do: sets `triage: do`. park: status deferred with a reason. drop: status withdrawn, moved to the repo's archive/ if it has one.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { frontmatter, loadConfig } from "./hub.mjs";

const MARKS = ["do", "park", "drop"];

export function setFields(text, fields) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) throw new Error("no frontmatter");
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = m[1].split(/\r?\n/);
  for (const [k, v] of Object.entries(fields)) {
    const i = lines.findIndex((l) => l.startsWith(`${k}:`));
    if (i >= 0) lines[i] = `${k}: ${v}`; else lines.push(`${k}: ${v}`);
  }
  return `---${eol}${lines.join(eol)}${eol}---${text.slice(m[0].length)}`;
}

export function applyTriage(cfg, pairs, today = new Date().toISOString().slice(0, 10)) {
  const done = [];
  const bad = [];
  for (const pair of pairs) {
    const [id, mark] = pair.split("=");
    if (!MARKS.includes(mark)) { bad.push(`${pair}: mark must be do, park or drop`); continue; }
    let hit;
    for (const p of cfg.projects) {
      const folder = join(p.repo, p.tickets);
      const name = existsSync(folder) && readdirSync(folder).find((n) => n.endsWith(".md") && (frontmatter(readFileSync(join(folder, n), "utf8")).id || n.match(/^([A-Z]+-\d+|\d+)/)?.[1]) === id);
      if (name) { hit = { p, folder, name }; break; }
    }
    if (!hit) { bad.push(`${pair}: no ticket ${id} in the config`); continue; }
    const file = join(hit.folder, hit.name);
    const fields = { triage: mark };
    if (mark === "park") Object.assign(fields, { status: "deferred", reason: `Parked by the owner, ${today}` });
    if (mark === "drop") Object.assign(fields, { status: "withdrawn", reason: `Dropped by the owner, ${today}` });
    writeFileSync(file, setFields(readFileSync(file, "utf8"), fields));
    let at = file;
    const archive = join(hit.folder, "archive");
    if (mark === "drop" && existsSync(archive)) { at = join(archive, hit.name); renameSync(file, at); }
    done.push({ id, mark, repo: hit.p.name, file: at, indexCmd: hit.p.indexCmd ?? null });
  }
  return { done, bad };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [config, ...pairs] = process.argv.slice(2);
  if (!config || !pairs.length) { console.error("usage: node plugin/hub/triage.mjs <config.json> <id>=do|park|drop ..."); process.exit(2); }
  const { done, bad } = applyTriage(loadConfig(config), pairs);
  for (const d of done) console.log(`${d.repo} ${d.id}=${d.mark}${d.indexCmd ? ` (then: ${d.indexCmd})` : ""}`);
  for (const b of bad) console.error(`skipped ${b}`);
  process.exit(bad.length ? 1 : 0);
}
