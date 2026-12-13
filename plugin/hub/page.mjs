import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const asset = (p) => readFileSync(here(p), "utf8").replace(/<\/script/gi, "<\\/script");
const font = (w) => readFileSync(here(`./assets/ibm-plex-mono-latin-${w}-normal.woff2`)).toString("base64");

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const POSE = { working: "working", done: "done", red: "worried", "needs you": "waiting", queued: "idle" };
const chick = (c, pose, s = 2) => `<canvas data-px="chick" data-pose="${POSE[pose] ?? "working"}" data-color="${c}" data-style="egg" data-s="${s}"></canvas>`;
const jump = (id) => `<button class="jump" data-cmd="/peep:hub go ${esc(id)}" title="Copy /peep:hub go ${esc(id)}" aria-label="Jump: copy /peep:hub go ${esc(id)}">Jump</button>`;
const stat = (s) => `<span class="st${/^(in-progress|doing|started)$/.test(s) ? " ip" : ""}">${esc(s === "in-progress" ? "in progress" : s || "?")}</span>`;
const stamp = (d) => d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

function status(r, minimal) {
  if (minimal) return "";
  return r.ready ? `<span class="tg rd">READY</span>` : `<span class="wt" title="waits on ${esc(r.waitsOn.join(", "))}">waits on ${esc(r.waitsOn.join(", "))}</span>`;
}

function row(r, p, colorOf) {
  const mark = r.agent ? `<span class="mk" title="agent on ${esc(r.id)}: ${esc(r.agent)}">${chick(colorOf, r.agent, 1)}</span>` : `<span class="mk"></span>`;
  const attrs = `id="${esc(r.anchor)}" data-id="${esc(r.id)}" data-repo="${esc(p.name)}" data-text="${esc((r.id + " " + r.title).toLowerCase())}" data-ready="${r.ready && !r.owed ? 1 : 0}" data-owed="${r.owed ? 1 : 0}" data-ip="${r.inProgress ? 1 : 0}" data-mark="${esc(r.triage ?? "")}" data-waits="${esc(r.waitsOn.join(","))}" tabindex="-1"`;
  const chk = `<input type="checkbox" class="ck" aria-label="Select ${esc(r.id)}">`;
  if (p.minimal) {
    return `<div class="t minimal${r.owed ? " you" : ""}" ${attrs}>${chk}<span class="id">${mark}${esc(r.id)}</span><span class="ti" title="${esc(r.title)}">${esc(r.title)}</span>${stat(r.status)}${jump(r.id)}</div>`;
  }
  const tg = `<button class="tg mkb ${r.triage || "un"}" data-act="mark" title="Click to cycle do, park, drop">${r.triage || "untriaged"}</button>`;
  return `<div class="t${r.agent ? " run" : ""}${r.owed ? " you" : ""}${r.ready ? "" : " blocked"}" ${attrs}>${chk}<span class="id">${mark}${esc(r.id)}</span><span class="ti" title="${esc(r.title)}">${esc(r.title)}</span><span class="stc">${stat(r.status)} ${status(r, false)}</span><span class="ag">${r.age}d</span><span class="dp" title="${esc(r.depends.join(", "))}">${esc(r.depends.join(", ")) || "-"}</span>${tg}${jump(r.id)}</div>`;
}

function project(p, i) {
  const n = p.rows.length;
  const ip = p.rows.filter((r) => r.inProgress).length;
  const ow = p.rows.filter((r) => r.owed).length;
  const rd = p.rows.filter((r) => r.ready && !r.owed && !r.inProgress).length;
  const un = p.rows.filter((r) => !r.triage).length;
  const pct = (k) => `${(k / n) * 100}%`;
  const counts = `<div class="cnt"><span><b>${n}</b> open</span><span class="ip${ip ? "" : " z"}"><b>${ip}</b> in progress</span><span class="${ow ? "owc" : "z"}"><b>${ow}</b> owed</span>${p.minimal ? "" : `<span class="un"><b>${un}</b> untriaged</span>`}</div>`;
  const bar = `<div class="bar" aria-hidden="true"><i class="a" style="width:${pct(ip)}"></i><i class="b" style="width:${pct(rd)}"></i><i class="c" style="flex:1"></i></div>`;
  const colh = p.minimal
    ? `<div class="t colh minimal"><span></span><span>id</span><span>title</span><span>status</span><span></span></div>`
    : `<div class="t colh"><span></span><span>id</span><span>title</span><span>status</span><span style="text-align:right">age</span><span>depends</span><span>triage</span><span></span></div>`;
  return `<details class="pj" data-repo="${esc(p.name)}"${i < 3 ? " open" : ""}><summary><span class="car"></span><span class="pj-n">${esc(p.name)}</span><span class="pj-p">P${p.priority} &middot; ${esc(p.status)}</span>${counts}</summary>${bar}${colh}${p.rows.map((r) => row(r, p, p.color)).join("")}${p.minimal ? `<div class="note">Rows here show id, title and status only.</div>` : ""}</details>`;
}

export function renderPage(m, now) {
  const all = m.projects.flatMap((p) => p.rows);
  const ip = all.filter((r) => r.inProgress).length;
  const untr = m.projects.filter((p) => !p.minimal).flatMap((p) => p.rows).filter((r) => !r.triage).length;
  const ready = all.filter((r) => r.ready && !r.owed).length;
  const saturday = now.getDay() === 6;
  const colorOf = Object.fromEntries(m.projects.map((p) => [p.name, p.color]));
  const titleOf = Object.fromEntries(all.map((r) => [r.id, r.title]));
  const chicks = m.agents.map((a) => `<div class="chick">${chick(colorOf[a.repo] ?? "yellow", a.state)}<div class="plank"></div><div class="lab"><b>${esc(a.repo)}</b><i>${esc(a.ticket)}</i></div></div>`).join("");
  const running = m.agents.filter((a) => a.state !== "done").length;
  const owed = m.owed
    .map((o) => `<div class="o${o.age > m.staleDays ? " old" : ""}" data-id="${esc(o.id)}" data-repo="${esc(o.repo)}" data-text="${esc((o.id + " " + o.title).toLowerCase())}" data-owed="1"><span class="id">${esc(o.id)}</span><span class="pj">${esc(o.repo)}</span><span class="ti">${esc(o.title)}</span><span class="age">${o.age}d</span>${jump(o.id)}</div>`)
    .join("");
  const strip = (slot) => {
    const list = m.picks[slot];
    const cards = list.map((c) => `<div class="pick" data-id="${esc(c.id)}"><span class="tg rd">READY</span><b>${esc(c.id)}</b><span class="pr">${esc(c.repo)}</span><span class="pt">${esc(c.title)}</span>${jump(c.id)}</div>`).join("");
    const cmd = `/peep:hub go ${list.map((c) => c.id).join(" ")}`;
    return `<div class="nu" data-slot="${slot}"${(slot === "saturday") === saturday ? "" : " hidden"}>${cards || '<span class="legend">Nothing ready to pick.</span>'}${list.length ? `<button class="btn" data-cmd="${esc(cmd)}" title="Copy ${esc(cmd)}">Jump all ${list.length}</button>` : ""}</div>`;
  };
  const chips = [["ready", "ready only"], ["owed", "owed"], ["untriaged", "untriaged"], ["ip", "in progress"]]
    .map(([k, l]) => `<button class="chipb" data-chip="${k}" aria-pressed="false">${l}</button>`).join("")
    + m.projects.map((p) => `<button class="chipb" data-repo="${esc(p.name)}" aria-pressed="false">${esc(p.name)}</button>`).join("");
  const data = JSON.stringify({ slots: m.slots, busy: m.busy, repoOf: Object.fromEntries(m.projects.flatMap((p) => p.rows.map((r) => [r.id, p.name]))), titleOf, saturday }).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Peep This - Ticket hub</title>
<style>
@font-face{font-family:'IBM Plex Mono';font-weight:400;src:url(data:font/woff2;base64,${font(400)}) format('woff2')}
@font-face{font-family:'IBM Plex Mono';font-weight:500;src:url(data:font/woff2;base64,${font(500)}) format('woff2')}
${asset("./hub.css")}
</style></head>
<body>
<div class="theme" id="root">
<div class="wrap">
  <div class="ps" id="head"><div class="ps-head"><span class="ps-title">Peep This &middot; Ticket hub</span><span class="gen">generated ${esc(stamp(now))}</span><button class="btn" id="theme" aria-label="Switch light or dark">Theme</button></div>
  <div class="row0"><div class="shelf"><div class="hub"><span class="bellb"><canvas data-px="bell" data-s="1"></canvas><b>${m.owed.length}</b></span><peep-bot size="48" state="${running ? "working" : "idle"}" color="yellow" hover="off"></peep-bot><div class="plank"></div><div class="lab"><b>hub</b><i>&nbsp;</i></div></div>
  ${chicks ? `<div class="chicks">${chicks}</div>` : ""}
  <div class="summary"><span><b>${all.length}</b> open</span><span><b>${ip}</b> in progress</span><span><b>${ready}</b> ready</span><span><b>${m.owed.length}</b> owed to you</span><span><b>${untr}</b> untriaged</span></div></div></div>
  ${m.agents.length ? `<div class="cap"><span class="name">hub</span><span>${running} agent${running === 1 ? "" : "s"} running, ${m.agents.map((a) => `${esc(a.repo)} ${esc(a.ticket)} ${esc(a.state)}${a.lastCommit ? " (" + esc(a.lastCommit) + ")" : ""}`).join("; ")}</span></div>` : ""}</div>
  <section class="ps" id="next"><div class="ps-head"><span class="ps-title grow">Next up</span><span class="ctl"><button class="chipb" data-slot="weekday" aria-pressed="${!saturday}">Weekday: ${m.slots.weekday.repos} ${m.slots.weekday.repos === 1 ? "repo" : "repos"}, ${m.slots.weekday.tickets} tickets</button><button class="chipb" data-slot="saturday" aria-pressed="${saturday}">Saturday: ${m.slots.saturday.repos} repos</button></span></div>${strip("weekday")}${strip("saturday")}</section>
  <div class="ctl find"><input id="q" type="search" placeholder="Search id or title ( / )" aria-label="Search tickets"><span class="chips">${chips}</span></div>
  ${m.owed.length ? `<section class="ps" id="owed"><div class="ps-head"><span class="ps-title grow">Owed to you</span><span class="legend">oldest first &middot; flagged after ${m.staleDays} days</span></div>${owed}</section>` : ""}
  <div class="ctl"><h3 style="margin-right:auto">Projects, priority order</h3><button class="btn" id="exp">Expand all</button><button class="btn" id="col">Collapse all</button></div>
  <div id="projects">${m.projects.map(project).join("")}</div>
  <div id="empty" hidden class="legend">No ticket matches.</div>
  <div class="keys legend">Keys: / search &middot; j k move &middot; x tick &middot; Enter Jump</div>
</div>
<div id="bars" aria-live="polite"><div class="bar2" id="jbar" hidden><code></code><span class="warn"></span><button class="btn" data-copy="j">Copy</button></div><div class="bar2" id="tbar" hidden><code></code><button class="btn" data-copy="t">Copy</button></div></div>
</div>
<script id="hub-data" type="application/json">${data}</script>
<script>${asset("../skills/goose/assets/peep.js")}</script><script>${asset("./assets/chick.js")}</script>
<script>${asset("./client.js")}</script>
</body></html>
`;
}
