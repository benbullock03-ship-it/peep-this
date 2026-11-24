import { FLOPPIES } from "./bubble";
import { TRAY } from "./tray";

/** setup.rs `Prefs`: a repo's page keys, already defaulted. */
export type RepoPrefs = { root: string; setup: boolean; skillsOff: string[]; qtRound: number; shootWidths: number[] };
export type RepoPrefKey = "skills.off" | "qt.round" | "shoot.widths";

/** notify.rs `AlertPrefs`. */
export type AlertPrefs = { toast: boolean; wait: boolean; error: boolean };
export type AlertKey = keyof AlertPrefs;

const NAMES: Record<string, string> = { ...Object.fromEntries(TRAY.map((t) => [t.skill, t.name])), tweet: "Tweet Tweet" };

/** Every skill `skills.off` can name, in floppy sheet order. Walk is never switched off. */
export const PACK_SKILLS: readonly { skill: string; name: string; col: number }[] = Object.entries(FLOPPIES)
  .filter(([skill]) => skill !== "walk")
  .map(([skill, f]) => ({ skill, name: NAMES[skill] ?? skill, col: f.col }))
  .sort((a, b) => a.col - b.col);

export const ROUND_SIZES = [2, 3, 4] as const;
export const WIDTH_MIN = 320;
export const WIDTH_MAX = 3840;
export const WIDTHS_MAX = 5;

/** `off` with `skill` flipped, in sheet order so the written line never reorders. */
export function toggleOff(off: readonly string[], skill: string): string[] {
  const next = new Set(off);
  if (!next.delete(skill)) next.add(skill);
  const order = PACK_SKILLS.map((s) => s.skill);
  return [...next].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** The widths after typing `raw`; null when it is out of range, a repeat, or one too many. */
export function addWidth(widths: readonly number[], raw: string): number[] | null {
  const w = Math.round(Number(raw.trim()));
  if (!raw.trim() || !(w >= WIDTH_MIN && w <= WIDTH_MAX) || widths.includes(w) || widths.length >= WIDTHS_MAX) return null;
  return [...widths, w].sort((a, b) => a - b);
}

/** Null for the last width: Shoot always needs one. */
export function removeWidth(widths: readonly number[], w: number): number[] | null {
  return widths.length < 2 ? null : widths.filter((x) => x !== w);
}

export function savedAt(d: Date): string {
  return `saved ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * A radio group's arrow keys: the index focus moves to, or null for other keys. `cols` > 1 is a grid
 * where Up and Down move a row; otherwise every arrow steps one, wrapping.
 */
export function radioStep(key: string, at: number, n: number, cols = 1): number | null {
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  const grid = cols > 1;
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: grid ? cols : 1, ArrowUp: grid ? -cols : -1 }[key];
  if (step === undefined) return null;
  if (grid && Math.abs(step) === cols) {
    const to = at + step;
    return to >= 0 && to < n ? to : at;
  }
  return (at + step + n) % n;
}
