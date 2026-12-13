(() => {
  const D = JSON.parse(document.getElementById("hub-data").textContent);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = $("#root");
  const q = new URLSearchParams(location.search);
  const dark = !matchMedia("(prefers-color-scheme: light)").matches;
  root.dataset.theme = q.get("theme") || (dark ? "dark" : "light");
  $("#theme").onclick = () => { root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; };

  const rows = () => $$(".t:not(.colh)");
  const copy = (text, el, label) => {
    try { navigator.clipboard.writeText(text); } catch {}
    if (!el) return;
    el.classList.add("copied");
    const old = el.textContent;
    el.textContent = "Copied";
    setTimeout(() => { el.classList.remove("copied"); el.textContent = label ?? old; }, 1200);
  };

  let slot = D.saturday ? "saturday" : "weekday";
  const ticked = [];
  const marks = new Map();

  function bars() {
    const jb = $("#jbar");
    jb.hidden = !ticked.length;
    if (ticked.length) {
      const cmd = `/peep:hub go ${ticked.join(" ")}`;
      $("code", jb).textContent = `Jump ${ticked.length}: ${cmd}`;
      jb.dataset.cmd = cmd;
      const w = [];
      const repos = [...new Set(ticked.map((i) => D.repoOf[i]))];
      const s = D.slots[slot];
      if (slot === "weekday" ? ticked.length > s.tickets || repos.length > s.repos : repos.length > s.repos) {
        w.push(`Bigger than the ${slot === "weekday" ? "evening" : "Saturday"} slot (${s.repos} repo${s.repos > 1 ? "s" : ""}${slot === "weekday" ? `, ${s.tickets} tickets` : ""}).`);
      }
      const busy = repos.filter((r) => D.busy.includes(r));
      if (busy.length) w.push(`Two agents in one repo: ${busy.join(", ")} already has one running.`);
      for (const i of ticked) {
        const waits = $(`.t[data-id="${CSS.escape(i)}"]`)?.dataset.waits;
        if (waits && !waits.split(",").some((x) => ticked.includes(x))) w.push(`${i} waits on ${waits}.`);
      }
      $(".warn", jb).textContent = w.join(" ");
    }
    const tb = $("#tbar");
    tb.hidden = !marks.size;
    if (marks.size) {
      const cmd = `/peep:hub triage apply ${[...marks].map(([i, m]) => `${i}=${m}`).join(" ")}`;
      $("code", tb).textContent = `Triage ${marks.size}: ${cmd}`;
      tb.dataset.cmd = cmd;
    }
  }

  document.addEventListener("click", (e) => {
    const t = e.target;
    const jump = t.closest(".jump");
    if (jump) return copy(jump.dataset.cmd, jump, jump.classList.contains("cp") ? jump.dataset.label ?? "Copy" : "Jump");
    const cp = t.closest("[data-copy]");
    if (cp) return copy(cp.closest(".bar2").dataset.cmd, cp, "Copy");
    const nb = t.closest(".nu > .btn");
    if (nb) return copy(nb.dataset.cmd, nb, nb.textContent);
    const mk = t.closest('[data-act="mark"]');
    if (mk) {
      const row = mk.closest(".t");
      const orig = row.dataset.mark;
      const cycle = [...new Set([orig, "do", "park", "drop"])];
      const cur = mk.dataset.cur ?? orig;
      const next = cycle[(cycle.indexOf(cur) + 1) % cycle.length];
      mk.dataset.cur = next;
      mk.className = `tg mkb ${next || "un"}`;
      mk.textContent = next || "untriaged";
      if (next === orig) marks.delete(row.dataset.id); else marks.set(row.dataset.id, next);
      mk.classList.toggle("changed", next !== orig);
      return bars();
    }
    const sb = t.closest("[data-slot]");
    if (sb && sb.tagName === "BUTTON") {
      slot = sb.dataset.slot;
      $$("button[data-slot]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.slot === slot));
      $$(".nu").forEach((n) => { n.hidden = n.dataset.slot !== slot; });
      return bars();
    }
    const chip = t.closest(".chipb[data-chip],.chipb[data-repo]");
    if (chip) {
      if (chip.dataset.repo) $$(".chipb[data-repo]").forEach((b) => b.setAttribute("aria-pressed", b === chip && b.getAttribute("aria-pressed") !== "true"));
      else chip.setAttribute("aria-pressed", chip.getAttribute("aria-pressed") !== "true");
      return filter();
    }
  });

  document.addEventListener("change", (e) => {
    const ck = e.target.closest(".ck");
    if (!ck) return;
    const row = ck.closest(".t");
    const id = row.dataset.id;
    const i = ticked.indexOf(id);
    if (ck.checked && i < 0) ticked.push(id);
    if (!ck.checked && i >= 0) ticked.splice(i, 1);
    row.classList.toggle("sel", ck.checked);
    bars();
  });

  $("#exp").onclick = () => $$("details.pj").forEach((d) => { d.open = true; });
  $("#col").onclick = () => $$("details.pj").forEach((d) => { d.open = false; });

  function filter() {
    const text = $("#q").value.trim().toLowerCase();
    const on = (k) => $(`.chipb[data-chip="${k}"]`).getAttribute("aria-pressed") === "true";
    const repo = $('.chipb[data-repo][aria-pressed="true"]')?.dataset.repo;
    const show = (el, untriaged) =>
      (!text || el.dataset.text.includes(text)) &&
      (!on("ready") || el.dataset.ready === "1") &&
      (!on("owed") || el.dataset.owed === "1") &&
      (!on("ip") || el.dataset.ip === "1") &&
      (!on("untriaged") || untriaged) &&
      (!repo || el.dataset.repo === repo);
    let any = 0;
    for (const r of rows()) {
      const mk = r.querySelector(".mkb");
      r.hidden = !show(r, !!mk && (mk.dataset.cur ?? r.dataset.mark) === "");
      if (!r.hidden) any++;
    }
    for (const o of $$(".o")) { o.hidden = !show(o, false) || on("untriaged"); }
    const side = (el) => (!text || el.dataset.text.includes(text)) && (!repo || el.dataset.repo === repo) && !on("owed") && !on("untriaged") && !on("ready");
    for (const el of $$(".ar,.gr,.pg,.dn")) el.hidden = !side(el);
    for (const sec of $$("#agents,#gates,#progress,#done")) {
      const kids = $$(".ar,.gr,.pg,.dn", sec);
      sec.hidden = kids.length > 0 && kids.every((k) => k.hidden);
    }
    for (const d of $$("details.pj")) {
      const n = $$(".t:not(.colh):not([hidden])", d).length;
      d.hidden = !n;
    }
    const ow = $("#owed");
    if (ow) ow.hidden = !$$(".o:not([hidden])", ow).length;
    $("#empty").hidden = any > 0;
  }
  $("#q").addEventListener("input", filter);

  let cur = -1;
  const visible = () => rows().filter((r) => !r.hidden && r.closest("details").open && !r.closest("details").hidden);
  function move(d) {
    const v = visible();
    if (!v.length) return;
    cur = Math.min(v.length - 1, Math.max(0, (v.indexOf($(".t.cur")) < 0 ? (d > 0 ? -1 : v.length) : v.indexOf($(".t.cur"))) + d));
    $$(".t.cur").forEach((r) => r.classList.remove("cur"));
    v[cur].classList.add("cur");
    v[cur].focus({ preventScroll: true });
    v[cur].scrollIntoView({ block: "nearest" });
  }
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== "checkbox";
    if (typing) { if (e.key === "Escape") e.target.blur(); return; }
    if (e.key === "/") { e.preventDefault(); $("#q").focus(); }
    else if (e.key === "j") move(1);
    else if (e.key === "k") move(-1);
    else if (e.key === "x") {
      const r = $(".t.cur");
      if (r) { const ck = $(".ck", r); ck.checked = !ck.checked; ck.dispatchEvent(new Event("change", { bubbles: true })); }
    } else if (e.key === "Enter" && e.target.tagName !== "BUTTON" && e.target.tagName !== "SUMMARY") {
      const r = $(".t.cur");
      if (r) copy($(".jump", r).dataset.cmd, $(".jump", r), "Jump");
    }
  });

  $$(".rise,details.pj").forEach((el, i) => el.style.setProperty("--i", i));

  const KEY = "peep-hub-state";
  function save() {
    const pressed = $$('.chipb[aria-pressed="true"]:not([data-slot])').map((b) => b.dataset.chip ? `c:${b.dataset.chip}` : `r:${b.dataset.repo}`);
    sessionStorage.setItem(KEY, JSON.stringify({ theme: root.dataset.theme, q: $("#q").value, pressed, open: $$("details.pj[open]").map((d) => d.dataset.repo), y: scrollY }));
  }
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    sessionStorage.removeItem(KEY);
    if (s) {
      root.dataset.theme = s.theme;
      $("#q").value = s.q;
      for (const b of $$(".chipb:not([data-slot])")) b.setAttribute("aria-pressed", s.pressed.includes(b.dataset.chip ? `c:${b.dataset.chip}` : `r:${b.dataset.repo}`));
      for (const d of $$("details.pj")) d.open = s.open.includes(d.dataset.repo);
      root.classList.add("restored");
      filter();
      scrollTo(0, s.y);
    }
  } catch {}

  // file:// pages cannot fetch, so the generator writes <page>.stamp.js and a script tag re-reads it.
  const stampUrl = location.pathname.replace(/\.html?$/, "") + ".stamp.js";
  setInterval(() => {
    if (document.hidden || !stampUrl.endsWith(".stamp.js")) return;
    const s = document.createElement("script");
    s.src = `${stampUrl}?t=${Date.now()}`;
    s.onload = () => { if (window.PEEP_STAMP && window.PEEP_STAMP !== D.stamp) { save(); location.reload(); } s.remove(); };
    s.onerror = () => s.remove();
    document.head.append(s);
  }, 15000);

  if (window.PX) PX.mount();
})();
