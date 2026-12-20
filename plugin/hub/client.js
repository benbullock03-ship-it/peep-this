(async () => {
  const raw = JSON.parse(document.getElementById("hub-data").textContent);
  const bytes = Uint8Array.from(atob(raw.z), (c) => c.charCodeAt(0));
  const D = { stamp: raw.stamp, ...(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json()) };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const narrow = matchMedia("(max-width: 760px)");

  $("#theme").onclick = () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    sessionStorage.setItem("peep-theme", root.dataset.theme);
  };

  const fallback = (text) => {
    const a = Object.assign(document.createElement("textarea"), { value: text });
    a.style.cssText = "position:fixed;opacity:0";
    document.body.append(a);
    a.select();
    try { document.execCommand("copy"); } catch {}
    a.remove();
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-prompt]");
    const text = b && D.prompts[b.dataset.prompt];
    if (!text) return;
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => fallback(text));
    else fallback(text);
    b.dataset.label ??= b.textContent;
    b.textContent = "Copied";
    clearTimeout(b.timer);
    b.timer = setTimeout(() => { b.textContent = b.dataset.label; }, 2000);
  });

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  let lastList = "all";

  function ticket(t) {
    const a = $("#ticket");
    const back = el("a", "back", "Back to the list");
    back.href = `#${lastList}`;
    const h = el("h2");
    h.tabIndex = -1;
    h.append(el("span", "id", t.id), " ", t.title);
    const facts = el("dl", "facts");
    const fact = (k, v) => facts.append(el("dt", null, k), el("dd", null, v));
    fact("Status", t.status);
    fact("Waits on", t.who);
    fact("Age", `${t.age} day${t.age === 1 ? "" : "s"}`);
    fact("Depends on", t.deps.join(", ") || "nothing");
    if (t.waits.length) fact("Blocked by", t.waits.join(", "));
    a.replaceChildren(back, h, facts);
    if (t.steps.length || t.cmds.length) {
      const ul = el("ul", "steps");
      for (const s of t.steps) {
        const li = el("li", null, `${s.as === "claude" ? "Claude" : "You"}: ${s.what || "step"}`);
        if (s.run) li.append(el("code", null, s.run));
        if (/^https?:\/\//.test(s.open)) { const o = el("a", null, s.open); o.href = s.open; o.target = "_blank"; o.rel = "noopener"; li.append(" ", o); }
        ul.append(li);
      }
      for (const c of t.cmds) { const li = el("li"); li.append(el("code", null, c)); ul.append(li); }
      a.append(el("h3", null, "Owner steps"), ul);
    }
    if (t.checks.length) {
      const ul = el("ul", "checks");
      for (const c of t.checks) ul.append(el("li", null, c.replace(/^[-*]\s+/, "")));
      a.append(el("h3", null, "Checks"), ul);
    }
    if (t.lead) a.append(el("h3", null, "Ticket"), el("p", "body", t.lead));
    if (t.file) { const f = el("a", "file", "Open the whole ticket file"); f.href = t.file; a.append(f); }
    h.focus({ preventScroll: true });
  }

  function show() {
    const [p = "", id] = decodeURIComponent(location.hash.slice(1)).split("/");
    const sel = p || (narrow.matches ? "" : "all");
    const t = id && D.tickets[`${p}/${id}`];
    if (sel && !t) lastList = sel;
    root.dataset.view = !sel ? "projects" : t ? "ticket" : "tickets";
    for (const a of $$(".pj")) if (a.dataset.p === sel) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    for (const s of $$(".tk")) s.hidden = sel !== "all" && s.dataset.p !== sel;
    $("#allh").hidden = sel !== "all";
    $("#list").hidden = !!t;
    $("#ticket").hidden = !t;
    if (t) ticket(t);
    $("#main").scrollTop = 0;
  }
  addEventListener("hashchange", show);
  narrow.addEventListener("change", show);
  show();

  // file:// pages cannot fetch, so the generator writes <page>.stamp.js and a script tag re-reads it.
  const stampUrl = location.pathname.replace(/\.html?$/, "") + ".stamp.js";
  setInterval(() => {
    if (document.hidden || !stampUrl.endsWith(".stamp.js")) return;
    const s = document.createElement("script");
    s.src = `${stampUrl}?t=${Date.now()}`;
    s.onload = () => { if (window.PEEP_STAMP && window.PEEP_STAMP !== D.stamp) location.reload(); s.remove(); };
    s.onerror = () => s.remove();
    document.head.append(s);
  }, 15000);
})();
