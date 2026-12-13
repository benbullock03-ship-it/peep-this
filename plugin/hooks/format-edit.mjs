#!/usr/bin/env node
// PostToolUse hook: formats the edited file with ruff or prettier when the repo configures it (AV-171). Fast, never blocks.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PRETTIER_FILES = [".prettierrc", ".prettierrc.json", ".prettierrc.yml", ".prettierrc.yaml", ".prettierrc.js", ".prettierrc.cjs", ".prettierrc.mjs", "prettier.config.js", "prettier.config.cjs", "prettier.config.mjs"];
const PRETTIER_EXT = new Set([".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".svelte"]);

const has = (d, n) => fs.existsSync(path.join(d, n));
const read = (d, n) => { try { return fs.readFileSync(path.join(d, n), "utf8"); } catch { return ""; } };

/** The command to format `file`, or null: the nearest repo root decides whether the formatter is configured. */
export function plan(file) {
  const ext = path.extname(file).toLowerCase();
  const isPy = ext === ".py";
  if (!isPy && !PRETTIER_EXT.has(ext)) return null;
  for (let d = path.dirname(path.resolve(file)); ; d = path.dirname(d)) {
    if (isPy && (has(d, "ruff.toml") || has(d, ".ruff.toml") || /^\[tool\.ruff/m.test(read(d, "pyproject.toml")))) return ["ruff", ["format", file]];
    if (!isPy && (PRETTIER_FILES.some((n) => has(d, n)) || /"prettier"\s*:/.test(read(d, "package.json")))) {
      const bin = path.join(d, "node_modules", ".bin", process.platform === "win32" ? "prettier.cmd" : "prettier");
      return fs.existsSync(bin) ? [bin, ["--write", file]] : null;
    }
    if (has(d, ".git") || path.dirname(d) === d) return null;
  }
}

export function format(event, run = (cmd, args) => spawnSync(cmd, args, { timeout: 2000, stdio: "ignore", shell: cmd.endsWith(".cmd") })) {
  const file = event.tool_input?.file_path;
  if (!file || !fs.existsSync(file)) return null;
  const p = plan(file);
  if (!p) return null;
  try { run(p[0], p[1]); } catch {}
  return p;
}

async function main() {
  let raw = "";
  for await (const c of process.stdin) raw += c;
  try { format(JSON.parse(raw)); } catch {}
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
