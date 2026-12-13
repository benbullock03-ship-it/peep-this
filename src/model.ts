// Mirrors the serialised Rust types in src-tauri/src/state.rs and store.rs (spec §5.3).

export const STATES = ["idle", "thinking", "working", "waiting", "success", "error", "stuck"] as const;
export type State = (typeof STATES)[number];

/** `description` is the shell tool input's own description (Bash/PowerShell only). */
export type LastTool = { name: string; target?: string; description?: string };

export type Session = {
  id: string;
  pid: number;
  name: string;
  /** User-set name, else the ai-title; the row shows it over `name`. */
  title?: string;
  /** Git branch of `cwd`, or a short sha when detached. */
  branch?: string;
  cwd: string;
  kind: string;
  entrypoint: string;
  model?: string;
  state: State;
  stateSince: number;
  task: string;
  lastTool?: LastTool;
  /** Running count from the backend; the UI renders `agents` instead. */
  subagents: number;
  agents?: Agent[];
  shells?: Shell[];
  /** Running Peep skill without the `peep:` namespace, e.g. "ticket"; cleared on Stop. */
  skill?: string;
  /** The running skill's `steps:` frontmatter; absent when it declares none. */
  steps?: string[];
  /** Index into `steps` of the current step. */
  step?: number;
  /** Linked ticket; `title` is absent when the ticket file was not found. */
  ticket?: { id: string; title?: string };
  /** Value of the last `next:` line since the latest Peep skill started (formats.md §8). */
  next?: string;
  contextPct?: number;
  /** mood.rs: at most one, still set during attention states (the bubble hides it there). */
  mood?: Mood;
  /** Absolute path of the clashed file while `mood` is startled. */
  clash?: string;
  /** tip.rs: a signal tip waiting to be seen; the row shows it only while idle or done. */
  tip?: Tip;
  /** AV-115: an accessory this session just earned, on show until a prompt or "Got it". */
  unlock?: string;
  alive: boolean;
  /** The session file did not parse; the session is kept from its live PID. */
  unparsed?: boolean;
  endedAt?: number;
  pending?: PendingApproval[];
};

export type Tip = "crowded" | "misses" | "cold" | "helper" | "compacted";

export type Mood = "startled"| "cheer" | "greet" | "tweet" | "worry" | "yawn" | "sweat" | "nap";

/** A subagent of a session (state.rs `Agent`); finished once `endedAt` is set. */
export type Agent = {
  id: string;
  agentType: string;
  description: string;
  state: State;
  stateSince: number;
  task: string;
  lastTool?: LastTool;
  startedAt: number;
  endedAt?: number;
  toolCount: number;
  result?: string;
};

export type ShellState = "running" | "quiet" | "serving" | "exited" | "failed";

/** A background shell (state.rs `Shell`); ended once `endedAt` is set. */
export type Shell = {
  id: string;
  command: string;
  description: string;
  state: ShellState;
  stateSince: number;
  startedAt: number;
  endedAt?: number;
  port?: number;
  exitCode?: number;
  lastLine?: string;
};

/** `question` is an `AskUserQuestion` shown read-only (AV-50); it never reaches the trail or a rule. */
export type RiskTier = "question" | "safe" | "shell" | "destructive";

export type PendingApproval = {
  id: string;
  tool: string;
  input: Record<string, unknown>;
  cwd: string;
  agentId?: string;
  receivedAt: number;
  releaseAt: number;
  risk: { tier: RiskTier; field?: string; span?: [number, number]; reason: string };
};

export type TrailOutcome = "allowed" | "denied" | "released" | "auto-allowed";

/** One line of the decision trail (src-tauri/src/trail.rs). */
export type TrailEntry = {
  t: number;
  sessionId: string;
  session: string;
  cwd: string;
  tool: string;
  target: string;
  tier: RiskTier;
  outcome: TrailOutcome;
  reason?: string;
  rule?: string;
  via?: string;
  agentId?: string;
};

/** src-tauri/src/rules.rs `Shape`: cwd is lowercased with forward slashes. */
export type RuleShape = { cwd: string; tool: string; pattern: string };
export type Rule = RuleShape & { id: string; created: number; uses: number; lastUsed?: number };
export type RuleOffer = RuleShape & { id: string; sessionId: string; tier: RiskTier; at: number };
export type RulesView = { rules: Rule[]; offers: RuleOffer[]; error?: string };
export type RuleAnswer = "yes" | "not-now" | "never";

/** src-tauri/src/away.rs `Digest`: entries arrive grouped and ordered. */
export type DigestGroup = "blocked" | "failed" | "finished" | "running";
export type DigestEntry = {
  sessionId: string;
  name: string;
  group: DigestGroup;
  state?: State;
  alive: boolean;
  pending: boolean;
  tookMs: number;
  files: string[];
  fileCount: number;
  commands: number;
  released: number;
  lastLine?: string;
  partial: boolean;
  /** AV-33: one model sentence, arrives after the card when the setting is on. */
  summary?: string;
};
export type Digest = { since: number; until: number; entries: DigestEntry[] };

/** Reset times are epoch ms, only when the statusline payload carries them. */
export type RateLimits = { fiveHourPct: number; sevenDayPct: number; fiveHourResetsAt?: number; sevenDayResetsAt?: number; at: number };

/** Ticket file status (formats.md §2); `closed` never reaches a shelf. */
export type TicketStatus = "open" | "doing" | "blocked" | "deferred" | "done";
/** `title` is "" when the file has none; `reason`/`wake` only on parked tickets. */
export type RepoTicket = { id: string; title: string; status: TicketStatus; reason?: string; wake?: string };

/** src-tauri/src/tickets.rs `Repo`: one per repo root with live sessions; `sessions` are session ids. */
export type Repo = {
  root: string;
  sessions: string[];
  tickets: RepoTicket[];
  /** Latest ticket seen closing since the widget first read the repo; `at` is ms. */
  lastClosed?: { id: string; at: number };
  /** `doing` ticket ids unchanged for the setup's `stale.days`; absent when none. */
  stale?: string[];
  /** `north_star` from `.peep/reel.md`; absent without a reel. */
  northStar?: string;
  /** `.peep/setup.md` exists; always sent by the backend, absent in demo repos that do not care. */
  setup?: boolean;
  arc: ArcLine;
};

/** tickets.rs `ArcLine`: `open` counts open, doing and done; `parked` blocked and deferred; `last` is the newest closed file. */
export type ArcLine = { closed: number; open: number; parked: number; last?: { id: string; title: string } };

/** src-tauri/src/hub.rs: the hub view's data; absent without a hub config (AV-162). */
export type HubAgent = { repo: string; ticket: string; state: "working" | "done" | "red" | "needs you" | string; lastCommit: string };
export type HubOwed = { id: string; title: string; repo: string; age: number; anchor: string };
export type HubHawk = { lit: boolean; highs: number; failed: boolean; lastRun?: string; pushesToday: number; page: string };
export type Hub = { session: string; agents: HubAgent[]; owed: HubOwed[]; staleDays: number; page: string; hawk?: HubHawk };

export type Snapshot = {
  /** The hub session's chicks, owed bell and Hawk mark; optional like `repos`. */
  hub?: Hub;
  sessions: Session[];
  rateLimits?: RateLimits;
  integration: "installed" | "missing" | "outdated";
  /** Always sent by the backend; optional so the browser demo snapshot needs none. */
  repos?: Repo[];
  /** Ended sessions for the Closed shelf, newest first, kept 8h (AV-80); optional like `repos`. */
  closed?: ClosedSession[];
  /** Earned accessories in unlock order (AV-115); optional like `repos`. */
  unlocked?: string[];
};

/** src-tauri/src/closed.rs `Entry`; colour and accessory come from `cwd` like a live row. */
export type ClosedSession = {
  sessionId: string;
  name: string;
  cwd: string;
  bubble: string;
  state: State;
  ticket?: { id: string; title?: string };
  endedAt: number;
  flags: { uncommitted: boolean; ticketDoing: boolean; noPackup: boolean; attention: boolean };
};
