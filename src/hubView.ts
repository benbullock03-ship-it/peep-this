import { identityFor } from "./identity";
import type { Hub, HubAgent, HubHawk, HubOwed } from "./model";
import { reducedMotion } from "./motion";
import { paintBell, paintChick, paintHawk, type ChickPose } from "./hubArt";

const FRAME_MS = 280;

export const hubGoCommand = (id: string) => `/peep:hub go ${id}`;

export function chickPose(state: string): ChickPose {
  return state === "done" ? "done" : state === "red" ? "worried" : state === "needs you" ? "waving" : "working";
}

export const needsYou = (agents: readonly HubAgent[]) => agents.filter((a) => a.state === "needs you");

/** Flagged once the item has waited `staleDays` or more. */
export const owedFlagged = (o: HubOwed, staleDays: number) => o.age >= staleDays;

export const ageText = (days: number) => `${days}d`;

/** "2 Highs, last run 07:30, 1 auto push today"; a failed run says so first. */
export function hawkLine(h: HubHawk, clock: (iso: string) => string = localTime): string {
  const run = h.lastRun ? clock(h.lastRun) : "";
  const parts = [
    h.failed ? "last run failed" : `${h.highs} ${h.highs === 1 ? "High" : "Highs"}`,
    h.failed ? "" : run && `last run ${run}`,
    `${h.pushesToday} auto ${h.pushesToday === 1 ? "push" : "pushes"} today`,
  ];
  if (h.failed && h.highs) parts.splice(1, 0, `${h.highs} ${h.highs === 1 ? "High" : "Highs"}`);
  return parts.filter(Boolean).join(", ");
}

function localTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** A chick's detail line: its repo, ticket, state and last commit. */
export const chickDetail = (a: HubAgent) => `${a.repo} ${a.ticket} · ${a.state}${a.lastCommit ? ` · last commit ${a.lastCommit}` : " · no commit yet"}`;

export type HubActions = {
  /** Copies `cmd` and focuses the hub session's terminal. */
  jump: (cmd: string) => Promise<boolean>;
  open: (what: "tickets" | "hawk", anchor?: string) => void;
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
}

function button(cls: string, parent: HTMLElement): HTMLButtonElement {
  const b = el("button", cls, parent);
  b.type = "button";
  return b;
}

/** Under the hub session's peep: chicks, owed bell and Hawk mark. Hidden until `render` gets a hub. */
export function createHubBlock(host: HTMLElement, actions: HubActions) {
  host.hidden = true;
  const bar = el("div", "hub-bar", host);
  const bell = button("hub-bell", bar);
  const bellCv = el("canvas", "hub-px", bell);
  paintBell(bellCv);
  const count = el("b", "hub-count", bell);
  const hawk = button("hub-hawk", bar);
  const hawkCv = el("canvas", "hub-px", hawk);
  const hawkText = el("span", "", hawk);
  const chicks = el("div", "hub-chicks", host);
  const detail = el("div", "hub-detail", host);
  detail.hidden = true;
  const owedList = el("div", "hub-flyout hub-owed", host);
  owedList.hidden = true;
  const hawkFly = button("hub-flyout hub-hawkline", host);
  hawkFly.hidden = true;
  let hub: Hub | undefined;
  let picked = "";
  let frame = 0;

  const paintAll = () => {
    for (const cv of chicks.querySelectorAll<HTMLCanvasElement>("canvas[data-pose]")) {
      paintChick(cv, cv.dataset.pose as ChickPose, cv.dataset.color ?? "yellow", reducedMotion() ? 0 : frame);
    }
  };
  setInterval(() => {
    frame++;
    if (!host.hidden && !reducedMotion()) paintAll();
  }, FRAME_MS);

  const showDetail = () => {
    const a = hub?.agents.find((x) => `${x.repo} ${x.ticket}` === picked);
    detail.hidden = !a;
    detail.textContent = a ? chickDetail(a) : "";
    for (const c of chicks.children) c.classList.toggle("is-picked", (c as HTMLElement).dataset.key === picked);
  };

  const fillOwed = () => {
    owedList.replaceChildren();
    for (const o of hub?.owed ?? []) {
      const it = el("div", `hub-owed-item${owedFlagged(o, hub!.staleDays) ? " old" : ""}`, owedList);
      const open = button("hub-owed-open", it);
      el("b", "", open).textContent = `${o.repo} ${o.id}`;
      el("span", "hub-owed-title", open).textContent = o.title;
      open.addEventListener("click", () => actions.open("tickets", o.anchor.split("#")[1]));
      el("span", "hub-age", it).textContent = ageText(o.age) + (owedFlagged(o, hub!.staleDays) ? " !" : "");
      const jump = button("hub-jump", it);
      jump.textContent = "Jump";
      jump.setAttribute("aria-label", `Jump: copy ${hubGoCommand(o.id)}`);
      jump.addEventListener("click", async () => {
        const ok = await actions.jump(hubGoCommand(o.id));
        jump.textContent = ok ? "Copied" : "Type it";
        setTimeout(() => (jump.textContent = "Jump"), 1200);
      });
    }
  };

  bell.addEventListener("click", () => {
    owedList.hidden = !owedList.hidden || !hub?.owed.length;
    bell.setAttribute("aria-expanded", String(!owedList.hidden));
  });
  hawk.addEventListener("click", () => {
    hawkFly.hidden = !hawkFly.hidden;
    hawk.setAttribute("aria-expanded", String(!hawkFly.hidden));
  });
  hawkFly.addEventListener("click", () => actions.open("hawk"));
  chicks.addEventListener("click", (e) => {
    const key = (e.target as Element).closest<HTMLElement>(".hub-chick")?.dataset.key ?? "";
    picked = picked === key ? "" : key;
    showDetail();
  });

  let last = "";
  return (next: Hub | undefined) => {
    hub = next;
    host.hidden = !next;
    const key = JSON.stringify(next ?? null);
    if (!next || key === last) return;
    last = key;
    count.textContent = String(next.owed.length);
    count.hidden = !next.owed.length;
    bell.setAttribute("aria-label", `${next.owed.length} owed to you`);
    bell.setAttribute("aria-expanded", String(!owedList.hidden));
    if (!next.owed.length) owedList.hidden = true;
    hawk.hidden = !next.hawk;
    hawkFly.hidden = hawkFly.hidden || !next.hawk;
    if (next.hawk) {
      hawk.classList.toggle("lit", next.hawk.lit);
      paintHawk(hawkCv, next.hawk.lit);
      hawkText.textContent = next.hawk.lit ? `HAWK${next.hawk.highs ? ` ${next.hawk.highs}` : ""}` : "HAWK";
      hawkFly.textContent = hawkLine(next.hawk);
    }
    chicks.replaceChildren();
    for (const a of next.agents) {
      const key = `${a.repo} ${a.ticket}`;
      const pose = chickPose(a.state);
      const c = el("button", `hub-chick${pose === "worried" || pose === "waving" ? " att" : ""}`, chicks);
      c.dataset.state = pose === "worried" ? "error" : pose === "waving" ? "waiting" : "working";
      c.type = "button";
      c.dataset.key = key;
      c.setAttribute("aria-label", chickDetail(a));
      const cv = el("canvas", "hub-px", c);
      cv.dataset.pose = pose;
      cv.dataset.color = identityFor(a.repo).color;
      el("span", "hub-plank", c);
      el("b", "hub-chick-repo", c).textContent = a.repo;
      el("i", "hub-chick-ticket", c).textContent = a.ticket;
    }
    paintAll();
    fillOwed();
    showDetail();
  };
}
