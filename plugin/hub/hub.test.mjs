import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { addDates, credentialsIn, formatPlan, generate, holds, parseArgs, picks, plan, readEnvNames, ticketText, watchTick } from "./hub.mjs";
import { allPrompt, depOrder, panelModel, projectPrompt } from "./page.mjs";

const pageData =(html) => JSON.parse(gunzipSync(Buffer.from(JSON.parse(html.match(/<script id="hub-data" type="application\/json">(.*?)<\/script>/)[1]).z, "base64")));
process.env.PEEP_LOCK_HOME = mkdtempSync(join(tmpdir(), "peep-lock-home-")); // never this machine's live lock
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
    expect(html).toContain("First &lt;b&gt;thing&lt;/b&gt;");
    expect(html).toContain(`href="#alpha/A-2"`);
    expect(html).toContain(`<a class="pj" href="#welsh-labour-strategy"`);
    expect(html).not.toContain("Finished");
  });

  it("lists each repo's four commands, uses a declared one and flags a missing one as undeclared (AV-214)", () => {
    const root = fixture();
    const cfg = JSON.parse(readFileSync(join(root, "hub.json"), "utf8"));
    Object.assign(cfg.projects[0], { fastCheck: "npm run build", fullCheck: "none", smoke: "curl -fsS https://a.example" });
    writeFileSync(join(root, "hub.json"), JSON.stringify(cfg));
    const { model } = generate(join(root, "hub.json"), NOW);
    expect(model.projects[0].commands).toEqual({ fastCheck: "npm run build", fullCheck: "none", release: "undeclared", smoke: "curl -fsS https://a.example" });
    expect(model.projects[1].commands.fastCheck).toBe("undeclared");
    const html = readFileSync(join(root, "out", "Tickets.html"), "utf8");
    expect(html).toContain("<b>check-fast</b> <code>npm run build</code>");
    expect(html).toContain(`<span class="bad"><b>release</b> undeclared</span>`);
    const text = projectPrompt(model, model.projects[0]);
    expect(text).toContain("the fast check (`npm run build`)");
    expect(text).toContain("the smoke check `curl -fsS https://a.example`");
    expect(text).toContain("the declared release command");
  });

  it("a repo whose fullCheck is ci:<workflow> closes out on CI's verdict, with no local suite in its brief (AV-210)", () => {
    const root = fixture();
    const cfg = JSON.parse(readFileSync(join(root, "hub.json"), "utf8"));
    cfg.projects[0].fullCheck = "ci:Check full";
    writeFileSync(join(root, "hub.json"), JSON.stringify(cfg));
    const { model } = generate(join(root, "hub.json"), NOW);
    const text = projectPrompt(model, model.projects[0]);
    expect(text).toMatch(/The full check is CI's workflow "Check full": run no suite locally\. .*ci-check\.mjs" "Check full"/);
    expect(projectPrompt(model, model.projects[1])).not.toContain("ci-check");
  });

  it("generates the owner lists from owed tickets only, and a closed one drops out on the next run (AV-212)", () => {
    const root = fixture();
    writeFileSync(join(root, "alpha", "tickets", "A-6-six.md"), "---\nid: A-6\ntitle: Set the token\nstatus: open\nowed: you\n---\n\n- [ ] Set CF token | run: `gh secret set CF_TOKEN` | as: owner\n");
    generate(join(root, "hub.json"), NOW);
    const md = () => readFileSync(join(root, "out", "owed.md"), "utf8");
    const tasks = () => JSON.parse(readFileSync(join(root, "out", "ticktick.json"), "utf8"));
    expect(md()).toMatch(/^## At the computer\n/);
    expect(md()).toContain("- Alpha A-6: Set the token (");
    expect(md()).toContain("  - `gh secret set CF_TOKEN`");
    expect(md()).toContain("- Welsh Labour Strategy W-1 (");
    expect(md()).not.toContain("Secret strategy");
    expect(tasks()).toContainEqual({ title: "Alpha: Set the token", details: "gh secret set CF_TOKEN\n/peep:hub go A-6" });
    expect(tasks()).toContainEqual({ title: "Welsh Labour Strategy: W-1", details: "/peep:hub go W-1" });
    ticket(join(root, "alpha"), "A-6-six.md", { id: "A-6", title: "Set the token", status: "done", owed: "you" });
    generate(join(root, "hub.json"), NOW);
    expect(md()).not.toContain("A-6");
    expect(tasks().map((t) => t.title)).not.toContain("Alpha: Set the token");
  });

  it("shows the heavy-job lock's holder and age in the header, and nothing when it is free (AV-206)", () => {
    const root = fixture();
    generate(join(root, "hub.json"), NOW, { lock: () => ({ owner: "datamap/W-112", minutes: 4 }) });
    expect(readFileSync(join(root, "out", "Tickets.html"), "utf8")).toContain("heavy job: datamap/W-112, 4 min");
    generate(join(root, "hub.json"), NOW, { lock: () => null });
    expect(readFileSync(join(root, "out", "Tickets.html"), "utf8")).not.toContain("heavy job:");
  });

  it("builds the two panels: a status line per project and one-line rows in dependency order", () => {
    const root = fixture();
    ticket(join(root, "alpha"), "A-0-zero.md", { id: "A-0", title: "After five", status: "todo", depends: "[A-5]" });
    const panels = panelModel(generate(join(root, "hub.json"), NOW).model);
    expect(panels.map((p) => [p.slug, p.open, p.inProgress, p.owed])).toEqual([["alpha", 5, 1, 1], ["welsh-labour-strategy", 1, 0, 1]]);
    expect(panels[0].rows.map((r) => r.id)).toEqual(["A-1", "A-5", "A-0", "A-2", "A-3"]);
    expect(panels[0].rows[0]).toEqual({ id: "A-1", title: "First <b>thing</b>", status: "in progress", who: "Claude" });
    expect(panels[0].rows.find((r) => r.id === "A-3").who).toBe("you");
    expect(depOrder([{ id: "X", depends: ["Y"] }, { id: "Y", depends: ["X"] }]).map((r) => r.id)).toEqual(["Y", "X"]);
  });

  it("builds each project's copy prompt: repo, tickets in dependency order, the working rules and a report", () => {
    const root = fixture();
    const { model } = generate(join(root, "hub.json"), NOW);
    const text = projectPrompt(model, model.projects[0]);
    expect(text).toContain(`Repo: ${join(root, "alpha").replace(/\\/g, "/")}`);
    expect(text).toContain("1. A-1 First <b>thing</b> (in progress: resume it)\n2. A-2 Second (after A-1)\n3. A-3 Owner thing (owed to the owner");
    expect(text).toMatch(/recommended answer on every open decision/);
    expect(text).toMatch(/One commit per ticket/);
    expect(text).toMatch(/Push to main once the repo's fast check/);
    expect(text).toMatch(/release dry run/);
    expect(text.split("\n").at(-1)).toMatch(/^End with a report/);
    const priv = projectPrompt(model, model.projects[1]);
    expect(priv).toContain("1. W-1 (owed to the owner");
    expect(priv).not.toContain("Secret strategy");
    expect(allPrompt(model)).toMatch(/^\/peep:hub go-all\n[\s\S]*- Alpha \([^)]*\): A-1, A-2, A-3, A-5\n- Welsh Labour Strategy \([^)]*\): W-1\n/);
    const html = readFileSync(join(root, "out", "Tickets.html"), "utf8");
    expect(html.match(/data-prompt="/g)).toHaveLength(3);
    expect(pageData(html).prompts).toEqual({ all: allPrompt(model), alpha: text, "welsh-labour-strategy": priv });
  });

  it("keeps the opened ticket's text short and its checks, and gives a private repo none", () => {
    const body = `---\nid: A-9\n---\n\n# A-9: Title\n\n**Why:** because.\n\n## Progress\n- 20 Dec: did a thing\n\n## Checks\n1. Page has two panels: pass (shot)\n2. Under 100 KB: fail\n\n## Notes\n${"word ".repeat(300)}\n`;
    const t = ticketText(body);
    expect(t.checks).toEqual(["1. Page has two panels: pass (shot)", "2. Under 100 KB: fail"]);
    expect(t.lead).toMatch(/^\*\*Why:\*\* because\.\n\n## Notes/);
    expect(t.lead).not.toMatch(/Progress|did a thing/);
    expect(t.lead.length).toBeLessThan(720);
    const root = fixture();
    const html = readFileSync(generate(join(root, "hub.json"), NOW).cfg.out, "utf8");
    const data = pageData(html);
    expect(data.tickets["alpha/A-2"]).toMatchObject({ who: "Claude", deps: ["A-1"], waits: ["A-1"], lead: "" });
    expect(data.tickets["alpha/A-2"].file).toMatch(/^file:\/\/\/.*A-2-two\.md$/);
    expect(data.tickets["welsh-labour-strategy/W-1"]).toMatchObject({ lead: "", file: "", checks: [] });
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

  it("a dead, old run-file entry no longer holds its repo; a live pid or a recent start does (AV-221)", () => {
    const old = new Date(NOW.getTime() - 4 * 3600000).toISOString();
    const stale = [{ repo: "Alpha", ticket: "A-5", state: "working", pid: 99999, started: old }];
    const root = fixture(stale);
    const dead = generate(join(root, "hub.json"), NOW, { alive: () => false }).model;
    expect([dead.busy, dead.projects[0].live, plan(dead).repos.map((r) => r.repo)]).toEqual([[], false, ["Alpha"]]);
    expect(generate(join(root, "hub.json"), NOW, { alive: () => true }).model.busy).toEqual(["Alpha"]);
    expect(holds({ state: "working", started: new Date(NOW.getTime() - 60 * 60000).toISOString() }, NOW.getTime(), 90, () => false)).toBe(true);
    expect(holds({ state: "working", started: old }, NOW.getTime(), 90, () => false)).toBe(false);
  });

  it("a blocked ticket whose dependencies are all done is ready; one blocked on nothing named is not (AV-221)", () => {
    const root = fixture();
    ticket(join(root, "alpha"), "A-6-six.md", { id: "A-6", title: "Woken", status: "blocked", depends: "[A-4]" });
    ticket(join(root, "alpha"), "A-7-seven.md", { id: "A-7", title: "Still blocked", status: "blocked", depends: "[]" });
    const rows = generate(join(root, "hub.json"), NOW).model.projects[0].rows;
    const row = (id) => rows.find((r) => r.id === id);
    expect([row("A-6").ready, row("A-6").waitsOn, row("A-7").ready, row("A-7").waitsOn]).toEqual([true, [], false, ["blocked"]]);
  });

  it("watch alerts on a lock held past the cap, repeats every 10 minutes, and gives a heartbeat every 10 (AV-200)", () => {
    const state = {};
    let held = [{ where: "home", owner: "datamapuk/S-321", minutes: 21 }];
    const io = { holders: () => held, freeGb: () => 6.25, commits: () => [{ repo: "Alpha", minutes: 12 }] };
    const at = (m) => watchTick(state, m * 60000, io);
    expect(at(0)).toEqual([
      "ALERT lock home held 21 min by datamapuk/S-321, over the 20 min cap: stop the job or ask its session why",
      "heartbeat: locks home datamapuk/S-321 21 min; 6.3 GB free; last commit Alpha 12 min ago",
    ]);
    expect(at(1)).toEqual([]);
    expect(at(10)).toHaveLength(2);
    held = [];
    expect(at(11)).toEqual([]);
    held = [{ where: "home", owner: "x", minutes: 25 }];
    expect(at(12)).toHaveLength(1); // a new hold alerts at once
    held = [{ where: "home", owner: "x", minutes: 20 }];
    expect(at(20)).toEqual(["heartbeat: locks home x 20 min; 6.3 GB free; last commit Alpha 12 min ago"]);
  });

  it("parses the page command and falls back to PEEP_HUB_JSON, then .peep/hub.json", () => {
    expect(parseArgs(["page", "x/hub.json", "--no-gh"], {})).toEqual({ command: "page", config: "x/hub.json", flags: { noGh: true, now: "", all: false, slot: false, close: false } });
    expect(parseArgs(["plan", "--all"], {})).toMatchObject({ command: "plan", flags: { all: true } });
    expect(parseArgs(["supervise", "--close"], {})).toMatchObject({ command: "supervise", flags: { close: true } });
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

describe("addDates", () => {
  it("reads every file's add date in one git call and skips untracked files", () => {
    const r = mkdtempSync(join(tmpdir(), "peep-add-"));
    const when = "2026-11-01T12:00:00Z";
    const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when };
    const git = (...a) => execFileSync("git", ["-C", r, ...a], { env });
    git("init", "-q", "-b", "main");
    writeFileSync(join(r, "A-1.md"), "x");
    git("add", "A-1.md");
    git("commit", "-qm", "one");
    writeFileSync(join(r, "A-2.md"), "x");
    const dates = addDates(r);
    expect(dates.get("A-1.md")).toBe(Date.parse("2026-11-01"));
    expect(dates.has("A-2.md")).toBe(false);
  });
});
