// Goose report renderer: one template, three kinds (map, health, topic). Reads the JSON in #report.
// Adapted from design/goose-report/report.js: links between areas that are not in neighbouring columns run under the target's row.
(() => {
  const D = JSON.parse(document.getElementById('report').textContent);
  const KINDS = { map: ['Code map', 'map.html'], health: ['Repo health', 'health.html'], topic: ['Custom topic', 'topic.html'] };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const code = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  const peep = (p, size) => `<peep-bot state="${p.state}" color="${p.color}" accessory="${p.acc}" size="${size}"></peep-bot>`;
  const needs = (id, edges) => edges.filter((e) => e[0] === id).map((e) => e[1]);
  const usedBy = (id, edges) => edges.filter((e) => e[1] === id).map((e) => e[0]);

  const base = (f) => f.split('/').pop();
  const SMALL = { w: 120, mid: 57, low: 84, h: 78 }, BIG = { w: 180, mid: 57, low: 154, h: 148 };

  // Map cards carry the concept's card (purpose, key files, entry points, counts); topic slices keep the small card.
  function area(a, sessions, tag, style) {
    const here = sessions.filter((p) => p.area === a.id);
    const blocks = Array.from({ length: Math.min(16, Math.ceil(a.files / 3)) }, (_, i) => `<i${i < (a.editing || 0) ? ' class="on"' : ''}></i>`).join('');
    const label = `${a.id}, ${a.files} files` + (here.length ? `, ${here.length} session${here.length > 1 ? 's' : ''} editing` : '');
    const card = a.purpose != null ? `<p class="gp">${esc(a.purpose)}</p><p class="gk">${(a.key || []).map((f) => esc(base(f))).join(' · ')}</p>
      <p class="ge">${a.entries?.length ? esc(a.entries.slice(0, 2).map((e) => e.split(' ').pop()).join(', ')) + (a.entries.length > 2 ? ` +${a.entries.length - 2}` : '') : 'no entry points'}</p>
      <p class="gc">needs ${a.needs.length} · used by ${a.usedBy.length}</p>` : '';
    return `<${tag} class="gnode${card ? ' big' : ''}${here.some((p) => p.state === 'waiting') ? ' att' : ''}" data-id="${esc(a.id)}"${style ? ` style="${style}"` : ''}${tag === 'button' ? ` aria-label="${esc(label)}"` : ''}>
      <div class="gstand">${here.slice(0, 2).map((p) => peep(p, 32)).join('')}</div><span class="gplank"></span>
      <div class="gcard"><div class="gn">${esc(a.id)}<span>${a.files}</span></div><div class="gfiles">${blocks}</div>${card}</div></${tag}>`;
  }

  function drawn(areas, edges, sessions, pitch, pad, rowPitch, tag, guesses = [], G = SMALL) {
    const at = {};
    let html = areas.map((a) => { const x = pad + a.col * pitch, y = pad + a.row * rowPitch; at[a.id] = { x, y, r: a.row, c: a.col }; return area(a, sessions, tag, `left:${x}px;top:${y}px`); }).join('');
    let cls = 'gedge';
    const seg = (x, y, w, h, a, b) => { html += `<span class="${cls}" data-a="${esc(a)}" data-b="${esc(b)}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></span>`; };
    const hseg = (xa, xb, y, a, b) => seg(Math.min(xa, xb), y, Math.abs(xb - xa) + 2, 2, a, b);
    const vseg = (x, ya, yb, a, b) => seg(x, Math.min(ya, yb), 2, Math.abs(yb - ya) + 2, a, b);
    let far = 0, lane = 0;
    const line = ([a, b]) => {
      const A = at[a], B = at[b];
      if (!A || !B) return;
      const x1 = A.x + G.w, y1 = A.y + G.mid + (lane % 4) * 4, y2 = B.y + G.mid + (lane % 4) * 4, mx = x1 + 12 + (lane++ % 8) * ((pitch - G.w - 30) / 8);
      if (B.c - A.c === 1) { hseg(x1, mx, y1, a, b); vseg(mx, y1, y2, a, b); hseg(mx, B.x, y2, a, b); }
      else {
        const gy = B.y + G.low + (far % 3) * 4, bx = B.x - 14 - (far % 3) * 4;
        far++;
        hseg(x1, mx, y1, a, b); vseg(mx, y1, gy, a, b); hseg(mx, bx, gy, a, b); vseg(bx, gy, y2, a, b); hseg(bx, B.x, y2, a, b);
      }
      seg(B.x - 6, y2 - 2, 6, 6, a, b);
    };
    edges.forEach(line);
    cls = 'gedge guess';
    guesses.forEach(line);
    const w = 2 * pad + Math.max(0, ...areas.map((a) => a.col)) * pitch + G.w, h = 2 * pad + Math.max(0, ...areas.map((a) => a.row)) * rowPitch + G.h + (far ? 16 : 0);
    return { html, w, h };
  }

  function map() {
    const S = D.sessions, guesses = D.guesses || [], g = drawn(D.areas, D.edges, S, 260, 20, 184, 'button', guesses, BIG);
    const chips = (ids) => ids.length ? `<div class="go-chips">${ids.map((i) => `<span class="go-chip">${esc(i)}</span>`).join('')}</div>` : '';
    return `${D.offer ? `<p class="go-none go-offer">${code(D.offer)}</p>` : ''}
      ${guesses.length ? `<label class="go-toggle"><input type="checkbox" id="guesses"> Show guesses (${guesses.length} links graphify inferred, not extracted)</label>` : ''}
      <div class="go-mapwrap">
      <div class="go-mapbox"><div class="go-map" id="map" style="width:${g.w}px;height:${g.h}px">${g.html}</div></div>
      <div class="go-list">${D.areas.map((a) => { const n = needs(a.id, D.edges), u = usedBy(a.id, D.edges);
        return `<div class="go-arow">${area(a, S, 'button')}<div class="go-needs"><span>${n.length ? 'needs' : 'needs nothing'}</span>${chips(n)}<span>${u.length ? 'used by' : 'used by nothing'}</span>${chips(u)}</div></div>`; }).join('')}</div>
      <div class="go-side"><section class="go-pin" id="pin" hidden></section><h2 class="go-h">Sessions on the map</h2>${S.length ? S.map((p) => `<div class="go-sess st-${p.state}"><span class="who">${peep(p, 32)}<span class="go-plank"></span></span><span class="nm">${esc(p.name)}<small>on ${esc(p.area)}</small></span><span class="go-state">${p.state}</span></div>`).join('')
        : '<p class="go-none">No sessions are editing this repo right now. The map still shows what needs what.</p>'}</div></div>`;
  }

  // The pinned concept: its files, strongest named calls each way, and the concepts it touches.
  function pinned(a) {
    const touches = [...new Set([...a.needs, ...a.usedBy])];
    const calls = (xs, out) => xs.length ? `<ul class="go-files">${xs.map((x) => `<li>${out ? `${esc(x.name)} <span>→ ${esc(x.concept)} · ${esc(base(x.file))}</span>` : `<span>${esc(x.concept)} · ${esc(base(x.file))}${x.n > 1 ? ` +${x.n - 1}` : ''} →</span> ${esc(x.name)}`}</li>`).join('')}</ul>` : '<p class="go-m">none</p>';
    return `<header><h2>${esc(a.id)}</h2><button type="button" class="go-unpin" aria-label="Unpin ${esc(a.id)}">×</button></header><p class="go-m">${esc(a.purpose)}</p>
      ${a.entries.length ? `<h3 class="go-h">Entry points</h3><p class="go-m">${esc(a.entries.join(', '))}</p>` : ''}
      <h3 class="go-h">Calls out</h3>${calls(a.callsOut, true)}<h3 class="go-h">Called from</h3>${calls(a.callsIn, false)}
      <h3 class="go-h">Touches</h3>${touches.length ? `<div class="go-chips">${touches.map((t) => `<button type="button" class="go-chip" data-pin="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '<p class="go-m">nothing</p>'}
      <h3 class="go-h">Files (${a.fileList.length})</h3><ul class="go-files">${a.fileList.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`;
  }

  // Modules stacked as boxes, imports as right-angled links in their own lanes ending in a square; the deepened module is one thick box.
  function diagram(g, label, deep) {
    const bw = 150, x = 4;
    let y = 4;
    const at = (g.nodes || []).map((name, i) => { const h = i === deep ? 36 : 22, b = { y, h, name }; y += h + 10; return b; });
    const mid = (b) => b.y + b.h / 2;
    const boxes = at.map((b, i) => `<rect class="dg-box${i === deep ? ' dg-deep' : ''}" x="${x}" y="${b.y}" width="${bw}" height="${b.h}"/><text class="dg-t" x="${x + 8}" y="${mid(b) + 4}">${esc(b.name.length > 19 ? b.name.slice(0, 18) + '…' : b.name)}</text>`).join('');
    const links = (g.edges || []).filter(([a, b]) => at[a] && at[b] && a !== b).map(([a, b], n) => {
      const x1 = x + bw + (a === deep ? 3 : 1), lx = x + bw + 12 + n * 10, ya = mid(at[a]), yb = mid(at[b]) + 4;
      return `<path class="dg-ln" d="M${x1} ${ya}H${lx}V${yb}H${x + bw + 8}"/><rect class="dg-end" x="${x + bw + 3}" y="${yb - 3}" width="6" height="6"/>`;
    }).join('');
    const said = (g.edges || []).map(([a, b]) => `${g.nodes[a]} needs ${g.nodes[b]}`).join('; ');
    return `<figure class="go-dg"><figcaption>${label}</figcaption><svg viewBox="0 0 230 ${Math.max(y, 30)}" width="230" height="${Math.max(y, 30)}" role="img" aria-label="${esc(`${label}: ${(g.nodes || []).join(', ')}${said ? '. ' + said : ''}`)}">${boxes}${links}</svg></figure>`;
  }

  const SIGNALS = [['hot', 'in a 30-day hot spot'], ['concentrates', 'deletion test concentrates'], ['tests', 'tests get a better surface']];
  const BADGE = { Strong: 'strong', 'Worth exploring': 'worth', Speculative: 'spec' };

  function rec(r, i) {
    const benefits = r.benefits ? `<dl class="go-ben">${[['locality', 'Locality'], ['leverage', 'Leverage'], ['tests', 'Tests']].filter(([k]) => r.benefits[k]).map(([k, n]) => `<dt>${n}</dt><dd>${code(r.benefits[k])}</dd>`).join('')}</dl>`
      : `<ul class="go-wins">${(r.wins || []).map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`;
    return `<article class="go-rec" id="rec-${i}"><header><h3>${esc(r.name)}</h3><span class="go-badge ${BADGE[r.badge] || 'spec'}">${esc(r.badge)}</span></header>
      ${r.signals ? `<ul class="go-sig">${SIGNALS.map(([k, t]) => `<li${r.signals[k] ? ' class="on"' : ''}><i></i>${r.signals[k] ? '' : 'not '}${t}</li>`).join('')}</ul>` : ''}
      <div class="go-dgs">${diagram(r.before || {}, 'Before', -1)}${diagram(r.after || {}, 'After', r.after?.deep ?? -1)}</div>
      <dl class="go-recdl"><dt>Files</dt><dd><ul class="go-files">${(r.files || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul></dd>
        <dt>Problem</dt><dd>${code(r.problem)}</dd><dt>Solution</dt><dd>${code(r.solution || r.fix)}</dd><dt>Benefits</dt><dd>${benefits}</dd></dl>
      ${r.adr ? `<p class="go-adr"><b>ADR</b>${code(r.adr)}</p>` : ''}
      <details class="go-fold"><summary>Explain like I'm 5</summary><div class="go-ex">${r.hurts ? `<p>${code(r.hurts)}</p>` : ''}${r.lesson ? `<p><b>${esc(r.patternName)}.</b> ${esc(r.lesson)} ${esc(r.patternWhy || '')}</p>` : ''}<p class="go-eli5">${esc(r.eli5 || '')}</p>${r.source ? `<span class="src">Source: ${esc(r.source).replace(/\*([^*]+)\*/g, '<i>$1</i>')}</span>` : ''}</div></details>
      <div class="go-prompt"><div class="go-ph"><span class="go-h">Fix prompt</span><button type="button" class="go-copy" data-i="${i}">Copy prompt</button><span class="go-copied" role="status" aria-live="polite"></span></div><pre>${esc(r.prompt)}</pre></div></article>`;
  }

  function health() {
    const row = (f) => `<li><span class="go-path">${esc(f.path)}</span>${f.num ? `<span class="go-num">${esc(f.num)}</span>` : ''}${f.tk ? `<span class="go-tk${f.blocked ? ' blocked' : ''}">${esc(f.tk)}</span>` : ''}${f.bar ? `<span class="go-bar${f.bar >= 9 ? ' red' : f.bar >= 7 ? ' amb' : ''}"><i style="--n:${f.bar}"></i></span>` : ''}<small>${esc(f.small)}</small></li>`;
    const recs = D.recs.map((r, i) => [r, i]), main = recs.filter(([r]) => r.badge !== 'Speculative'), long = recs.filter(([r]) => r.badge === 'Speculative');
    const top = D.top && D.recs[D.top.index];
    return `<div class="go-grid">${D.cards.map((c) => `<section class="go-card"><header><h2>${esc(c.title)}</h2><span class="go-n${c.rows.length ? '' : ' ok'}">${c.rows.length || 'clear'}</span></header>${c.rows.length ? `<ul class="go-rows">${c.rows.map(row).join('')}</ul>` : `<p class="go-clearline"><i class="go-ok"></i>${esc(c.clear)}</p>`}</section>`).join('')}</div>
      ${main.length ? `<h2 class="go-h">Recommendations</h2><div class="go-recs">${main.map(([r, i]) => rec(r, i)).join('')}</div>` : ''}
      ${top ? `<section class="go-top"><h2 class="go-h">Top recommendation</h2><p><a href="#rec-${D.top.index}">${esc(top.name)}</a> ${code(D.top.why)}</p></section>` : ''}
      ${long.length ? `<details class="go-fold go-long"><summary>Long shots (${long.length})</summary><div class="go-recs">${long.map(([r, i]) => rec(r, i)).join('')}</div></details>` : ''}`;
  }

  function topic() {
    const g = drawn(D.slice.areas.map(({ purpose, ...a }) => a), D.slice.edges, D.sessions || [], 164, 12, 104, 'div');
    return `<div><h1 class="go-q">${esc(D.question)}</h1><p class="go-asked">${esc(D.asked)}</p></div>
      <div class="go-topic"><article class="go-ans"><div class="go-short"><h2 class="go-h">In short</h2><p>${code(D.short)}</p></div>${D.answer.map((b) => b.h ? `<h2>${esc(b.h)}</h2>` : `<p>${code(b.p)}</p>`).join('')}</article>
      <aside class="go-aside"><h2 class="go-h">Files involved</h2><ul class="go-rows" style="border:2px solid var(--ps-edge)">${D.files.map((f) => `<li><span class="go-path">${esc(f.path)}</span><small>${esc(f.why)}</small></li>`).join('')}</ul>
      <h2 class="go-h">On the map</h2><div class="go-slice" style="height:${g.h}px">${g.html}</div><p class="go-none">${esc(D.slice.note)} <a href="map.html">Open the whole map</a></p></aside></div>`;
  }

  const body = { map, health, topic }[D.kind]();
  const legend = D.kind === 'map' ? '<span class="wide"><i class="ln"></i>needs, ends at the concept needed</span><span><i class="sq"></i>3 files</span><span><i class="sq on"></i>being edited</span><span>click a concept to pin it</span>' : '';
  document.getElementById('go').innerHTML = `<div class="go-win">
    <header class="go-head"><span class="go-title"><span class="fl"></span>Goose · ${KINDS[D.kind][0]}</span><span class="go-sub"><b>${esc(D.repo)}</b></span><span class="go-sub">${esc(D.date)}</span><span class="go-sub">${esc(D.commit)}</span></header>
    <nav class="go-tabs" aria-label="Reports">${Object.entries(KINDS).map(([k, [name, href]]) => `<a href="${href}"${k === D.kind ? ' aria-current="page"' : ''}>${name}</a>`).join('')}</nav>
    <main class="go-main">${D.lead ? `<div class="go-lead"><span class="go-perch">${peep({ state: D.peep || 'idle', color: 'yellow', acc: 'none' }, 48)}<span class="go-plank"></span></span><div class="go-bub">${esc(D.lead)}</div></div>` : ''}${body}</main>
    <footer class="go-foot">${legend}${D.foot.map((t) => `<span>${esc(t)}</span>`).join('')}<span>made by /peep:goose</span></footer></div>`;

  const m = document.getElementById('map');
  if (m) {
    const pin = document.getElementById('pin');
    let held = null;
    const mark = (id) => {
      id = id || held;
      const near = id ? new Set([id, ...needs(id, D.edges), ...usedBy(id, D.edges)]) : null;
      m.querySelectorAll('.gnode').forEach((n) => { n.classList.toggle('dim', !!near && !near.has(n.dataset.id)); n.classList.toggle('hot', n.dataset.id === id); n.classList.toggle('sel', n.dataset.id === held); });
      m.querySelectorAll('.gedge').forEach((s) => { const on = s.dataset.a === id || s.dataset.b === id; s.classList.toggle('hot', on); s.classList.toggle('dim', !!id && !on); });
    };
    const hold = (id) => {
      held = held === id ? null : id;
      const a = D.areas.find((x) => x.id === held);
      pin.hidden = !a;
      pin.innerHTML = a ? pinned(a) : '';
      pin.querySelectorAll('[data-pin]').forEach((b) => { b.onclick = () => hold(b.dataset.pin); });
      pin.querySelector('.go-unpin')?.addEventListener('click', () => hold(held));
      mark(null);
    };
    m.querySelectorAll('.gnode').forEach((n) => { n.onmouseenter = n.onfocus = () => mark(n.dataset.id); n.onmouseleave = n.onblur = () => mark(null); });
    document.querySelectorAll('.gnode[data-id]').forEach((n) => { n.addEventListener('click', () => hold(n.dataset.id)); });
    document.getElementById('guesses')?.addEventListener('change', (e) => m.classList.toggle('show-guesses', e.target.checked));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && held) hold(held); });
  }

  // file:// pages may lack navigator.clipboard; fall back to a selected textarea.
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => true, () => false) ?? Promise.resolve(false);
  document.querySelectorAll('.go-copy').forEach((b) => {
    b.onclick = async () => {
      const text = D.recs[b.dataset.i].prompt;
      let ok = await copy(text);
      if (!ok) { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); }
      const s = b.parentElement.querySelector('.go-copied');
      s.textContent = ok ? 'Copied' : 'Select the text below and copy it';
      setTimeout(() => { s.textContent = ''; }, 2000);
    };
  });
})();
