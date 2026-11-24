import type { Session } from "./model";
import { TRAY } from "./tray";

/** skill-pack-3 SPEC: the drive face under a seated floppy. `pips` is 0 for a skill with fewer than two steps. */
export type Drive = { pips: number; at: number; count: string; name: string; aria: string };

const NAME_MAX = 10;
export const DRIVE_FRAME_MS = 80;
export const FINISH_HOLD_MS = 1200;
export const STEP_CHANGE_MS = 160;

const skillName = (skill: string) => TRAY.find((f) => f.skill === skill)?.name ?? (skill === "tweet" ? "Tweet Tweet" : skill);

/** SPEC §04.6: a name over 10 characters is cut to 9 plus an ellipsis. */
export const stepName = (name: string) => (name.length > NAME_MAX ? `${name.slice(0, NAME_MAX - 1)}…` : name);

export function driveFor(s: Pick<Session, "skill" | "steps" | "step">): Drive | null {
  if (!s.skill) return null;
  const steps = s.steps ?? [];
  const name = skillName(s.skill);
  if (steps.length < 2) return { pips: 0, at: 0, count: "", name: "", aria: name };
  const at = Math.min(Math.max(s.step ?? 0, 0), steps.length - 1);
  return {
    pips: steps.length,
    at,
    count: `${at + 1}/${steps.length}`,
    name: stepName(steps[at]),
    aria: `${name}, step ${at + 1} of ${steps.length}: ${steps[at]}`,
  };
}

/** Class per pip; `finished` marks every pip done (SPEC §05.1). */
export function pipClasses(d: Drive, finished = false): ("done" | "now" | "")[] {
  return Array.from({ length: d.pips }, (_, i) => (finished || i < d.at ? "done" : i === d.at ? "now" : ""));
}

/** SPEC §05: the hold runs only when the turn ended normally on the last step. */
export const finishedOn = (d: Drive | null | undefined, state: string) => !!d && d.pips > 0 && d.at === d.pips - 1 && state === "success";
