import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { agentBoard, checkLog, doneThisWeek, ghGate, groupSteps, ownerCommands, parseOwnerSteps, parseReport, progressExcerpt, readReports } from "./extras.mjs";
import { formatOwed, generate, owedSteps, plan } from "./hub.mjs";

process.env.PEEP_LOCK_HOME = mkdtempSync(join(tmpdir(), "peep-lock-home-")); // never this machine's live lock
const NOW = new Date("2026-12-13T12:00:00Z");
const tmp = () => mkdtempSync(join(tmpdir(), "peep-extras-"));
const pageText = (file) => {
  const html = readFileSync(file, "utf8");
  return html + gunzipSync(Buffer.from(JSON.parse(html.match(/<script id="hub-data" type="application\/json">(.*?)<\/script>/)[1]).z, "base64")).toString();
};

describe("page extras", () => {
  it("parses the one-line report and ignores bad files", () => {
    expect(parseReport("AV-164 | done | 2026-12-13 21:40 | 14 tests pass | with a pipe\nbody")).toEqual({ ticket: "AV-164", status: "done", time: "2026-12-13 21:40", last: "14 tests pass | with a pipe" });
    expect(parseReport("")).toBeNull();
    expect(parseReport("just prose")).toBeNull();
    const dir = tmp();
    writeFileSync(join(dir, "Hawk.md"), "HK-1 | red | 2026-12-13 20:00 | fast check red\n");
    writeFileSync(join(dir, "junk.md"), "nothing here\n");
    expect(Object.keys(readReports(dir))).toEqual(["Hawk"]);
    expect(readReports(join(dir, "missing"))).toEqual({});
  });

  it("takes the last progress lines and owner commands", () => {
    const t = "---\nid: X-1\n---\n# t\n\n## Progress\n\n- one\n- two\n- three\n- four\n\n## Checks\n1. open\n";
    expect(progressExcerpt(t)).toEqual(["two", "three", "four"]);
    expect(progressExcerpt("# no section")).toEqual([]);
    const o = "1. Install: `claude plugin install peep@peep-this`\n2. A word `thing`\n\n```\nsetx A B\n```\n";
    expect(ownerCommands(o)).toEqual(["setx A B", "claude plugin install peep@peep-this"]);
  });

  it("reads a check log, a gate from gh output, and a done list from git log", async () => {
    const repo = tmp();
    mkdirSync(join(repo, ".peep", "logs"), { recursive: true });
    expect(checkLog(repo, "check-fast")).toEqual({ state: "none" });
    writeFileSync(join(repo, ".peep", "logs", "check-fast.log"), "ok\nERROR 2 failing\n");
    writeFileSync(join(repo, ".peep", "logs", "check-full.log"), "ok\n");
    expect(checkLog(repo, "check-fast")).toMatchObject({ state: "red", line: "ERROR 2 failing" });
    expect(checkLog(repo, "check-full").state).toBe("green");

    const run = (cmd, args) => {
      if (args[0] === "remote") return "origin\n";
      if (args[0] === "pr") return JSON.stringify([
        { number: 4, title: "Bump x", author: { login: "dependabot[bot]" }, statusCheckRollup: [{ conclusion: "SUCCESS" }] },
        { number: 5, title: "Fix", author: { login: "me" }, statusCheckRollup: [{ conclusion: "FAILURE" }] },
      ]);
      throw Object.assign(new Error("x"), { stderr: "Branch not protected (HTTP 404)" });
    };
    const g = await ghGate(repo, async (...a) => run(...a));
    expect(g.prs.map((p) => p.ci)).toEqual(["green", "red"]);
    expect(g).toMatchObject({ dependabot: 1, protection: "off" });
    expect(await ghGate(repo, () => "")).toBeNull();
    const hung = async (c, a) => { if (a[0] === "remote") return "origin\n"; throw Object.assign(new Error("timed out"), { killed: true }); };
    expect(await ghGate(repo, hung)).toEqual({ prs: null, protection: "?", dependabot: 0 });

    const log = "abc1234\tAV-1: first\ndef5678\tAV-1: more\nfff0000\tAV-2: still open\nzzz1111\tchore: no id\n";
    const known = new Map([["AV-1", { status: "done", title: "First" }], ["AV-2", { status: "todo", title: "Two" }]]);
    expect(doneThisWeek(repo, NOW.getTime(), known, () => log)).toEqual([{ id: "AV-1", title: "First", hashes: ["abc1234", "def5678"] }]);
  });

  it("merges the run file with reports and hides a private repo's last line", () => {
    const b = agentBoard(
      [{ repo: "Alpha", ticket: "A-1", state: "working" }, { repo: "Wls", ticket: "W-1", state: "queued" }],
      { Alpha: { ticket: "A-1", status: "working", time: "t", last: "building" }, Wls: { ticket: "W-1", status: "queued", time: "t", last: "secret" }, Old: { ticket: "O-1", status: "done", time: "t", last: "fin" } },
      3,
      new Set(["Wls"]),
    );
    expect(b.rows.map((r) => [r.repo, r.last])).toEqual([["Alpha", "building"], ["Wls", ""], ["Old", "fin"]]);
    expect([b.running, b.queued, b.maxConcurrent]).toEqual([1, 1, 3]);
  });

  it("parses owner-step lines, groups them by place, and treats a ticket with Claude work left as partial", () => {
    const text = [
      "- [ ] Add the secret | open: https://github.com/o/r/settings/secrets/actions | run: `gh secret set X < clip` | as: owner | check: `gh secret list`",
      "- [x] Install | run: `npm i -g wrangler` | as: claude",
      "- [ ] Set the hook | open: https://dash.cloudflare.com/ | as: owner",
      "- [ ] Rework the slice builder",
    ].join("\n");
    const steps = parseOwnerSteps(text);
    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatchObject({ done: false, as: "owner", run: "gh secret set X < clip", check: "gh secret list" });
    expect(steps[1]).toMatchObject({ done: true, as: "claude" });
    expect(groupSteps(steps).map((g) => [g.place, g.steps.length])).toEqual([["GitHub", 1], ["Cloudflare", 2]]);

    const root = tmp();
    const file = (p, t) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), t); };
    file("alpha/tickets/A-1-x.md", `---\nid: A-1\ntitle: Mixed\nstatus: todo\nowed: you\ndepends: []\n---\n${text}\n`);
    file("alpha/tickets/A-2-y.md", "---\nid: A-2\ntitle: Only owner\nstatus: todo\ndepends: []\n---\n- [ ] Do it | run: `setx A B` | as: owner\n");
    writeFileSync(join(root, "hub.json"), JSON.stringify({ out: "out/Tickets.html", home: "home", projects: [{ name: "Alpha", repo: "alpha", priority: 1 }] }));
    const { model } = generate(join(root, "hub.json"), NOW, { live: () => false });
    expect(model.owed.map((o) => [o.id, !!o.partial])).toEqual([["A-1", true], ["A-2", false]].sort((a, b) => 0));
    const p = plan(model);
    expect(p.skipped.owed.map((t) => t.id)).toEqual(["A-2"]);
    expect(p.repos[0].tickets.map((t) => t.id)).toEqual(["A-1"]);
    expect(pageText(join(root, "out", "Tickets.html"))).toContain(`"run":"setx A B"`);
    const text2 = formatOwed(owedSteps(model));
    expect(text2).toContain("GitHub:");
    expect(text2).toContain("1. [owner] A-1 Add the secret | open: https://github.com/o/r/settings/secrets/actions");
    expect(formatOwed([])).toBe("No owner steps left.");
  });

  it("renders the sections, the stamp file, and keeps Welsh Labour to ids and titles", () => {
    const root = tmp();
    const file = (p, text, age = 1) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), text); utimesSync(join(root, p), new Date(NOW - age * 86400000), new Date(NOW - age * 86400000)); };
    file("alpha/tickets/A-1-x.md", "---\nid: A-1\ntitle: In flight\nstatus: in-progress\ndepends: []\n---\n## Progress\n- step one\n- step two\n", 5);
    file("alpha/tickets/A-2-y.md", "---\nid: A-2\ntitle: Owner step\nstatus: todo\nowed: you\ndepends: []\n---\n```\nsetx A B\n```\n");
    file("alpha/.peep/logs/check-fast.log", "ok\n");
    file("wls/tickets/W-1-z.md", "---\nid: W-1\ntitle: Strategy thing\nstatus: in-progress\nowed: you\ndepends: []\n---\n## Progress\n- secret detail\n```\nnpm run secret\n```\n");
    file("home/Runs/agents/Alpha.md", "A-1 | working | 2026-12-13 11:30 | writing tests\n");
    file("home/Runs/agents/Wls.md", "W-1 | working | 2026-12-13 11:30 | secret words\n");
    mkdirSync(join(root, "home", ".peep"), { recursive: true });
    writeFileSync(join(root, "home", ".peep", "hub-run.json"), JSON.stringify({ agents: [{ repo: "Alpha", ticket: "A-1", state: "working" }, { repo: "Wls", ticket: "W-1", state: "working" }] }));
    writeFileSync(join(root, "hub.json"), JSON.stringify({
      out: "out/Tickets.html", home: "home",
      projects: [{ name: "Alpha", repo: "alpha", priority: 1 }, { name: "Wls", repo: "wls", priority: 2, private: true }],
    }));
    const { model } = generate(join(root, "hub.json"), NOW);
    const html = pageText(join(root, "out", "Tickets.html"));
    expect(model.progress).toHaveLength(1);
    expect(model.progress[0]).toMatchObject({ id: "A-1", stale: true, days: 5 });
    expect(model.board.rows.map((r) => r.last)).toEqual(["writing tests", ""]);
    expect(html).toContain("setx A B");
    expect(html).not.toContain("secret detail");
    expect(html).not.toContain("npm run secret");
    expect(html).not.toContain("secret words");
    expect(readFileSync(join(root, "out", "Tickets.stamp.js"), "utf8")).toContain("2026-12-13T12:00:00.000Z");
  });
});
