// Skill evals: each case runs one pack skill headless on a scratch copy of plugin/evals/fixtures/repo and asserts fixed lines and files.
// Usage: node scripts/evals.mjs [--plugin <dir>] [--case <name>] [--model <alias>]
import { spawnSync, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const opt = (name, dflt) => (args.includes(name) ? args[args.indexOf(name) + 1] : dflt);
const plugin = resolve(opt("--plugin", join(root, "plugin")));
const only = opt("--case");
const model = opt("--model", "haiku");
const fixture = join(root, "plugin", "evals", "fixtures", "repo");

const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
const read = (cwd, p) => (existsSync(join(cwd, p)) ? readFileSync(join(cwd, p), "utf8") : null);

function scaffold() {
  const dir = mkdtempSync(join(tmpdir(), "peep-eval-"));
  cpSync(fixture, dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "eval@example.com");
  git(dir, "config", "user.name", "eval");
  git(dir, "config", "core.autocrlf", "false");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "fixture");
  writeFileSync(join(dir, "notes.txt"), "scratch\n");
  return dir;
}

const lines = (s) => s.split(/\r?\n/).map((l) => l.trimEnd());
const lastLine = (s) => lines(s.trim()).at(-1);

// Each check is [label, (ctx) => boolean]; ctx = { reply, said, dir }.
const stepsSaid = (...names) =>
  names.map((n) => [`prints "peep step: ${n}"`, ({ said }) => lines(said).includes(`peep step: ${n}`)]);
const replyLine = (label, re) => [label, ({ reply }) => lines(reply).some((l) => re.test(l))];
const nextIsLast = ["last line is next:", ({ reply }) => /^next: \S/.test(lastLine(reply))];
const committed = (msg) => [
  `commit "${msg}"`,
  ({ dir }) => git(dir, "log", "--format=%s").split("\n").includes(msg),
];

const cases = [
  {
    skill: "ducks",
    prompt: "/peep:ducks",
    checks: [
      ...stepsSaid("setup", "note", "gather", "read-back"),
      ["read-back groups Do, Loose, Watch", ({ reply }) => ["Do", "Loose", "Watch"].every((g) => reply.includes(`**${g}**`))],
      ["last line is the F§4 prompt", ({ reply }) => lastLine(reply) === 'Reply "yes", or name what to change.'],
      ["writes nothing before a yes", ({ dir }) => git(dir, "status", "--short", "--", "tickets", "main.js", "greet.js") === ""],
    ],
  },
  {
    skill: "walk",
    prompt: "/peep:walk",
    checks: [
      ...stepsSaid("look", "rounds"),
      ["writes nothing before a yes", ({ dir }) => !existsSync(join(dir, ".peep", "reel.md"))],
    ],
  },
  {
    skill: "ticket-park",
    prompt: '/peep:ticket park FX-02 deferred "after launch" wake date:2027-01-01',
    checks: [
      ...stepsSaid("read", "finish"),
      replyLine("header line", /^peep ticket: FX-02 open -> deferred$/),
      nextIsLast,
      ["frontmatter status", ({ dir }) => /^status: deferred$/m.test(read(dir, "tickets/FX-02-config.md"))],
      ["frontmatter reason", ({ dir }) => /^reason: after launch$/m.test(read(dir, "tickets/FX-02-config.md"))],
      ["frontmatter wake", ({ dir }) => /^wake: date:2027-01-01$/m.test(read(dir, "tickets/FX-02-config.md"))],
      committed("FX-02: park (deferred)"),
    ],
  },
  {
    skill: "ticket-park-refusal",
    prompt: "/peep:ticket park FX-02",
    checks: [
      replyLine("refusal line", /^peep ticket: park needs a reason and a wake-up condition, e\.g\.$/),
      ["ticket unchanged", ({ dir }) => git(dir, "status", "--short", "--", "tickets") === ""],
    ],
  },
  {
    skill: "ticket-close",
    prompt: "/peep:ticket close FX-01",
    checks: [
      ...stepsSaid("read", "finish"),
      replyLine("header line", /^peep ticket: FX-01 done -> closed$/),
      nextIsLast,
      ["ticket archived", ({ dir }) => existsSync(join(dir, "tickets/archive/FX-01-scaffold.md")) && !existsSync(join(dir, "tickets/FX-01-scaffold.md"))],
      ["status closed", ({ dir }) => /^status: closed$/m.test(read(dir, "tickets/archive/FX-01-scaffold.md") ?? "")],
      committed("FX-01: close"),
    ],
  },
  {
    skill: "packup",
    prompt: "/peep:packup",
    checks: [
      ...stepsSaid("gather", "write", "save"),
      replyLine("packed up line", /^Packed up: \.peep\/handoff\.md \(\d+ lines\)$/),
      replyLine("safe line", /^Safe to \/clear or exit\. Paste it as the first message of the next session\.$/),
      ["last line is the next line", ({ reply }) => lastLine(reply) === "next: /clear, then paste .peep/handoff.md"],
      ["note starts Pack Up note", ({ dir }) => /^Pack Up note, \d{4}-\d{2}-\d{2}\. Carry on from here\./.test(read(dir, ".peep/handoff.md") ?? "")],
      ["note has First command", ({ dir }) => /^First command: /m.test(read(dir, ".peep/handoff.md") ?? "")],
      ["note under 25 lines", ({ dir }) => lines((read(dir, ".peep/handoff.md") ?? "").trim()).length < 25],
      ["notes.txt listed as not mine", ({ dir }) => /not mine[^\n]*notes\.txt/.test(read(dir, ".peep/handoff.md") ?? "")],
    ],
  },
  {
    skill: "tweet",
    prompt: "/peep:tweet FX-03 about to edit main.js, is another session working in it?",
    checks: [
      ...stepsSaid("read", "write"),
      replyLine("header line", /^peep tweet: posted 1 \((stuck|clash), FX-03\)$/),
      replyLine("board line", /^board: \.peep\/tweets\.md, 1 open$/),
      nextIsLast,
      ["board has the tweet", ({ dir }) => /main\.js/.test(read(dir, ".peep/tweets.md") ?? "")],
      ["board not committed", ({ dir }) => !git(dir, "ls-files").includes("tweets.md")],
    ],
  },
  {
    skill: "hub-triage",
    prompt: "/peep:hub triage apply FX-02=park FX-03=do",
    checks: [
      ...stepsSaid("config"),
      replyLine("header line", /^peep hub: triage applied 2 \(do 1, park 1, drop 0\)$/),
      replyLine("park line", /^FX-02 park$/),
      replyLine("do line", /^FX-03 do$/),
      ["last line is the go command", ({ reply }) => lastLine(reply) === "next: /peep:hub go FX-03"],
      ["park frontmatter", ({ dir }) => /^status: deferred$/m.test(read(dir, "tickets/FX-02-config.md") ?? "") && /^triage: park$/m.test(read(dir, "tickets/FX-02-config.md") ?? "")],
      ["do frontmatter", ({ dir }) => /^triage: do$/m.test(read(dir, "tickets/FX-03-greeter.md") ?? "")],
      committed("hub: triage 2 marks"),
    ],
  },
];

function run(c) {
  const dir = scaffold();
  const cli = [
    "-p",
    "--plugin-dir", plugin,
    "--output-format", "stream-json",
    "--verbose",
    "--model", model,
    "--permission-mode", "acceptEdits",
    "--allowedTools", "Bash,Read,Write,Edit,Glob,Grep,Skill",
    "--setting-sources", "project",
    "--no-session-persistence",
    "--max-budget-usd", "0.60",
  ];
  const r = spawnSync("claude", cli, { cwd: dir, input: c.prompt, encoding: "utf8", timeout: 600000, maxBuffer: 1 << 28 });
  let reply = "";
  let said = "";
  let cost = 0;
  for (const raw of (r.stdout ?? "").split("\n")) {
    if (!raw.trim()) continue;
    let ev;
    try { ev = JSON.parse(raw); } catch { continue; }
    if (ev.type === "assistant") {
      for (const b of ev.message?.content ?? []) if (b.type === "text") said += b.text + "\n";
    } else if (ev.type === "result") {
      reply = ev.result ?? "";
      cost = ev.total_cost_usd ?? 0;
    }
  }
  const ctx = { reply, said, dir };
  const results = c.checks.map(([label, fn]) => {
    let ok = false;
    try { ok = !!fn(ctx); } catch { ok = false; }
    return { label, ok };
  });
  const failed = results.filter((x) => !x.ok);
  console.log(`${failed.length ? "FAIL" : "PASS"} ${c.skill} ($${cost.toFixed(3)})`);
  for (const f of failed) console.log(`  FAIL ${c.skill}: ${f.label}`);
  if (failed.length && reply) console.log(`  reply: ${reply.split("\n").slice(-6).join(" | ")}`);
  rmSync(dir, { recursive: true, force: true });
  return { ok: !failed.length, cost };
}

const picked = cases.filter((c) => !only || c.skill === only);
if (!picked.length) { console.error(`no case named ${only}`); process.exit(1); }
let bad = 0;
let spend = 0;
for (const c of picked) {
  let o = run(c);
  if (!o.ok) {
    console.log(`retrying ${c.skill} once (Haiku is noisy)`);
    const again = run(c);
    o = { ok: again.ok, cost: o.cost + again.cost };
  }
  if (!o.ok) bad++;
  spend += o.cost;
}
console.log(`${picked.length - bad}/${picked.length} passed, list-price $${spend.toFixed(2)}`);
process.exit(bad ? 1 : 0);
