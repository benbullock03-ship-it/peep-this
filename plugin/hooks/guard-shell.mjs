// Refuses shell file edits and git commands that discard work; each refusal names the allowed route. Ported from guard_shell.py.
import os from "node:os";

const IN_PLACE = [
  [/\bsed\b[^|;&\n]*\s-[a-zA-Z]*i/, "sed -i"],
  [/\bperl\b[^|;&\n]*\s-[a-zA-Z]*i/, "perl -pi"],
  [/\bawk\b[^|;&\n]*-i\s+inplace/, "awk -i inplace"],
];
const PS_WRITE = /\b(set-content|add-content|out-file)\b([^|;&\n]*)/gi;
const RESTORE = /\bgit\b[^|;&\n]*\brestore\b([^|;&\n]*)/g;
const UNSTAGE_ONLY = /\s(--staged|-S)\b/;
const TOUCHES_WORKTREE = /\s(--worktree|-W)\b/;
const CHECKOUT_DISCARD = /\bgit\b[^|;&\n]*\bcheckout\b[^|;&\n]*\s(--|\.)(?=\s|$)/;
const HEREDOC = /<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?^\s*\2\s*$/gm;
const HERE_STRING = /@(['"])\s*\n[\s\S]*?\n\1@/g;
const QUOTED = /"(?:\\.|[^"\\])*"|'[^']*'/g;
// not ->, =>, >&, or the second > of >>
const REDIRECT = /(?<![-=>])[0-9&]?>{1,2}\s*([^\s;|&)>]+)/g;
const TEE = /\btee(?:-object)?\s+(?:-(?:a|append|filepath)\s+)*([^\s;|&)]+)/gi;
const INLINE_CODE = /\b(python3?|py|node)\b[^\n|;&]*(\s-[ce]\b|\s-\s*<<|<<)/;
const CODE_WRITE = /\bopen\([^)]*['"][wax]b?\+?['"]|\.write_(text|bytes)\(|writeFile(Sync)?\(|appendFile(Sync)?\(|shutil\.(copy|move)|os\.replace\(|os\.rename\(/;
const ALLOWED_MENTION = /scratchpad|temp[\\/]+claude[\\/]|appdata[\\/]+local[\\/]+temp[\\/]|(^|[\s'"(=])\/tmp\/|tmpdir\(|gettempdir\(|\$env:te?mp\b|(^|[\\/'"])logs[\\/]/i;
const TMP = os.tmpdir().replace(/\\/g, "/").toLowerCase();

const ROUTE = "use the Write tool, or write under the scratchpad, the system temp folder, /tmp or a logs/ folder";

export function allowedTarget(target) {
  const t = target.replace(/^['"]|['"]$/g, "").replace(/\\/g, "/").toLowerCase();
  if (t.includes("/../")) return false;
  return ["/dev/null", "$null", "nul"].includes(t)
    || t.startsWith("(")
    || /(^|\/)logs\//.test(t)
    || t.includes("scratchpad")
    || /(^|\/)temp\/claude\//.test(t)
    || /(^|\/)appdata\/local\/temp\//.test(t)
    || t.startsWith("/tmp/")
    || t.startsWith(TMP + "/")
    || /^(\$env:te?mp|\$\{?(tmpdir|temp|tmp)\}?|%te?mp%)\//.test(t);
}

/** The file a Set-Content, Add-Content or Out-File call writes; "" when unclear, which blocks. */
function psTarget(args) {
  const t = args.trim().split(/\s+/).filter(Boolean);
  const at = t.findIndex((x) => /^-(literalpath|path|filepath)$/i.test(x));
  if (at >= 0) return t[at + 1] ?? "";
  for (let i = 0; i < t.length; i++) {
    if (t[i].startsWith("-")) { i++; continue; }
    return t[i];
  }
  return "";
}

/** One line saying why the command is refused and what to do instead, or null. */
export function reason(command) {
  // Inline code is checked before heredoc bodies and quotes are stripped as data.
  if (INLINE_CODE.test(command) && CODE_WRITE.test(command) && !ALLOWED_MENTION.test(command)) {
    return `inline python/node code writes a file; ${ROUTE}`;
  }
  const quotes = [];
  // Quoted text is data: a > inside it is not a redirect.
  const bare = command.replace(HEREDOC, " ").replace(HERE_STRING, " ").replace(QUOTED, (m) => `\x00${quotes.push(m) - 1}\x00`);
  const unstash = (s) => s.replace(/\x00(\d+)\x00/g, (_, i) => quotes[+i]);

  for (const [pattern, name] of IN_PLACE) {
    if (pattern.test(bare)) return `${name} edits a file in place; use the Edit tool (or Write for a whole file)`;
  }
  for (const m of bare.matchAll(PS_WRITE)) {
    const target = unstash(psTarget(m[2]));
    if (!allowedTarget(target)) return `${m[1]} writes ${target || "a file"}; ${ROUTE}`;
  }
  for (const m of [...bare.matchAll(REDIRECT), ...bare.matchAll(TEE)]) {
    const target = unstash(m[1]);
    if (!allowedTarget(target)) return `shell write to ${target}; ${ROUTE}`;
  }
  for (const m of bare.matchAll(RESTORE)) {
    if (!UNSTAGE_ONLY.test(m[1]) || TOUCHES_WORKTREE.test(m[1])) {
      return "git restore discards working-tree changes; use git restore --staged to unstage, git stash to set changes aside, or ask the owner to discard them";
    }
  }
  if (CHECKOUT_DISCARD.test(bare)) {
    return "git checkout -- / git checkout . discards working-tree changes; use git stash to set them aside, or ask the owner to discard them";
  }
  return null;
}
