// Daily orchestrator (AV-218): the evening pack-up's handoff must hold what a fresh morning session needs, and the
// morning session starts from it alone, never with --resume.
// CLI: node handoff.mjs check <handoff.md> [<Runs note>]   |   morning [hub.json] (prints the prompt)
//      node handoff.mjs run evening|morning [hub.json]   starts that session; the two scheduled tasks call this
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { latestSummary } from "./summary.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

/** Lines the orchestrator's handoff carries, each present even when it reads "none". */
export const HANDOFF_LINES = ["Open workers:", "Queued lock jobs:", "Owed:", "Next picks:", "Start:"];

/** What the evening handoff and its Runs note lack: missing lines, Runs frontmatter keys, a final `## Handoff` with `Start:`. */
export function checkHandoff(handoff, runsNote = null) {
  const missing = HANDOFF_LINES.filter((l) => !new RegExp(`^${l}`, "m").test(handoff)).map((l) => `handoff: ${l.slice(0, -1)}`);
  if (runsNote !== null) {
    const fm = runsNote.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
    for (const k of ["date", "projects", "tickets"]) if (!new RegExp(`^${k}:`, "m").test(fm)) missing.push(`runs note: frontmatter ${k}`);
    const heads = [...runsNote.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
    if (heads.at(-1) !== "Handoff") missing.push("runs note: final ## Handoff");
    else if (!/^Start:/m.test(runsNote.split(/^## Handoff\s*$/m).at(-1))) missing.push("runs note: Start: line in ## Handoff");
  }
  return missing;
}

/** The newest Runs note with a `## Handoff`, by file name; null when none. */
export function latestRunsNote(runsDir) {
  try {
    const f = readdirSync(runsDir).filter((n) => /^\d{4}-\d\d-\d\d \d{4} .+\.md$/.test(n)).sort().reverse()
      .find((n) => /^## Handoff\s*$/m.test(readFileSync(join(runsDir, n), "utf8")));
    return f ? join(runsDir, f) : null;
  } catch { return null; }
}

/** The first message of the morning's new orchestrator session: read only these files, say what was picked up, then go. */
export function morningPrompt(home, runsDir) {
  const files = [join(home, ".peep", "handoff.md"), join(home, "Now.md"), latestSummary(home), latestRunsNote(runsDir)].filter((f) => f && existsSync(f));
  return [
    "/peep:hub go-all",
    "",
    "Fresh orchestrator session for today (AV-218). Read only these, nothing from earlier sessions, and never --resume one:",
    ...files.map((f) => `- ${f.replace(/\\/g, "/")}`),
    "First reply: one line per open worker, queued lock job, owed item and next pick you picked up from them, then carry on.",
  ].join("\n");
}

/** The first message of the evening session: pack up for the orchestrator from the files on disk, start and stop nothing. */
export function eveningPrompt(home, runsDir, now = new Date()) {
  const two = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}${two(now.getMinutes())}`;
  const slash = (f) => f.replace(/\\/g, "/");
  return [
    "/peep:packup",
    "",
    "Evening pack-up for the hub orchestrator (AV-218), unattended: ask nothing, never --resume a session, start no worker, stop no process, push and release nothing.",
    `First run \`node "${slash(join(HERE, "hub.mjs"))}" page --no-gh\` so owed.md is current. Then use the "Orchestrator handoff" form of the note, read from the files it names, not from memory.`,
    `Write ${slash(join(home, ".peep", "handoff.md"))} and a new Runs note ${slash(join(runsDir, `${stamp} evening handoff.md`))}, then run the check that form ends with and fix what it names. Skip the clipboard.`,
  ].join("\n");
}

const claude = (args, input, cwd, env) => {
  const r = spawnSync("claude", args, { cwd, env: { ...process.env, ...env }, input, stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
  if (r.error) console.error(r.error.message);
  return r.status ?? 1;
};

/** Runs the evening or morning session as a scheduled task does: `{ code, line }`. An evening that leaves no complete handoff of its own fails. */
export function runSession(which, hub, { now = new Date(), exec = claude } = {}) {
  const cfg = JSON.parse(readFileSync(hub, "utf8"));
  const home = resolve(dirname(resolve(hub)), cfg.home ?? ".");
  const runs = join(home, cfg.vault?.runs ?? "Runs");
  const handoff = join(home, ".peep", "handoff.md");
  const before = existsSync(handoff) ? statSync(handoff).mtimeMs : 0;
  const oldNote = latestRunsNote(runs);
  const code = exec(["-p", "--permission-mode", "auto"], which === "evening" ? eveningPrompt(home, runs, now) : morningPrompt(home, runs), home, { PEEP_HUB_JSON: resolve(hub) }); // the user's own PEEP_HUB_JSON may name another hub
  if (code !== 0) return { code, line: `${which}: claude exited ${code}` };
  if (which === "morning") return { code: 0, line: "morning: session ended" };
  if (!existsSync(handoff) || statSync(handoff).mtimeMs === before) return { code: 1, line: "evening: no handoff written this run" };
  const note = latestRunsNote(runs);
  const missing = checkHandoff(readFileSync(handoff, "utf8"), note && note !== oldNote ? readFileSync(note, "utf8") : "");
  return missing.length ? { code: 1, line: `evening: missing ${missing.join("; ")}` } : { code: 0, line: "evening: handoff complete" };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "check" && a) {
    const missing = checkHandoff(readFileSync(a, "utf8"), b ? readFileSync(b, "utf8") : null);
    console.log(missing.length ? `missing: ${missing.join("; ")}` : "handoff complete");
    process.exit(missing.length ? 1 : 0);
  } else if (cmd === "morning") {
    const hub = resolve(a ?? join(".peep", "hub.json"));
    const cfg = JSON.parse(readFileSync(hub, "utf8"));
    const home = resolve(dirname(hub), cfg.home ?? ".");
    console.log(morningPrompt(home, join(home, cfg.vault?.runs ?? "Runs")));
  } else if (cmd === "run" && ["evening", "morning"].includes(a)) {
    const { code, line } = runSession(a, resolve(b ?? join(".peep", "hub.json")));
    console.log(line);
    process.exit(code);
  } else {
    console.error("usage: node handoff.mjs check <handoff.md> [<Runs note>] | morning [hub.json] | run evening|morning [hub.json]");
    process.exit(2);
  }
}
