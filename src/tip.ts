import type { Session, State, Tip } from "./model";

export const TIP_TEXT: Record<Tip, string> = {
  crowded: "Getting crowded; answers get fuzzier from here.",
  misses: "Two misses? /clear with what you learned beats a third try.",
  cold: "Cache went cold; the next reply re-reads everything.",
  helper: "That helper reads in its own window and sends back a summary.",
  compacted: "Compacted: CLAUDE.md and recent files kept, details lost. That is why Pack Up exists.",
};

/** AV-115: each earned accessory's bubble, naming the habit it teaches. */
export const UNLOCK_TEXT: Record<string, string> = {
  packed: "Earned Packed: Pack Up carries work to a fresh session.",
  clear: "Earned Clear: nothing loose, so start the next thing.",
  ten: "Earned Ten: 10 tickets, each finished before the next.",
  spotless: "Earned Spotless: no survivors, so your tests can fail.",
  architect: "Earned Architect: a candidate taken to Question Time.",
  supporter: "Earned Supporter: thank you for backing Peep.",
};

/** The unlock to show, under the same rules as a tip and ahead of it. */
export function unlockFor(s: Pick<Session, "unlock" | "alive">, state: State, nudged: boolean, dismissed?: string): string | null {
  if (!s.unlock || !UNLOCK_TEXT[s.unlock] || !s.alive || nudged || s.unlock === dismissed) return null;
  return state === "idle" || state === "success" ? s.unlock : null;
}

// Kept to three bubble lines at 360px; the bubble clamps the rest.
export const unlockText = (id: string) => `${UNLOCK_TEXT[id]} New in Make it yours.`;

/** Never while busy or in an attention state; a nudge takes the slot first. `dismissed` is the tip this row already waved off. */
export function tipFor(s: Pick<Session, "tip" | "alive">, state: State, nudged: boolean, dismissed?: string): Tip | null {
  if (!s.tip || !s.alive || nudged || s.tip === dismissed) return null;
  return state === "idle" || state === "success" ? s.tip : null;
}
