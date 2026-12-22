import fs from "node:fs";
import { expect, test } from "vitest";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const hub = read("./skills/hub/SKILL.md");
const brief = read("./skills/bigpeep/references/brief.md");

const hooks = JSON.parse(read("./hooks/hooks.json")).hooks;
const entries = (event) => (hooks[event] ?? []).flatMap((g) => g.hooks.map((h) => ({ ...h, matcher: g.matcher })));

test("the Stop hook is registered in exec form (AV-165)", () => {
  const h = entries("Stop").find((e) => e.args?.[0].endsWith("hooks/stop-check.mjs"));
  expect(h).toMatchObject({ command: "node", timeout: 180 });
});

test("one PreToolUse hook covers shell, edits and the MCP tools that can push, and fails closed (AV-167)", () => {
  expect(entries("PreToolUse")).toHaveLength(1);
  const h = entries("PreToolUse").find((e) => e.args?.[0].endsWith("hooks/pre-tool.mjs"));
  expect(h).toMatchObject({ command: "node", onFailure: "block" });
  const m = new RegExp(`^(${h.matcher})$`);
  for (const t of ["Bash", "PowerShell", "Edit", "Write", "MultiEdit", "mcp__github__push_files", "mcp__github__merge_pull_request"]) expect(t).toMatch(m);
  for (const t of ["mcp__claude-artifacts__publish_version", "mcp__plugin_small-business_shopify__theme_publish", "mcp__claude_ai_TickTick__update_task", "Read"]) expect(t).not.toMatch(m);
});

test("SessionStart re-injects the ticket on compact only (AV-168)", () => {
  const h = entries("SessionStart").find((e) => e.args?.[0].endsWith("hooks/session-start.mjs"));
  expect(h).toMatchObject({ command: "node", matcher: "compact" });
});

test.each(["hub", "bigpeep", "coderot"])("%s is owner-invoked only (AV-169)", (name) => {
  expect(read(`./skills/${name}/SKILL.md`).split(/\r?\n---/)[0]).toMatch(/^disable-model-invocation: true$/m);
});

test("the README documents Windows hooks (AV-170)", () => {
  const readme = read("./README.md");
  expect(readme).toContain("CLAUDE_CODE_GIT_BASH_PATH");
  expect(readme).toMatch(/Exec form/);
});

test("format-on-edit runs after Edit, Write and MultiEdit (AV-171)", () => {
  const h = entries("PostToolUse").find((e) => e.args?.[0].endsWith("hooks/format-edit.mjs"));
  expect(h).toMatchObject({ command: "node", matcher: "Edit|Write|MultiEdit" });
});

test("ticket and bigpeep review their own diff, advisory, against REVIEW.md (AV-172)", () => {
  const review = read("./references/REVIEW.md");
  expect(review).toContain("Skip style");
  expect(review).toContain("Correctness and broken rules only");
  for (const f of ["./skills/ticket/references/work.md", "./skills/bigpeep/SKILL.md"]) {
    const text = read(f);
    expect(text).toMatch(/`\/code-review`[^\n]*`\/simplify`/);
    expect(text).toContain("`## Review`");
    expect(text).toContain("references/REVIEW.md");
  }
});

test("owner steps become tickets with owed: you (AV-173)", () => {
  expect(hub).toMatch(/`owed: you`[^\n]*"Owed to you" is the one list/);
  expect(hub).toContain("weekday 3 repos, Saturday 9");
  expect(read("./skills/ticket/references/work.md")).toMatch(/`owed: you`[^\n]*"Owed to you" is the one list/);
});

test("briefs ask for red/green, Progress and evidence; caps are for unattended runs only (AV-174)", () => {
  const work = read("./skills/ticket/references/work.md");
  expect(work).toContain("red then green");
  expect(work).toContain("`## Progress`");
  expect(work).toContain("decisive output line");
  for (const text of [brief, hub]) {
    expect(text).toContain("## Progress");
    expect(text).toMatch(/red then green/);
    expect(text).toMatch(/decisive line/);
  }
  for (const text of [brief, hub, work]) expect(text).toMatch(/one `?ERROR`? line/);
  expect(`${brief}${work}`).not.toMatch(/--max-turns/);
  expect(hub).toMatch(/In an unattended run \(`go-all`\)[^\n]*timeout -k 60 <caps\.minutes>m claude -p --max-turns <caps\.maxTurns>/);
  expect(read("./README.md")).toMatch(/--max-turns[^\n]*\n?[^\n]*Attended sessions get no cap/);
});

test("the README documents headless settings (AV-176)", () => {
  const readme = read("./README.md");
  for (const k of ["permissions.denyInsteadOfPrompting", "--permission-prompts none", "CLAUDE_CODE_RETRY_WATCHDOG"]) expect(readme).toContain(k);
});

test("hub go-all runs a whole sitting unattended (AV-179)", () => {
  expect(hub).toMatch(/^argument-hint: .*\| go-all/m);
  const sec = hub.split("## 5. go-all")[1].split("## 4. triage")[0];
  for (const k of ["maxConcurrent", "queued", "Runs/agents/<repo>.md", "owed: you", "/code-review", "caps", "handoff of at most 25 lines"]) expect(sec).toContain(k);
  for (const k of ["`vault`", "canvas", "`updated`", "vault.refresh", "Runs"]) expect(hub).toContain(k);
});

test("tickets state five unattended answers and ticket refuses without them (AV-181)", () => {
  const fmt = read("./references/formats.md");
  const draft = read("./skills/qt/references/drafting.md");
  for (const l of ["Done when", "Self-check", "May touch", "Stops at", "Signs off"]) {
    expect(fmt).toContain(`\`**${l}:**\``);
    expect(draft).toContain(`\`**${l}:**\``);
  }
  expect(read("./skills/ticket/references/work.md")).toMatch(/reply `refused: ticket lacks/);
  expect(hub).toContain("lacks any of the five answers");
});

test("hub overnight starts report-only agents with caps (AV-183)", () => {
  const sec = hub.split("## 6. Overnight")[1].split("## 4. triage")[0];
  for (const k of ["last 15 minutes", "report-only", "Runs/overnight/<repo>.md", "maxTurns", "no git write", "morning_brief.py", "`maxConcurrent`"]) expect(sec).toContain(k);
  expect(hub).toContain("Then section 6");
  expect(JSON.parse(read("./hub/hub.config.example.json")).overnight).toEqual({ enabled: true, until: "22:30" });
});

test("go-all all mode loops over every ready ticket and closes out once (AV-184)", () => {
  const sec = hub.split("**All mode**")[1].split("## 6. Overnight")[0];
  for (const k of ["slot limits are ignored", "every ready ticket in every project", "never waited on", "`maxConcurrent`", "`caps`", "`## Handoff`", "SessionStart", "Close out once"]) expect(sec).toContain(k);
  expect(hub).toContain("`auto`: true makes `/peep:hub` with no arguments run `go-all`, and `go-all` runs in all mode");
});

test("full suites run through the per-repo lock; hub workers queue heavy jobs and the hub drains them one at a time (AV-185, AV-211)", () => {
  expect(brief).toContain("hub/lock.mjs");
  expect(brief).toMatch(/only for another run in this repo/);
  expect(read("./skills/ticket/references/work.md")).toMatch(/one machine lock at `~\/\.peep\/checks\.lock` \(`node "\$\{CLAUDE_PLUGIN_ROOT\}\/hub\/lock\.mjs" run "\$\{PEEP_LOCK_HOME:-\$HOME\}" --cwd <repo>/);
  expect(hub).toContain('hub/lock.mjs\\" request \\"<repo>\\" --name <job> --owner <repo>/<ticket id>');
  expect(hub).toContain('hub/lock.mjs" drain');
  expect(read("./skills/ticket/SKILL.md")).toContain("hub/lock.mjs\" request");
  expect(`${hub}${brief}`).not.toMatch(/checks\.lock.*scratchpad/);
});

test("a local full suite is capped and the hub runs one watchdog (AV-200)", () => {
  for (const s of [hub, read("./skills/ticket/SKILL.md")]) expect(s).toMatch(/local full suite runs only for a repo with no CI gate[^\n]*`TIMEOUT after N min`/);
  expect(hub).toMatch(/at dispatch start one `node "\$\{CLAUDE_PLUGIN_ROOT\}\/hub\/hub\.mjs" watch`[^\n]*stop it at close-out/);
  expect(hub).toContain("runs only as a scheduled night job");
});

test("hub work runs as background claude -p sessions in each repo, with the done rule in the brief", () => {
  const sec = hub.split("## 2. run")[1].split("## 3. Close out")[0];
  for (const k of ['cd "<repo>" && claude -p --permission-mode auto', "run_in_background", "never two sessions in one repo", "Done means `scripts/check.sh` passes", "off limits", "A report without `scripts/check.sh` output", "--resume"]) expect(sec).toContain(k);
  expect(sec).not.toMatch(/model: sonnet|SendMessage/);
});

test("one watcher per background job, stopped when it ends (AV-186)", () => {
  expect(hub).toMatch(/One watcher per background job[^\n]*TaskStop/);
  expect(read("./skills/bigpeep/references/watch.md")).toMatch(/one watcher per wave[^\n]*TaskStop/);
  expect(read("./skills/ticket/references/work.md")).toContain("One watcher per background job");
});

test("the page command is documented and used by go-all (AV-187)", () => {
  const sec = hub.split("## 7. Page command")[1].split("## 4. triage")[0];
  for (const k of ["hub.mjs\" page", "PEEP_HUB_JSON", "--no-gh", "start and at close-out"]) expect(sec).toContain(k);
  expect(hub).toContain("page --no-gh");
});

test("go-all --dry prints the plan and dispatches nothing (AV-188)", () => {
  expect(hub).toMatch(/^argument-hint: .*\| go-all \[--dry\]/m);
  const sec = hub.split("## 7. Page command")[1].split("## 4. triage")[0];
  for (const k of ["hub.mjs\" plan", "`/peep:hub go-all --dry`", "nothing is dispatched", "five answers"]) expect(sec).toContain(k);
});

test("owed walk-through is documented with the step line format (AV-190)", () => {
  expect(hub).toMatch(/^argument-hint: "\[status\] \| owed \|/m);
  const sec = hub.split("## 8. owed")[1].split("## 4. triage")[0];
  for (const k of ["| open: <url> | run:", "as: owner|claude", "ONE AskUserQuestion", "`! <run>`", "hub.mjs\" owed", "Never print or ask for a secret", "step titles only", "all its remaining work is owner steps"]) expect(sec).toContain(k);
});

test("briefs open with /goal and the README names the check-in variable (AV-166)", () => {
  expect(brief).toMatch(/^```\r?\n\/goal <the ticket's "Done when"/m);
  expect(read("./skills/ticket/references/work.md")).toContain("`/goal <the ticket's \"Done when\"");
  expect(read("./README.md")).toContain("CLAUDE_CODE_GOAL_CHECKIN_MINUTES=10");
});

test("agents write their report to a file before handing back (AV-164)", () => {
  expect(hub).toContain("<home>/Runs/agents/<repo>.md");
  expect(hub).toMatch(/hand-back never arrived is read from/);
  expect(brief).toContain(".peep/reports/<ticket id>.md");
  expect(read("./skills/bigpeep/SKILL.md")).toContain(".peep/reports/<id>.md");
  expect(read("../.gitignore")).toContain(".peep/reports/");
  for (const text of [hub, brief]) expect(text).toContain("`<ticket> | <status> | <time> | <last line>`");
});
