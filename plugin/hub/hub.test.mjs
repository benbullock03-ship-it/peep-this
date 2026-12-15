import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { credentialsIn, formatPlan, generate, parseArgs, picks, plan, readEnvNames } from "./hub.mjs";

const NOW = new Date("2026-12-04T12:00:00Z");
const daysAgo = (n) => new Date(NOW.getTime() - n * 86400000);

function ticket(dir, name, fm, age = 3) {
  const f = join(dir, "tickets", name);
  writeFileSync(f, `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n\n# body\n`);
  utimesSync(f, daysAgo(age), daysAgo(age));
}

function fixture(agents) {
  const root = mkdtempSync(join(tmpdir(), "peep-hub-"));
  for (const r of ["alpha", "wls"]) mkdirSync(join(root, r, "tickets"), { recursive: true });
  ticket(join(root, "alpha"), "A-1-one.md", { id: "A-1", title: "First <b>thing</b>", status: "in-progress", depends: "[]", triage: "do" });
  ticket(join(root, "alpha"), "A-2-two.md", { id: "A-2", title: "Second", status: "todo", depends: "[A-1]" });
  ticket(join(root, "alpha"), "A-3-three.md", { id: "A-3", title: "Owner thing", status: "todo", depends: "[]", owed: "you" }, 20);
  ticket(join(root, "alpha"), "A-4-four.md", { id: "A-4", title: "Finished", status: "done", depends: "[]" });
  ticket(join(root, "alpha"), "A-5-five.md", { id: "A-5", title: "Ready one", status: "todo", depends: "[]" });
  ticket(join(root, "wls"), "W-1-x.md", { id: "W-1", title: "Secret strategy", status: "todo", depends: "[W-9]", owed: "you" }, 5);
  mkdirSync(join(root, "home", ".peep"), { recursive: true });
  if (agents) writeFileSync(join(root, "home", ".peep", "hub-run.json"), JSON.stringify({ agents }));
  writeFileSync(join(root, "hub.json"), JSON.stringify({
    out: "out/Tickets.html", home: "home",
    projects: [
      { name: "Alpha", repo: "alpha", priority: 1, status: "building" },
      { name: "Welsh Labour Strategy", repo: "wls", priority: 2, private: true },
    ],
  }));
  return root;
}

describe("ticket hub generator", () => {
  it("builds the page and owed.json over two repos", () => {
    const root = fixture([{ repo: "Alpha", ticket: "A-5", state: "working", lastCommit: "abc123" }]);
    const { model } = generate(join(root, "hub.json"), NOW);
    const html = readFileSync(join(root, "out", "Tickets.html"), "utf8");
    const owed = JSON.parse(readFileSync(join(root, "out", "owed.json"), "utf8"));

    expect(model.projects.map((p) => p.rows.map((r) => r.id))).toEqual([["A-1", "A-2", "A-3", "A-5"], ["W-1"]]);
    expect(owed.map((o) => [o.id, o.age])).toEqual([["A-3", 20], ["W-1", 5]]);
    expect(owed[0]).toMatchObject({ repo: "Alpha", anchor: "Tickets.html#t-A-3" });
    expect(html).toContain("waits on A-1");
    expect(html).toContain("READY");
    expect(html).toContain("First &lt;b&gt;thing&lt;/b&gt;");
    expect(html).toContain("agent on A-5");
    expect(html).toContain("/peep:hub go A-5");
    expect(html.match(/class="o old"/g)).toHaveLength(1);
  });

  it("shows the first word of a long agent status as the pill and the rest in a tooltip", () => {
    const long = "in-progress (no site contract on origin/main; owner pushes owed)";
    const root = fixture([{ repo: "Alpha", ticket: "A-5", state: long }, { repo: "Alpha", ticket: "A-1", state: "needs you" }]);
    generate(join(root, "hub.json"), NOW);
    const html = readFileSync(join(root, "out", "Tickets.html"), "utf8");
    expect(html).toContain(`<span class="stt in-progress" title="${long.replace("(", "(")}">in-progress</span>`);
    expect(html).toContain(`>needs you</span>`);
  });

  it("shows only id, title and status for the private repo", () => {
    const root = fixture();
    generate(join(root, "hub.json"), NOW);
    const html = readFileSync(join(root, "out", "Tickets.html"), "utf8");
    expect(html).toContain("Jump all 2");
    const row = html.match(/<div class="t minimal[^>]*data-id="W-1".*?<\/div>/s)[0];
    expect(row).toContain("Secret strategy");
    expect(row).not.toMatch(/mkb|waits on|W-9|\d+d</);
  });

  it("picks one repo and two tickets for an evening, skipping repos with a running agent", () => {
    const root = fixture();
    const { model } = generate(join(root, "hub.json"), NOW);
    expect(model.picks.weekday.map((p) => p.id)).toEqual(["A-1", "A-5"]);
    const busy = generate(join(fixture([{ repo: "Alpha", ticket: "A-5", state: "working" }]), "hub.json"), NOW).model;
    expect(busy.picks.weekday).toEqual([]);
  });

  it("defaults maxConcurrent to 3 and keeps a queued repo busy", () => {
    const root = fixture([{ repo: "Alpha", ticket: "A-5", state: "queued" }]);
    const { model } = generate(join(root, "hub.json"), NOW);
    expect(model.maxConcurrent).toBe(3);
    expect(model.busy).toContain("Alpha");
    const cfg = JSON.parse(readFileSync(join(root, "hub.json"), "utf8"));
    writeFileSync(join(root, "hub.json"), JSON.stringify({ ...cfg, maxConcurrent: 2 }));
    expect(generate(join(root, "hub.json"), NOW).model.maxConcurrent).toBe(2);
  });

  it("parses the page command and falls back to PEEP_HUB_JSON, then .peep/hub.json", () => {
    expect(parseArgs(["page", "x/hub.json", "--no-gh"], {})).toEqual({ command: "page", config: "x/hub.json", flags: { noGh: true, now: "", all: false, slot: false } });
    expect(parseArgs(["plan", "--all"], {})).toMatchObject({ command: "plan", flags: { all: true } });
    expect(parseArgs(["old/hub.json"], {}).command).toBe("page");
    expect(parseArgs(["page"], { PEEP_HUB_JSON: "env.json" }).config).toBe("env.json");
    expect(parseArgs(["page"], {}).config).toBe(".peep/hub.json");
    expect(parseArgs(["page", "--now", "2026-12-13T00:00:00Z"], {}).flags.now).toBe("2026-12-13T00:00:00Z");
    expect(parseArgs([], {}).command).toBe("");
  });

  it("skips an in-progress ticket whose only open steps are owner steps, resumes one with Claude work left", () => {
    const root = fixture();
    const step = "- [ ] Push it | open: none | run: `git push` | as: owner | check: `git status`";
    const body = (id, extra) => `---\nid: ${id}\ntitle: T ${id}\nstatus: in-progress\ndepends: []\n---\n\n${step}\n${extra}\n`;
    writeFileSync(join(root, "alpha", "tickets", "A-10-ten.md"), body("A-10", ""));
    writeFileSync(join(root, "alpha", "tickets", "A-11-eleven.md"), body("A-11", "- [ ] Build the layout"));
    const p = plan(generate(join(root, "hub.json"), NOW).model, { all: true });
    expect(p.skipped.owed.map((t) => t.id)).toContain("A-10");
    expect(p.skipped.owed.map((t) => t.id)).not.toContain("A-11");
    expect(p.repos[0].tickets.map((t) => t.id)).toContain("A-11");
  });

  it("never plans a dropped ticket", () => {
    const root = fixture();
    writeFileSync(join(root, "alpha", "tickets", "A-12-twelve.md"), "# A-12: Old idea\n\n**Status:** dropped (14 Dec 2026), superseded by AV-157\n");
    const p = plan(generate(join(root, "hub.json"), NOW).model, { all: true });
    expect(p.repos.flatMap((r) => r.tickets.map((t) => t.id))).not.toContain("A-12");
  });

  it("flags an owner step whose key already sits in a repo's env file, by name only and never from a private repo", () => {
    const root = fixture();
    writeFileSync(join(root, "alpha", ".env"), "STAT_PLORER_API_KEY=s3cret\n# NOMIS_TOKEN=x\nexport OTHER=1\n");
    writeFileSync(join(root, "wls", ".env"), "STATXPLORE_API_KEY=hidden\n");
    const names = readEnvNames([{ repo: join(root, "alpha") }, { repo: join(root, "wls"), private: true }]);
    expect(names.map((n) => n.name)).toEqual(["STAT_PLORER_API_KEY", "OTHER"]);
    expect(credentialsIn("Sign up and put STATXPLORE_API_KEY in .env", names)).toEqual([`STAT_PLORER_API_KEY in ${join(root, "alpha", ".env")}`]);
    expect(credentialsIn("Set CLOUDFLARE_API_TOKEN", names)).toEqual([]);
    expect(JSON.stringify(names)).not.toContain("s3cret");
  });

  it("never plans a ticket whose status is parked", () => {
    const root = fixture();
    ticket(join(root, "alpha"), "A-13-thirteen.md", { id: "A-13", title: "Keep it local", status: "parked", depends: "[]" });
    const p = plan(generate(join(root, "hub.json"), NOW).model, { all: true });
    expect(p.repos.flatMap((r) => r.tickets.map((t) => t.id))).not.toContain("A-13");
  });

  it("plans the go-all work list: ready in order, owner items and blocked ones skipped, private ids only", () => {
    const root = fixture();
    ticket(join(root, "alpha"), "A-7-seven.md", { id: "A-7", title: "Needs owner first", status: "todo", depends: "[A-3]" });
    writeFileSync(join(root, "alpha", "tickets", "A-8-eight.md"), "# A-8: Vault style\n\n**Status:** open, owed to you\n");
    const { model } = generate(join(root, "hub.json"), NOW);
    const p = plan(model, { all: true });
    expect(p.repos.map((r) => [r.repo, r.tickets.map((t) => t.id)])).toEqual([["Alpha", ["A-1", "A-5"]]]);
    expect(p.repos[0].tickets[0].resume).toBe(true);
    expect(formatPlan(p)).toContain("resume A-1 First <b>thing</b>");
    expect(p.skipped.owed.map((t) => [t.id, t.title])).toEqual([["A-3", "Owner thing"], ["A-8", "Vault style"], ["W-1", ""]]);
    expect(p.skipped.doing).toEqual([]);
    const live = plan(generate(join(root, "hub.json"), NOW, { live: () => true }).model, { all: true });
    expect(live.repos).toEqual([]);
    expect(live.skipped.doing.map((t) => t.id)).toEqual(["A-1"]);
    expect(live.skipped.busy[0].ids).toEqual(["A-5"]);
    expect(p.skipped.blocked.map((t) => [t.id, t.why])).toEqual([["A-7", "A-3"]]);
    expect(p.later.map((t) => t.id)).toEqual(["A-2"]);
    expect(p.noAnswers).toEqual(["A-5"]);
    expect(p.waves.now).toHaveLength(1);
    const text = formatPlan(p);
    expect(text).toContain("go-all plan (all mode): 2 ready tickets in 1 repo, 3 agents at once");
    expect(text).toContain("  Alpha (P1): resume A-1 First <b>thing</b>; A-5 Ready one");
    expect(text).toContain("skipped, blocked by an owner step:");
    expect(text).not.toContain("Secret strategy");
  });

  it("sizes picks from numeric slots across repos, and reads owed: owner", () => {
    const row = (id) => ({ id, ready: true, owed: false, triage: "" });
    const projects = ["A", "B", "C", "D"].map((n) => ({ name: n, rows: [row(n + "-1"), row(n + "-2"), row(n + "-3")] }));
    const p = picks(projects, { weekday: { repos: 3, tickets: 2 }, saturday: { repos: 9, tickets: 3 } });
    expect(p.weekday.map((x) => x.id)).toEqual(["A-1", "A-2", "B-1", "B-2", "C-1", "C-2"]);
    expect(p.saturday.map((x) => x.id)).toEqual(["A-1", "B-1", "C-1", "D-1"]);
    const root = fixture();
    ticket(join(root, "alpha"), "A-6-six.md", { id: "A-6", title: "Owner step", status: "todo", depends: "[]", owed: "owner" });
    const { model } = generate(join(root, "hub.json"), NOW);
    expect(model.owed.map((o) => o.id)).toContain("A-6");
  });
});
