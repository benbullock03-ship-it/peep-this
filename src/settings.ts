import { AWAY_CHOICES } from "./digest";
import { NUDGE_RANGE } from "./emote";
import { comboFromKey } from "./inbox";
import type { RulesView, TrailEntry, TrailOutcome } from "./model";
import { usesText } from "./rules";
import { entryTitle, filterTrail, formatWhen, LOG_MAX, markOf, OUTCOMES, sessionOptions, shownTarget, type TrailFilter } from "./trail";

/** hotkey.rs `Status`. */
export type HotkeyStatus = { hotkey: string; registered: boolean; error?: string };

type HotkeyApi = { get: () => Promise<HotkeyStatus>; set: (combo: string) => Promise<HotkeyStatus> };

/** The settings that are not look, alerts or pack: the More section of Make it yours. */
export type MoreApi = {
  log: () => Promise<TrailEntry[]>;
  enabled: () => Promise<boolean>;
  setEnabled: (on: boolean) => Promise<boolean>;
  hotkey?: HotkeyApi;
  toggleHotkey?: HotkeyApi;
  rules?: { view: () => Promise<RulesView>; revoke: (ruleId: string) => Promise<RulesView> };
  away?: { get: () => Promise<number>; set: (minutes: number) => Promise<number> };
  summary?: Switch;
  nudge?: { get: () => Promise<number>; set: (pct: number) => Promise<number> };
  moods?: Switch;
};

type Switch = { get: () => Promise<boolean>; set: (on: boolean) => Promise<boolean> };

const INBOX_FIELD = {
  title: "Inbox hotkey",
  note: "Brings the oldest pending approval into focus. Y allow, N deny, R reason, Tab next, Enter terminal, Esc back.",
};
const TOGGLE_FIELD = {
  title: "Panel/strip hotkey",
  note: "Opens the panel from the strip, or folds it back, without leaving the app you are in.",
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement, text?: string) {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

/** Make it yours' More section: approvals, hotkeys, away, moods, nudge, rules and the filterable decision log. */
export function createMore(host: HTMLElement, api: MoreApi) {
  const trail = createSwitchField(host, { get: api.enabled, set: api.setEnabled }, TRAIL_TEXT, "trail-toggle");
  const err = el("p", "settings-error", host);
  err.hidden = true;

  const hotkey = api.hotkey ? createHotkeyField(host, api.hotkey, INBOX_FIELD) : null;
  const toggleHotkey = api.toggleHotkey ? createHotkeyField(host, api.toggleHotkey, TOGGLE_FIELD) : null;
  const away = api.away ? createAwayField(host, api.away) : null;
  const summary = api.summary ? createSwitchField(host, api.summary, SUMMARY_TEXT) : null;
  const moods = api.moods ? createSwitchField(host, api.moods, MOODS_TEXT, "moods-toggle") : null;
  const nudge = api.nudge ? createNudgeField(host, api.nudge) : null;
  const rules = api.rules ? createRulesField(host, api.rules) : null;

  el("h3", "settings-sub", host, "Decision log");
  const filters = el("div", "log-filters", host);
  const text = el("input", "log-search", filters);
  text.type = "search";
  text.placeholder = "Search tool, command, path, reason";
  const session = el("select", "log-select", filters);
  session.setAttribute("aria-label", "Session");
  const outcome = el("select", "log-select", filters);
  outcome.setAttribute("aria-label", "Outcome");
  for (const [v, label] of [["", "All outcomes"], ...OUTCOMES.map((o) => [o, o] as const)]) {
    const opt = el("option", "", outcome, label);
    opt.value = v;
  }
  const count = el("div", "log-count", host);
  const list = el("div", "log-list", host);

  let entries: TrailEntry[] = [];

  function renderSessions() {
    const keep = session.value;
    session.replaceChildren();
    el("option", "", session, "All sessions").value = "";
    for (const s of sessionOptions(entries)) el("option", "", session, s.name).value = s.id;
    session.value = [...session.options].some((o) => o.value === keep) ? keep : "";
  }

  function renderList() {
    const f: TrailFilter = { session: session.value, outcome: outcome.value as TrailOutcome | "", text: text.value };
    const hits = filterTrail(entries, f);
    const shown = hits.slice(0, LOG_MAX);
    count.textContent =
      entries.length === 0
        ? "No decisions recorded yet."
        : hits.length > shown.length
          ? `Showing ${shown.length} of ${hits.length} matches`
          : `${hits.length} of ${entries.length} decisions`;
    const now = Date.now();
    list.replaceChildren();
    for (const e of shown) {
      const item = el("div", "log-item", list);
      item.dataset.outcome = e.outcome;
      item.title = `${e.session}\n${entryTitle(e, now)}`;
      el("span", "trail-mark", item, markOf(e.outcome));
      el("span", "log-when", item, formatWhen(e.t, now));
      el("span", "log-session", item, e.session);
      const what = el("span", "log-what", item);
      el("span", "trail-tool", what, e.tool);
      el("span", "trail-target", what, shownTarget(e));
      if (e.reason) el("span", "log-reason", item, e.reason);
    }
  }

  text.addEventListener("input", renderList);
  session.addEventListener("change", renderList);
  outcome.addEventListener("change", renderList);

  async function refresh() {
    try {
      entries = await api.log();
      err.hidden = true;
    } catch (e) {
      err.textContent = `Could not read the log: ${e}`;
      err.hidden = false;
    }
    renderSessions();
    renderList();
    await Promise.all([trail.refresh(), hotkey?.refresh(), toggleHotkey?.refresh(), rules?.refresh(), away?.refresh(), summary?.refresh(), moods?.refresh(), nudge?.refresh()]);
  }

  return {
    refresh,
    rulesChanged: (v: RulesView) => rules?.show(v),
    hotkeyStatus: (s: HotkeyStatus) => hotkey?.show(s),
    toggleHotkeyStatus: (s: HotkeyStatus) => toggleHotkey?.show(s),
  };
}

/** AV-31: confirmed auto-allow rules with their use counts; Delete revokes. */
function createRulesField(host: HTMLElement, api: NonNullable<MoreApi["rules"]>) {
  el("h3", "settings-sub", host, "Auto-allow rules");
  el("p", "settings-note", host, "Offered after three identical allows in one project. Never used for destructive requests.");
  const msg = el("p", "settings-error", host);
  msg.hidden = true;
  const list = el("div", "rule-list", host);

  function show(v: RulesView) {
    msg.hidden = !v.error;
    msg.textContent = v.error ? `${v.error}. No rule applies until it is fixed.` : "";
    list.replaceChildren();
    if (!v.error && v.rules.length === 0) el("div", "log-count", list, "No rules yet.");
    for (const r of v.rules) {
      const item = el("div", "rule-item", list);
      item.dataset.id = r.id;
      const what = el("span", "log-what", item);
      el("span", "trail-tool", what, r.tool);
      el("code", "rule-pattern", what, r.pattern).title = r.pattern;
      const del = el("button", "card-btn rule-delete", item, "Delete");
      del.type = "button";
      del.addEventListener("click", async () => {
        del.disabled = true;
        try {
          show(await api.revoke(r.id));
        } catch (e) {
          msg.textContent = `Could not delete: ${e}`;
          msg.hidden = false;
          del.disabled = false;
        }
      });
      el("span", "rule-meta", item, `${usesText(r)} · ${r.cwd}`).title = r.cwd;
    }
  }

  return {
    show,
    async refresh() {
      try {
        show(await api.view());
      } catch (e) {
        msg.textContent = `Could not read the rules: ${e}`;
        msg.hidden = false;
      }
    },
  };
}

/** AV-32: how long without input counts as away; a locked screen always does. */
function createAwayField(host: HTMLElement, api: NonNullable<MoreApi["away"]>) {
  el("h3", "settings-sub", host, "Away after");
  const select = el("select", "log-select away-select", host);
  select.setAttribute("aria-label", "Away after");
  for (const m of AWAY_CHOICES) el("option", "", select, `${m} min without input`).value = String(m);
  el("p", "settings-note", host, "Locking the screen also counts. On return, one card says what happened meanwhile.");
  const msg = el("p", "settings-error", host);
  msg.hidden = true;
  select.addEventListener("change", async () => {
    select.disabled = true;
    try {
      select.value = String(await api.set(Number(select.value)));
      msg.hidden = true;
    } catch (e) {
      msg.textContent = `Could not save: ${e}`;
      msg.hidden = false;
    } finally {
      select.disabled = false;
    }
  });
  return {
    async refresh() {
      try {
        select.value = String(await api.get());
      } catch (e) {
        msg.textContent = `Could not read the setting: ${e}`;
        msg.hidden = false;
      }
    },
  };
}

/** AV-70: the context % at which a tired peep suggests Pack Up (FLOPPY-SPEC §09, §15). */
function createNudgeField(host: HTMLElement, api: NonNullable<MoreApi["nudge"]>) {
  el("h3", "settings-sub", host, "Context nudge");
  const row = el("label", "nudge-row", host);
  el("span", "", row, "Nudge at");
  const range = el("input", "nudge-range", row);
  range.type = "range";
  range.min = String(NUDGE_RANGE.min);
  range.max = String(NUDGE_RANGE.max);
  range.step = String(NUDGE_RANGE.step);
  range.value = String(NUDGE_RANGE.initial);
  const value = el("output", "nudge-value", row);
  const show = () => (value.textContent = `${range.value}%`);
  show();
  el("p", "settings-note", host, "The peep yawns and offers Pack Up at this much context, then once more at 95%.");
  const msg = el("p", "settings-error", host);
  msg.hidden = true;
  range.addEventListener("input", show);
  range.addEventListener("change", async () => {
    range.disabled = true;
    try {
      range.value = String(await api.set(Number(range.value)));
      msg.hidden = true;
    } catch (e) {
      msg.textContent = `Could not save: ${e}`;
      msg.hidden = false;
    } finally {
      range.disabled = false;
      show();
    }
  });
  return {
    async refresh() {
      try {
        range.value = String(await api.get());
        show();
      } catch (e) {
        msg.textContent = `Could not read the setting: ${e}`;
        msg.hidden = false;
      }
    },
  };
}

const TRAIL_TEXT = {
  label: "Record approval decisions",
  note: "Keeps the command or path, never file contents. Entries older than 90 days are removed.",
};
const SUMMARY_TEXT = {
  label: "Summarise the away card with Haiku",
  note: "Off by default. Each return runs one claude -p call: it spends your rate limit, needs the network, and sends each session's name, changed file names, counts and last line to the model. The facts card shows first either way.",
};
const MOODS_TEXT = {
  label: "Show moods",
  note: "Off by default. Peeps sweat, yawn and offer Pack Up near full context, worry, cheer, wave and nap. The clash bolt shows either way.",
};

/** A Make it yours switch row (the whole row is the switch), with its own error line. */
function createSwitchField(host: HTMLElement, api: Switch, text: { label: string; note: string }, cls = "") {
  const row = el("button", `miy-row ${cls}`.trim(), host);
  row.type = "button";
  row.setAttribute("role", "switch");
  const tx = el("span", "tx", row, text.label);
  el("small", "", tx, text.note);
  const val = el("span", "miy-val", row);
  el("i", "", el("span", "miy-switch", row));
  const msg = el("p", "settings-error", host);
  msg.hidden = true;
  const show = (on: boolean) => {
    row.setAttribute("aria-checked", String(on));
    val.textContent = on ? "on" : "off";
  };
  show(false);
  row.addEventListener("click", async () => {
    const want = row.getAttribute("aria-checked") !== "true";
    show(want);
    row.disabled = true;
    try {
      show(await api.set(want));
      msg.hidden = true;
    } catch (e) {
      show(!want);
      msg.textContent = `Could not save: ${e}`;
      msg.hidden = false;
    } finally {
      row.disabled = false;
    }
  });
  return {
    async refresh() {
      try {
        show(await api.get());
      } catch (e) {
        msg.textContent = `Could not read the setting: ${e}`;
        msg.hidden = false;
      }
    },
  };
}

/** A global hotkey: press a combination in the field, then Save (Enter). Esc puts the live one back. */
function createHotkeyField(host: HTMLElement, api: HotkeyApi, text: { title: string; note: string }) {
  el("h3", "settings-sub", host, text.title);
  const row = el("div", "hotkey-row", host);
  const input = el("input", "hotkey-input", row);
  input.readOnly = true;
  input.setAttribute("aria-label", text.title);
  input.placeholder = "Press a combination";
  const save = el("button", "card-btn hotkey-save", row, "Save");
  save.type = "button";
  el("p", "settings-note", host, text.note);
  const msg = el("p", "settings-error", host);
  msg.hidden = true;

  let live: HotkeyStatus | null = null;

  function show(s: HotkeyStatus) {
    live = s;
    input.value = s.hotkey;
    msg.hidden = !s.error;
    msg.textContent = s.error ?? "";
  }

  async function commit() {
    if (!input.value || (live?.registered && input.value === live.hotkey)) return;
    save.disabled = true;
    try {
      show(await api.set(input.value));
    } catch (e) {
      msg.textContent = String(e);
      msg.hidden = false;
    } finally {
      save.disabled = false;
    }
  }

  input.addEventListener("keydown", (e) => {
    const bare = !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;
    if (e.key === "Tab" && bare) return;
    e.preventDefault();
    if (e.key === "Enter" && bare) void commit();
    else if (e.key === "Escape" && bare) {
      if (live) show(live);
    } else {
      const combo = comboFromKey(e);
      if (combo) input.value = combo;
    }
  });
  save.addEventListener("click", () => void commit());

  return {
    show,
    async refresh() {
      try {
        show(await api.get());
      } catch (e) {
        msg.textContent = `Could not read the hotkey: ${e}`;
        msg.hidden = false;
      }
    },
  };
}
