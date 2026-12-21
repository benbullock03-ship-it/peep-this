#!/usr/bin/env node
// SessionStart (compact) hook: prints the ticket in hand and its INDEX line so the session picks up after compaction (AV-168).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { frontmatter, IN_PROGRESS } from "../hub/hub.mjs";

function setupKey(root, key) {
  try {
    const m = fs.readFileSync(path.join(root, ".peep", "setup.md"), "utf8").match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
    return m?.[1].trim().replace(/^["']|["']$/g, "");
  } catch { return undefined; }
}

export function context(cwd) {
  let root = path.resolve(cwd);
  while (!fs.existsSync(path.join(root, ".git")) && path.dirname(root) !== root) root = path.dirname(root);
  const dir = path.join(root, setupKey(root, "tickets") || "tickets");
  let names;
  try { names = fs.readdirSync(dir).filter((n) => n.endsWith(".md") && n !== "INDEX.md").sort(); } catch { return ""; }
  const out = [];
  for (const n of names) {
    const text = fs.readFileSync(path.join(dir, n), "utf8");
    if (!IN_PROGRESS.has(frontmatter(text).status?.toLowerCase())) continue;
    const id = text.match(/^id:\s*(\S+)/m)?.[1] ?? n.split("-").slice(0, 2).join("-");
    let index = "";
    try { index = fs.readFileSync(path.join(dir, "INDEX.md"), "utf8").split(/\r?\n/).find((l) => l.includes(id)) ?? ""; } catch {}
    out.push(`Ticket in hand: ${path.join(dir, n)}${index ? `\nINDEX: ${index.trim()}` : ""}`);
  }
  return out.length ? `${out.join("\n")}\nRe-read the ticket before carrying on.` : "";
}

async function main() {
  let raw = "";
  for await (const c of process.stdin) raw += c;
  try {
    const text = context(JSON.parse(raw).cwd || process.cwd());
    if (text) process.stdout.write(text + "\n");
  } catch {}
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
