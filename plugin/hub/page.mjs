import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ciWorkflow } from "../bin/ci-check.mjs";
import { COMMANDS, UNDECLARED } from "./extras.mjs";
import { machineLockHome } from "./lock.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const asset = (p) => readFileSync(here(p), "utf8").replace(/<\/script/gi, "<\\/script");
const LOCK = here("./lock.mjs").replace(/\\/g, "/");
const GATE = here("../bin/check-gate.mjs").replace(/\\/g, "/");
const RELEASE_GATE = here("../bin/release-gate.mjs").replace(/\\/g, "/");
const CI_CHECK = here("../bin/ci-check.mjs").replace(/\\/g, "/");

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-+|-+$/g, "");
const stamp = (d) => d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const statusOf = (r) => (r.inProgress ? "in progress" : (r.status || "open").replace(/-/g, " "));

/** Each ticket after the open tickets it depends on; otherwise the given order, and a cycle cannot loop. */
export function depOrder(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const placed = new Set();
  const out = [];
  const visit = (r, path) => {
    if (placed.has(r.id) || path.has(r.id)) return;
    path.add(r.id);
    for (const d of r.depends ?? []) if (byId.has(d)) visit(byId.get(d), path);
    placed.add(r.id);
    out.push(r);
  };
  for (const r of rows) visit(r, new Set());
  return out;
}

const counts = (rows) => ({ open: rows.length, inProgress: rows.filter((r) => r.inProgress).length, owed: rows.filter((r) => r.owed).length });

/** The left panel's projects with their status line, and each project's rows for the right panel. */
export function panelModel(m) {
  return m.projects.map((p) => ({
    name: p.name, slug: slug(p.name), ...counts(p.rows),
    rows: depOrder(p.rows).map((r) => ({ id: r.id, title: r.title, status: statusOf(r), who: r.owed ? "you" : "Claude" })),
  }));
}

const declared = (c) => c && c !== UNDECLARED && c !== "none";
const fastCheck = (p) => (declared(p.commands?.fastCheck) ? `the fast check (\`${p.commands.fastCheck}\`)` : `the repo's fast check (hub.json: ${p.commands?.fastCheck ?? UNDECLARED}; say so in the report, never guess one)`);
const releaseCmd = (p) => (p && declared(p.commands?.release) ? `\`${p.commands.release}\`` : "the declared release command");

/** The repo's four commands from hub.json, an undeclared one flagged. */
export const commandLine = (c) => `<span class="sl cmds">${Object.entries(COMMANDS).map(([k, label]) => (c[k] === UNDECLARED ? `<span class="bad"><b>${label}</b> undeclared</span>` : `<span><b>${label}</b> <code>${esc(c[k])}</code></span>`)).join("")}</span>`;

const fmt = (s) => (s >= 120 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`);

/** A repo's speed numbers (AV-219): red over the limit, "no data" when a number is missing. */
export const speedLine = (speed) => (speed?.length ? `<span class="sl cmds">${speed.map((s) => `<span class="${s.state === "red" ? "bad" : s.state === "nodata" ? "z" : ""}" title="${esc(s.limit === null ? "" : `limit ${fmt(s.limit)}`)}"><b>${esc(s.label)}</b> ${s.seconds === null ? "no data" : `${fmt(s.seconds)}${s.trend ? ` (${esc(s.trend)} wk)` : ""}${s.why ? ` ${esc(s.why)}` : ""}`}</span>`).join("")}</span>` : "");

function rules(m, p) {
  return [
    "Follow /peep:ticket <id> for each ticket. Take the recommended answer on every open decision, and record each one in the ticket under `## Decisions taken without a ruling`.",
    "Check the branch and `git status` first, and again before each commit in case a concurrent session moved it. One commit per ticket, staging only its hunks; never stage another session's work.",
    `Push to main once ${p ? fastCheck(p) : "each repo's fast check"} is green: commit, run node "${GATE}" -- <that check> (it stamps HEAD for the push guard), then push, and log a one-command revert.`,
    `Release or deploy on your own once the fast check and the release dry run are green: run node "${RELEASE_GATE}" -- <the release dry run> (the push guard lets the release or deploy through on that stamp), then ${releaseCmd(p)}, then ${p && declared(p.commands?.smoke) ? `the smoke check \`${p.commands.smoke}\`` : "the declared smoke check"}, and log a one-command rollback. A release or smoke that hub.json leaves undeclared or none is not run. Publisher revisions, repos whose setup says release: owner, and anything whose gate fails wait for the owner.`,
    ...(p && ciWorkflow(p.commands?.fullCheck) ? [`The full check is CI's workflow "${ciWorkflow(p.commands.fullCheck)}": run no suite locally. After pushing the green fast check, run node "${CI_CHECK}" "${ciWorkflow(p.commands.fullCheck)}" in the repo and close on its verdict (green passes; red fails; pending means wait and rerun; unknown is never green).`] : []),
    "Use Opus subagents for front-end, design or architectural work, and Sonnet for smaller, well-specified work.",
    "Do everything an agent can. Before leaving a step to the owner, try it: look for an existing token or login (gh auth status, wrangler whoami, .env files). Leave only what truly needs the owner (UAC, a device, a secret, a paid plan, a ruling) in the ticket as `owed: you`, with the exact `!` command.",
    `Workers edit and run only the fast check. Queue any build, full suite, re-ingest or record build for the orchestrator: node "${LOCK}" request "${p ? String(p.repo).replace(/\\/g, "/") : "<repo>"}" --name <job> --owner "${p ? p.name : "<project>"}/<ticket id>" --report .peep/reports/<ticket id>.md -- <command>; the orchestrator runs node "${LOCK}" drain, one job at a time under the machine-wide lock in ${machineLockHome().replace(/\\/g, "/")}.`,
    "End with a report under 15 lines: each ticket with its status, commit hash and decisive check line, screenshot paths for UI work, and the steps left for the owner.",
  ];
}

/** The prompt that works every open ticket in one project, in dependency order. */
export function projectPrompt(m, p) {
  const open = new Set(p.rows.map((r) => r.id));
  const list = depOrder(p.rows).map((r, i) => {
    const after = (r.waitsOn ?? []).filter((w) => open.has(w));
    const notes = [r.inProgress && "in progress: resume it", after.length && `after ${after.join(", ")}`, !after.length && r.waitsOn?.length && `marked ${r.waitsOn.join(", ")}`, r.owed && "owed to the owner: do every step an agent can first"].filter(Boolean);
    return `${i + 1}. ${r.id}${p.minimal ? "" : ` ${r.title}`}${notes.length ? ` (${notes.join("; ")})` : ""}`;
  });
  return [`Work every open ticket in ${p.name}, in this order (dependency order). Repo: ${String(p.repo).replace(/\\/g, "/")}. Tickets folder: ${p.tickets}.`, "", ...list, "", ...rules(m, p)].join("\n");
}

/** The prompt for every project at once, run from the vault through the hub. */
export function allPrompt(m) {
  const lists = m.projects.map((p) => `- ${p.name} (${String(p.repo).replace(/\\/g, "/")}): ${depOrder(p.rows).map((r) => r.id).join(", ")}`);
  return ["/peep:hub go-all", "", "Work every open ticket in every project below, one session per repo, each list in dependency order:", ...lists, "", ...rules(m, null)].join("\n");
}

const line = (c) => `<span class="sl"><span><b>${c.open}</b> open</span><span${c.inProgress ? "" : ' class="z"'}><b>${c.inProgress}</b> in progress</span><span${c.owed ? "" : ' class="z"'}><b>${c.owed}</b> owed to you</span></span>`;

const count = (n, label, warn) => `<span class="${n ? (warn ? "bad" : "") : "z"}"><b>${n}</b> ${label}</span>`;
const when = (iso) => (iso ? esc(stamp(new Date(iso))) : "never");

/** The Hawk panel: freshness per site, worst stale sources, server runs, held refreshes, API spend. */
export function hawkPanel(h) {
  const fresh = h.stale
    ? h.stale.sites.map((s) => `<div class="hr"><span class="hn">${esc(s.site)}</span><span class="sl">${count(s.fresh, "fresh")}${count(s.stale, "stale", true)}${count(s.noProbe, "no probe")}</span></div>`).join("")
      + (h.stale.worst.length ? `<h3>Most behind</h3>${h.stale.worst.map((w) => `<div class="hr hw"><span class="lag">${w.lag}d</span><span class="ti" title="${esc(w.name)}">${esc(w.name)}</span><span class="hsite">${esc(w.site)}</span></div>`).join("")}` : "")
    : `<p class="hx">No freshness check yet</p>`;
  const runs = h.timers === null ? `<p class="hx bad">Server not answering</p>`
    : h.timers.length ? h.timers.map((t) => `<div class="hr"><span class="hn">${esc(t.unit)}</span><span class="sl"><span>next <b>${when(t.next)}</b></span><span>last ${when(t.last)}</span></span></div>`).join("")
    : `<p class="hx">No Hawk timers on the server</p>`;
  const held = h.held === null ? `<p class="hx">Hawk database unreadable</p>`
    : h.held.length ? h.held.map((x) => `<div class="hr"><span class="ti">${esc(x)}</span></div>`).join("") : `<p class="hx">Nothing held</p>`;
  const { usd, cap } = h.spend;
  const pct = usd === null ? 0 : Math.min(100, (usd / cap) * 100);
  const spend = usd === null ? `<p class="hx bad">Spend log unreadable</p>`
    : `<div class="hr"><span class="sl"><span><b>$${usd.toFixed(2)}</b> of $${cap} this month</span></span></div><div class="bar${pct >= 75 ? " bad" : ""}"><span style="width:${pct.toFixed(1)}%"></span></div>`;
  return `<aside class="hawk" aria-label="Hawk"><div class="mh"><h2>Hawk</h2><span class="sl">${h.stale ? `checked ${when(h.stale.at)}` : ""}</span></div>`
    + `<h3>Freshness</h3>${fresh}<h3>Server runs</h3>${runs}<h3>Held</h3>${held}<h3>API spend</h3>${spend}</aside>`;
}

export function renderPage(m, now) {
  const panels = panelModel(m);
  const total = counts(m.projects.flatMap((p) => p.rows));
  const tickets = {};
  for (const [i, p] of m.projects.entries()) {
    for (const r of p.rows) {
      const steps = r.steps.filter((s) => !s.done).map((s) => ({ as: s.as, what: s.what, run: s.run, open: s.open }));
      tickets[`${panels[i].slug}/${r.id}`] = {
        id: r.id, title: r.title, status: statusOf(r), who: r.owed ? "you" : "Claude", age: r.age, deps: r.depends, waits: r.waitsOn,
        steps, cmds: steps.length ? [] : r.commands, lead: r.lead ?? "", checks: r.checks ?? [], file: r.file ? pathToFileURL(r.file).href : "",
      };
    }
  }
  const prompts = { all: allPrompt(m), ...Object.fromEntries(panels.map((x, i) => [x.slug, projectPrompt(m, m.projects[i])])) };
  // Ticket text and prompts are gzipped to keep the page under 100 KB; client.js inflates them with DecompressionStream.
  const data = JSON.stringify({ stamp: now.toISOString(), z: gzipSync(JSON.stringify({ tickets, prompts }), { level: 9 }).toString("base64") });
  const nav = [`<a class="pj" href="#all" data-p="all"><span class="pn">All projects</span>${line(total)}</a>`,
    ...panels.map((x) => `<a class="pj" href="#${esc(x.slug)}" data-p="${esc(x.slug)}"><span class="pn">${esc(x.name)}</span>${line(x)}</a>`)].join("");
  const sections = panels.map((x, i) => `<section class="tk" data-p="${esc(x.slug)}"><div class="mh"><h2>${esc(x.name)}</h2>${line(x)}<button class="ghost" data-prompt="${esc(x.slug)}">Copy prompt</button>${m.projects[i].commands ? commandLine(m.projects[i].commands) : ""}${speedLine(m.projects[i].speed)}</div>${x.rows.map((r) => `<a class="r${r.who === "you" ? " you" : ""}" href="#${esc(x.slug)}/${esc(r.id)}"><span class="id">${esc(r.id)}</span><span class="ti">${esc(r.title)}</span><span class="st">${esc(r.status)}</span><span class="who">${r.who}</span></a>`).join("")}</section>`).join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tickets</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Lora:wght@600&display=swap">
<script>document.documentElement.dataset.theme=new URLSearchParams(location.search).get("theme")||sessionStorage.getItem("peep-theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")</script>
<style>
${asset("./hub.css")}
</style></head>
<body>
<header class="top"><h1>Tickets</h1><span class="meta">${total.open} open &middot; ${total.inProgress} in progress &middot; ${total.owed} owed to you &middot; ${m.lock ? `heavy job: ${esc(m.lock.owner)}${m.lock.minutes != null ? `, ${m.lock.minutes} min` : ""} &middot; ` : ""}${esc(stamp(now))}${m.summary ? ` &middot; <a href="${esc(pathToFileURL(m.summary).href)}">last run summary</a>` : ""}</span><button class="primary" data-prompt="all">Copy prompt for all</button><button class="ghost" id="theme" aria-label="Switch light or dark">Theme</button></header>
<div class="cols${m.hawk ? " with-hawk" : ""}">
<nav class="side" aria-label="Projects">${nav}</nav>
${m.hawk ? hawkPanel(m.hawk) : ""}
<main class="main" id="main">
<div id="list"><a class="back back-p" href="#">Projects</a><div class="mh" id="allh"><h2>All open tickets</h2></div>${sections}</div>
<article id="ticket" hidden></article>
</main>
</div>
<script id="hub-data" type="application/json">${data}</script>
<script>${asset("./client.js")}</script>
</body></html>
`;
}
