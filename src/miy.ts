import { COLORS, EARNED_ACCESSORIES, type Identity } from "./identity";
import { pick, type Look, type LookStore } from "./look";
import type { Repo, Session } from "./model";
import { reducedMotion } from "./motion";
import {
  addWidth,
  PACK_SKILLS,
  radioStep,
  removeWidth,
  ROUND_SIZES,
  savedAt,
  toggleOff,
  type AlertKey,
  type AlertPrefs,
  type RepoPrefKey,
  type RepoPrefs,
} from "./prefs";
import { createMore, type MoreApi } from "./settings";
import { THEME_PREFS, type ThemePref } from "./theme";
import { WALK_CMD } from "./bubble";

/** The session the page is about: the open row's, else the top row's. */
export type Target = { session: Session; repo?: Repo };

export type PageApi = MoreApi & {
  theme: { get: () => ThemePref; set: (pref: ThemePref) => void };
  alerts?: { get: () => Promise<AlertPrefs>; set: (key: AlertKey, on: boolean) => Promise<AlertPrefs> };
  pack?: { get: (root: string) => Promise<RepoPrefs>; set: (root: string, key: RepoPrefKey, value: unknown) => Promise<RepoPrefs> };
};

export type PageDeps = {
  looks?: LookStore;
  target: () => Target | null;
  /** Copies `cmd` and focuses that session's terminal; false when the clipboard refused. */
  jump: (sessionId: string, cmd: string) => Promise<boolean>;
};

// Copied from peep.js `PALETTE`, for the swatches only; the peep itself still takes the name.
const SWATCH: Record<(typeof COLORS)[number], string> = {
  yellow: "#F7D64A",
  pink: "#F7A8C8",
  lavender: "#C2A7EE",
  blue: "#8DC7F2",
  green: "#A5DC93",
};

/** How each AV-114 cosmetic is earned (design/make-it-yours SPEC §02.8); the rules are in `earned.rs`. */
const EARN_HOW: Record<string, string> = {
  packed: "first Pack Up",
  clear: "first Ducks with nothing loose",
  ten: "close 10 tickets",
  spotless: "first Coderot with no survivors",
  architect: "first architecture candidate acted on",
  supporter: "tick \"I supported Peep\" under About in the tray menu",
};

const THEME_LABEL: Record<ThemePref, string> = { system: "auto", dark: "dark", light: "light" };
const HOLD_MS = 1200;
const FRAME_MS = 160;
const ACC_COLS = 7;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

function btn(cls: string, parent: HTMLElement, text?: string): HTMLButtonElement {
  const b = el("button", cls, parent, text);
  b.type = "button";
  return b;
}

const baseName = (path: string) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() || path;

type Ack = { rest: (text: string) => void; saved: () => void; failed: (retry: () => void) => void };

/** SPEC §05: the section header's slot. Saved plate for 1200ms, then the time; a failure stays until a retry works. */
function createAck(slot: HTMLElement): Ack {
  let timer = 0;
  const show = (cls: string, role: string, tick: boolean, text: string) => {
    clearTimeout(timer);
    slot.className = `miy-ack ${cls}`.trim();
    slot.setAttribute("role", role);
    slot.replaceChildren();
    if (tick) el("i", "miy-tick", slot);
    slot.append(text);
  };
  return {
    rest: (text) => show("", "status", false, text),
    saved() {
      const at = savedAt(new Date());
      show("is-new", "status", true, "Saved");
      timer = window.setTimeout(() => show("", "status", true, at), HOLD_MS);
    },
    failed(retry) {
      show("is-fail", "alert", false, "Not saved · ");
      btn("miy-retry", slot, "retry").addEventListener("click", retry);
    },
  };
}

function section(host: HTMLElement, title: string) {
  const sec = el("section", "miy-sec", host);
  const head = el("div", "miy-h", sec);
  el("h2", "", head, title);
  const slot = el("span", "miy-ack", head);
  slot.setAttribute("role", "status");
  return { sec, ack: createAck(slot) };
}

function frame(row: Element | null) {
  if (!row) return;
  row.classList.add("is-saved");
  setTimeout(() => row.classList.remove("is-saved"), FRAME_MS);
}

/** Optimistic save: `apply` has already drawn the new value; a failure draws the old one and offers retry. */
function saver(ack: Ack) {
  return function save(attempt: () => Promise<unknown>, undo: () => void, row: () => Element | null) {
    const go = async () => {
      try {
        await attempt();
        ack.saved();
        frame(row());
      } catch (err) {
        console.error("peepthis: save failed", err);
        undo();
        ack.failed(() => void go());
      }
    };
    void go();
  };
}

function switchRow(parent: HTMLElement, key: string, label: string, note?: string, lead?: HTMLElement) {
  const row = btn("miy-row", parent);
  row.setAttribute("role", "switch");
  row.dataset.key = key;
  if (lead) row.appendChild(lead);
  const tx = el("span", "tx", row);
  const name = el("span", "nm", tx, label);
  const small = el("small", "", tx, note);
  const val = el("span", "miy-val", row);
  el("i", "", el("span", "miy-switch", row));
  return {
    row,
    name,
    small,
    set(on: boolean) {
      row.setAttribute("aria-checked", String(on));
      val.textContent = on ? "on" : "off";
    },
  };
}

/** One tab stop; arrows move focus, and with `select` also pick (SPEC §06.3). */
function roving(cells: HTMLElement[], cols: number, onMove: (i: number) => void) {
  cells.forEach((c, i) =>
    c.addEventListener("keydown", (e) => {
      const to = radioStep(e.key, i, cells.length, cols);
      if (to === null) return;
      e.preventDefault();
      onMove(to);
      cells[to].focus();
    }),
  );
  return (checked: number) => cells.forEach((c, i) => (c.tabIndex = i === checked ? 0 : -1));
}

function segmented(parent: HTMLElement, label: string, values: readonly string[], text: (v: string) => string, onPick: (v: string) => void) {
  const group = el("span", "miy-seg", parent);
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", label);
  const parts = values.map((v) => {
    const b = btn("", group, text(v));
    b.setAttribute("role", "radio");
    b.dataset.key = `${label}-${v}`;
    b.addEventListener("click", () => onPick(v));
    return b;
  });
  const tabs = roving(parts, 1, (i) => onPick(values[i]));
  return (v: string) => {
    parts.forEach((b, i) => b.setAttribute("aria-checked", String(values[i] === v)));
    tabs(Math.max(0, values.indexOf(v)));
  };
}

/** SPEC §02. */
function createLook(host: HTMLElement, looks: LookStore) {
  const { sec, ack } = section(host, "Peep look");
  const none = el("p", "miy-none", sec, "Open a session to pick its peep.");
  const body = el("div", "", sec);
  const stage = el("div", "miy-stage", body);
  const peep = document.createElement("peep-bot");
  for (const [k, v] of [["state", "idle"], ["size", "96"]]) peep.setAttribute(k, v);
  peep.setAttribute("aria-hidden", "true");
  stage.appendChild(peep);
  const bub = el("div", "miy-bub", stage);
  el("span", "miy-plank", body);
  const b = el("div", "miy-b", body);
  const src = el("div", "miy-src", b);
  const srcText = el("span", "", src);
  const reset = btn("miy-btn sm", src, "Reset to project");
  reset.dataset.key = "reset";

  const colorSet = el("fieldset", "miy-f", b);
  colorSet.setAttribute("role", "radiogroup");
  const colorLegend = el("legend", "miy-l", colorSet, "Colour ");
  const colorVal = el("b", "", colorLegend);
  const sws = el("div", "miy-sws", colorSet);
  const swatches = (["", ...COLORS] as const).map((c) => {
    const s = btn("miy-sw", sws);
    s.setAttribute("role", "radio");
    s.dataset.v = c;
    s.dataset.key = `c-${c || "auto"}`;
    if (c) {
      s.style.setProperty("--c", SWATCH[c]);
      s.setAttribute("aria-label", c);
    } else el("span", "", s, "auto");
    s.addEventListener("click", () => choose("color", c));
    return s;
  });
  const colorTabs = roving(swatches, 1, (i) => choose("color", swatches[i].dataset.v!));

  const accSet = el("fieldset", "miy-f", b);
  accSet.setAttribute("role", "radiogroup");
  const accLegend = el("legend", "miy-l", accSet, "Accessory ");
  const accVal = el("b", "", accLegend);
  const grid = el("div", "miy-accs", accSet);
  const hint = el("div", "miy-hint", accSet);
  hint.setAttribute("role", "status");
  hint.hidden = true;
  const showHint = (a: string | null) => {
    hint.hidden = !a;
    if (!a) return;
    hint.replaceChildren();
    const t = el("span", "", hint);
    el("b", "", t, a[0].toUpperCase() + a.slice(1));
    t.append(` · not earned yet: ${EARN_HOW[a] ?? "keep going"}.`);
  };
  const auto = btn("miy-acc auto", grid, "auto");
  auto.dataset.v = "";
  auto.dataset.key = "a-auto";
  auto.setAttribute("role", "radio");
  const accCells: { b: HTMLButtonElement; peep: HTMLElement }[] = [];
  let shown = "";
  let free: readonly string[] = [];
  let tabs = (_: number) => {};
  const isLocked = (b: HTMLElement) => b.getAttribute("aria-disabled") === "true";

  /** The free and unlocked list, then the earned ones still locked; rebuilt only when the unlocked list grows. */
  function buildAccs(list: readonly string[]) {
    const all = [...list, ...EARNED_ACCESSORIES.filter((a) => !list.includes(a))];
    const key = list.join(",");
    if (key === shown) return;
    shown = key;
    free = list;
    for (const c of accCells) c.b.remove();
    accCells.length = 0;
    for (const a of all) {
      const cell = btn("miy-acc", grid);
      cell.setAttribute("role", "radio");
      cell.dataset.v = a;
      cell.dataset.key = `a-${a}`;
      const locked = !list.includes(a);
      cell.classList.toggle("is-locked", locked);
      cell.setAttribute("aria-label", locked ? `${a}, not earned yet` : a);
      if (locked) cell.setAttribute("aria-disabled", "true");
      const p = document.createElement("peep-bot");
      for (const [k, v] of [["state", "idle"], ["accessory", a], ["size", "32"], ["hover", "off"], ["energy", "1"]]) p.setAttribute(k, v);
      p.setAttribute("aria-hidden", "true");
      cell.appendChild(p);
      accCells.push({ b: cell, peep: p });
    }
    const cells = [auto, ...accCells.map((c) => c.b)];
    tabs = roving(cells, ACC_COLS, (i) => {
      if (isLocked(cells[i])) showHint(cells[i].dataset.v!);
      else choose("accessory", cells[i].dataset.v!);
    });
  }

  grid.addEventListener("click", (e) => {
    const cell = (e.target as Element).closest<HTMLElement>(".miy-acc");
    if (!cell) return;
    if (isLocked(cell)) showHint(cell.dataset.v!);
    else choose("accessory", cell.dataset.v!);
  });
  for (const ev of ["focusin", "pointerover"] as const) {
    grid.addEventListener(ev, (e) => {
      const cell = (e.target as Element).closest<HTMLElement>(".miy-acc");
      if (cell) showHint(isLocked(cell) ? cell.dataset.v! : null);
    });
  }

  let session: Session | null = null;
  let celebrate = 0;
  const name = () => (session ? baseName(session.cwd) : "");

  function fill(s: Session | null) {
    session = s;
    none.hidden = !!s;
    body.hidden = !s;
    if (!s) return;
    buildAccs(looks.accessories());
    const base: Identity = looks.baseOf(s);
    const look: Look | undefined = looks.lookOf(s);
    const worn = looks.identityOf(s);
    peep.setAttribute("color", worn.color);
    peep.setAttribute("accessory", worn.accessory);
    if (!celebrate) bub.textContent = `This is me in ${name()}.`;
    const picked = !!(look?.color || look?.accessory);
    srcText.textContent = picked ? "You picked these for this project." : "Colour and accessory come from this project's folder, so it always looks the same.";
    reset.hidden = !picked;
    colorVal.textContent = look?.color ? `picked · ${look.color}` : `from project · ${base.color}`;
    accVal.textContent = look?.accessory ? `picked · ${look.accessory}` : `from project · ${base.accessory}`;
    swatches[0].style.setProperty("--c", SWATCH[base.color]);
    swatches[0].setAttribute("aria-label", `From project (${base.color})`);
    const colorAt = Math.max(0, swatches.findIndex((sw) => sw.dataset.v === (look?.color ?? "")));
    swatches.forEach((sw, i) => sw.setAttribute("aria-checked", String(i === colorAt)));
    colorTabs(colorAt);
    auto.setAttribute("aria-label", `From project (${base.accessory})`);
    const cells = [auto, ...accCells.map((c) => c.b)];
    const accAt = Math.max(0, cells.findIndex((c) => c.dataset.v === (look?.accessory ?? "")));
    cells.forEach((c, i) => c.setAttribute("aria-checked", String(i === accAt)));
    tabs(accAt);
    for (const c of accCells) if (c.peep.getAttribute("color") !== worn.color) c.peep.setAttribute("color", worn.color);
  }

  function choose(field: keyof Look, value: string) {
    if (!session) return;
    if (field === "accessory" && value && !free.includes(value)) return;
    const s = session;
    const base = looks.baseOf(s);
    const cur = looks.lookOf(s);
    const next = pick(base, cur, field, value || base[field]);
    if (JSON.stringify(next ?? null) === JSON.stringify(cur ?? null)) return;
    commit(s, next);
  }

  function commit(s: Session, next: Look | null) {
    showHint(null);
    const run = async () => {
      const ok = await looks.set(s, next);
      fill(session);
      if (!ok) return ack.failed(() => void run());
      ack.saved();
      bub.textContent = `New look! Every ${baseName(s.cwd)} session wears it.`;
      if (reducedMotion()) return;
      clearTimeout(celebrate);
      peep.setAttribute("state", "success");
      celebrate = window.setTimeout(() => {
        celebrate = 0;
        peep.setAttribute("state", "idle");
      }, HOLD_MS);
    };
    fill(s);
    void run();
  }

  reset.addEventListener("click", () => session && commit(session, null));

  return {
    fill(s: Session | null) {
      if (s?.id !== session?.id) ack.rest(s && looks.lookOf(s) ? "picked" : "from project");
      fill(s);
    },
  };
}

/** SPEC §03. */
function createAlerts(host: HTMLElement, api: PageApi) {
  const { sec, ack } = section(host, "Alerts");
  const save = saver(ack);
  let prefs: AlertPrefs = { toast: true, wait: false, error: false };
  const rows: Record<AlertKey, ReturnType<typeof switchRow>> = {
    toast: switchRow(sec, "toast", "Toast when a peep needs you", "Windows notification on waiting"),
    wait: switchRow(sec, "wait", "Sound on waiting"),
    error: switchRow(sec, "error", "Sound on error"),
  };
  rows.wait.small.remove();
  rows.error.small.remove();
  const draw = () => (Object.keys(rows) as AlertKey[]).forEach((k) => rows[k].set(prefs[k]));
  draw();
  for (const k of Object.keys(rows) as AlertKey[]) {
    if (!api.alerts) rows[k].row.hidden = true;
    rows[k].row.addEventListener("click", () => {
      const old = prefs;
      prefs = { ...prefs, [k]: !prefs[k] };
      draw();
      save(
        async () => {
          prefs = await api.alerts!.set(k, prefs[k]);
          draw();
        },
        () => {
          prefs = old;
          draw();
        },
        () => rows[k].row,
      );
    });
  }
  const line = el("div", "miy-line", sec);
  el("span", "tx", line, "Theme");
  const setTheme = segmented(line, "theme", THEME_PREFS, (v) => THEME_LABEL[v as ThemePref], (v) => {
    api.theme.set(v as ThemePref);
    setTheme(v);
    ack.saved();
  });
  setTheme(api.theme.get());
  return {
    async refresh() {
      setTheme(api.theme.get());
      if (!api.alerts) return;
      try {
        prefs = await api.alerts.get();
        draw();
      } catch (err) {
        console.error("peepthis: alert_prefs failed", err);
      }
    },
  };
}

/** SPEC §04: written to `<repo>/.peep/setup.md` by the backend. */
function createPack(host: HTMLElement, api: NonNullable<PageApi["pack"]>, deps: PageDeps) {
  const { sec, ack } = section(host, "Pack for this repo");
  const save = saver(ack);
  const body = el("div", "", sec);
  let target: Target | null = null;
  let prefs: RepoPrefs | null = null;

  const set = (key: RepoPrefKey, value: unknown, next: RepoPrefs, rowKey: string) => {
    const old = prefs!;
    const root = old.root;
    prefs = next;
    draw();
    save(
      async () => {
        prefs = await api.set(root, key, value);
        draw();
      },
      () => {
        prefs = old;
        draw();
      },
      () => body.querySelector(`[data-key="${rowKey}"]`)?.closest(".miy-row, .miy-line, .miy-chips") ?? null,
    );
  };

  function draw() {
    const focusKey = (document.activeElement as HTMLElement | null)?.dataset?.key;
    body.replaceChildren();
    const repo = target?.repo;
    if (!target || !repo) {
      el("p", "miy-none", body, "Open a session to set its repo's pack.");
      return;
    }
    const line = el("div", "miy-repo", body);
    el("b", "", line, baseName(repo.root));
    el("small", "", line, prefs?.setup ? `${repo.root} · .peep/setup.md` : repo.root).title = repo.root;
    if (!prefs) return;
    if (!prefs.setup) {
      const empty = el("div", "miy-empty", body);
      el("span", "", empty, "No setup in this repo yet.");
      const go = btn("miy-btn", empty, "Set it up");
      go.dataset.key = "setup";
      go.setAttribute("aria-label", `Set it up: copy ${WALK_CMD}`);
      const sessionId = target.session.id;
      go.addEventListener("click", async () => {
        const ok = await deps.jump(sessionId, WALK_CMD);
        go.textContent = ok ? `Copied ${WALK_CMD}` : `Type ${WALK_CMD}`;
      });
      return;
    }
    const p = prefs;
    for (const s of PACK_SKILLS) {
      const off = p.skillsOff.includes(s.skill);
      const disk = el("span", `fl fl-32${off ? " is-off" : ""}`);
      disk.style.setProperty("--col", String(s.col));
      disk.setAttribute("aria-hidden", "true");
      const r = switchRow(body, `k-${s.skill}`, s.name, `/peep:${s.skill}${off ? " · off here" : ""}`, disk);
      r.set(!off);
      r.row.addEventListener("click", () => {
        const next = toggleOff(p.skillsOff, s.skill);
        set("skills.off", next, { ...p, skillsOff: next }, `k-${s.skill}`);
      });
    }
    const round = el("div", "miy-line", body);
    const rt = el("span", "tx", round, "Question round size");
    el("small", "", rt, "questions per batch in Question Time");
    segmented(round, "round", ROUND_SIZES.map(String), (v) => v, (v) => {
      if (Number(v) !== p.qtRound) set("qt.round", Number(v), { ...p, qtRound: Number(v) }, `round-${v}`);
    })(String(p.qtRound));
    const wl = el("div", "miy-line miy-line--sub", body);
    const wt = el("span", "tx", wl, "Screenshot widths");
    el("small", "", wt, "px, used by Shoot");
    const chips = el("div", "miy-chips", body);
    for (const w of p.shootWidths) {
      const chip = el("span", "miy-chipx", chips);
      el("span", "", chip, String(w));
      const rm = btn("", chip, "×");
      rm.dataset.key = `w-${w}`;
      rm.setAttribute("aria-label", `Remove ${w}`);
      rm.disabled = p.shootWidths.length < 2;
      rm.addEventListener("click", () => {
        const next = removeWidth(p.shootWidths, w);
        if (next) set("shoot.widths", next, { ...p, shootWidths: next }, "add");
      });
    }
    const add = el("input", "miy-add", chips);
    add.type = "text";
    add.inputMode = "numeric";
    add.placeholder = "+ width";
    add.dataset.key = "add";
    add.setAttribute("aria-label", "Add a screenshot width");
    add.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const next = addWidth(p.shootWidths, add.value);
      if (next) set("shoot.widths", next, { ...p, shootWidths: next }, "add");
    });
    if (focusKey) body.querySelector<HTMLElement>(`[data-key="${focusKey}"]`)?.focus();
  }

  return {
    async fill(t: Target | null) {
      const root = t?.repo?.root;
      if (root !== target?.repo?.root) {
        prefs = null;
        ack.rest("");
      }
      target = t;
      draw();
      if (!root) return;
      try {
        const got = await api.get(root);
        if (target?.repo?.root !== root) return;
        prefs = got;
        draw();
      } catch (err) {
        console.error("peepthis: repo_prefs failed", err);
      }
    },
  };
}

/** Make it yours (design/make-it-yours): one scroll of Peep look, Alerts, Pack for this repo, then More. */
export function createMakeItYours(host: HTMLElement, api: PageApi, deps: PageDeps, onClose: () => void) {
  host.replaceChildren();
  host.classList.add("miy");
  const head = el("div", "miy-top", host);
  el("b", "", head, "Make it yours");
  el("span", "", head, "saves as you go");
  const back = btn("miy-back", head, "‹");
  back.title = "Back to sessions";
  back.setAttribute("aria-label", "Back to sessions");
  back.addEventListener("click", onClose);

  const look = deps.looks ? createLook(host, deps.looks) : null;
  const alerts = createAlerts(host, api);
  const pack = api.pack ? createPack(host, api.pack, deps) : null;
  const { sec } = section(host, "More");
  const more = createMore(el("div", "miy-more", sec), api);

  // Picked once per opening, so the page does not follow the top row while it re-sorts.
  let t: Target | null = null;
  async function refresh() {
    look?.fill(t?.session ?? null);
    await Promise.all([alerts.refresh(), pack?.fill(t), more.refresh()]);
  }
  return {
    open() {
      t = deps.target();
      return refresh();
    },
    refresh,
    lookChanged: () => look?.fill(t?.session ?? null),
    rulesChanged: more.rulesChanged,
    hotkeyStatus: more.hotkeyStatus,
    toggleHotkeyStatus: more.toggleHotkeyStatus,
  };
}
