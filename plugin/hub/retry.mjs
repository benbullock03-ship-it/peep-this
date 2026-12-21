// Retry policy (AV-217): a transient failure (429, 5xx, timeout, network, memory kill) retries with backoff;
// a deterministic one (a failing test, lint, type or gate result, a refused guard) stops at once.
// CLI: node retry.mjs classify <file>   prints "ok", "transient <cause>" or "deterministic <cause>" for a saved output.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const TRIES = 3;
export const DELAYS_MINUTES = [1, 4, 16];

// Checked before the transient patterns: a red check that mentions "timeout" or "network" in a test name is still red.
const DETERMINISTIC = [
  ["guard refused", /\b(denied|blocked) by (the )?(peep|push|guard)|guard_shell|push-guard:/i],
  ["check failed", /\bFAIL(ED)?\b|AssertionError|Tests?:?\s+\d+ failed|\d+ (tests? )?failed|error TS\d+|\bE\d{3}\b.*lint|eslint.*problems?|check(-gate)?: failed/i],
];
const TRANSIENT = [
  ["rate limit", /\b429\b|rate[ -]?limit|too many requests|overloaded/i],
  ["memory", /out of memory|heap out of memory|ENOMEM|MemoryError|under the [\d.]+ GB floor/i],
  ["server error", /\b(50[0-4]|529)\b|internal server error|bad gateway|service unavailable/i],
  ["timeout", /timed? ?out|ETIMEDOUT/i],
  ["network", /ECONNRESET|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|socket hang up|network (is )?unreachable|getaddrinfo/i],
];

/** `{ ok, transient, cause }` for one finished attempt `{ code, signal, output }`. */
export function classify({ code = 1, signal = null, output = "" } = {}) {
  if (code === 0 && !signal) return { ok: true, transient: false, cause: "ok" };
  if (signal === "SIGKILL" || code === 137) return { ok: false, transient: true, cause: "memory" };
  if (code === 124 || signal === "SIGTERM") return { ok: false, transient: true, cause: "timeout" };
  const text = String(output).slice(-8000);
  for (const [cause, re] of DETERMINISTIC) if (re.test(text)) return { ok: false, transient: false, cause };
  for (const [cause, re] of TRANSIENT) if (re.test(text)) return { ok: false, transient: true, cause };
  return { ok: false, transient: false, cause: `exit ${code}` };
}

const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs `attempt()` (resolving `{ code, signal, output }`) and retries transient failures up to `tries` times, waiting
 * DELAYS_MINUTES with up to 25% jitter; before retrying a memory kill it also awaits `waitMemory()`.
 * Resolves `{ code, ok, cause, retries: [causes], gaveUp }`.
 */
export async function withRetry(attempt, { tries = TRIES, delays = DELAYS_MINUTES, sleep = realSleep, random = Math.random, waitMemory = async () => {} } = {}) {
  const retries = [];
  for (let i = 0; ; i++) {
    const res = await attempt();
    const c = classify(res);
    if (c.ok || !c.transient || i >= tries) return { code: res.code ?? 1, ok: c.ok, cause: c.cause, retries, gaveUp: !c.ok && c.transient };
    retries.push(c.cause);
    await sleep(delays[Math.min(i, delays.length - 1)] * 60000 * (1 + random() * 0.25));
    if (c.cause === "memory") await waitMemory();
  }
}

/** One line for the run report (AV-216): the retries with their causes and the final cause. */
export function formatRetry(r) {
  const tried = r.retries.length ? `${r.retries.length} (${r.retries.join(", ")})` : "0";
  const end = r.ok ? "passed" : r.gaveUp ? `gave up: ${r.cause}` : `stopped: ${r.cause}`;
  return `retries: ${tried}; ${end}`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [cmd, file, code] = process.argv.slice(2);
  if (cmd !== "classify" || !file) {
    console.error("usage: node retry.mjs classify <output file> [exit code]");
    process.exit(2);
  }
  const c = classify({ code: code === undefined ? 1 : Number(code), output: readFileSync(file, "utf8") });
  console.log(c.ok ? "ok" : `${c.transient ? "transient" : "deterministic"} ${c.cause}`);
}
