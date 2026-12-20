import os from "node:os";
import { expect, test } from "vitest";
import { allowedTarget, reason } from "./guard-shell.mjs";

const BLOCKED = [
  // the four shapes: in-place edit, heredoc write, redirect write, shell append
  "sed -i 's/status: todo/status: done/' tickets/v1.1-tickets/S-306.md",
  "cat > scripts/patch.py <<'EOF'\nprint('x')\nEOF",
  "echo 'status: done' > tickets/S-1.md",
  "echo '- note' >> tickets/S-1.md",
  "sed -E -i.bak s/a/b/ file.txt",
  "perl -pi -e 's/a/b/' file.txt",
  "awk -i inplace '{print}' file.txt",
  "Set-Content -Path x.md -Value 'a'",
  "(Get-Content x.md) -replace 'a','b' | Out-File x.md",
  "Add-Content x.md 'line'",
  "git diff | tee out.patch",
  'python gen.py > "my file.txt"',
  // inline code writes (4 Dec: a TIM agent wrote choropleth.ts this way)
  "python - <<'EOF'\nfrom pathlib import Path\nPath('web/src/lib/map/choropleth.ts').write_text(src)\nEOF",
  "python -c \"open('tickets/S-1.md','w').write('x')\"",
  "node -e \"require('fs').writeFileSync('a.ts', s)\"",
  "python3 <<EOF\nwith open('x.md', 'a') as f: f.write('y')\nEOF",
  // git commands that discard working-tree changes
  "git restore web/src/app.css",
  "git restore .",
  "git -C repo restore -- a.py",
  "git restore --staged --worktree a.py",
  "git restore -S -W a.py",
  "git add a.py; git restore b.py",
  "git checkout -- a.py",
  "git checkout .",
  "git checkout HEAD -- a.py",
  'git -C "C:/Projects/Siambr" checkout -- .',
  // in-place edits stay blocked even on temp files; writes that only look like temp are blocked
  "sed -i s/a/b/ /tmp/x.txt",
  "echo x > /tmpfoo",
  "echo x > /tmp/../src/a.ts",
  "Set-Content -Encoding utf8 src/a.ts 'x'",
];

const ALLOWED = [
  'echo "a > b"',
  "python -c 'print(1 > 0)'",
  'node -e "const f = (x) => x > 1"',
  "python -m scripts.run_checks --fast 2>&1 | tail -20",
  "ls missing 2>/dev/null",
  "Get-Item x 2>$null",
  "echo warn >&2",
  "python -m scripts.run_checks > logs/checks.log 2>&1",
  "python x.py > C:\\Users\\b\\AppData\\Local\\Temp\\claude\\abc\\scratchpad\\out.txt",
  "git commit -m 'S-1: closed'",
  'git commit -m "fix pytest timeout; npm test green"',
  "git commit -m \"$(cat <<'EOF'\nS-1: a -> b, x > y\n\nran pytest\nEOF\n)\"",
  "git add a.py && git commit -m x",
  "python - <<'EOF'\nprint(1 > 0)\nEOF",
  "git log --oneline | head -5",
  "sed -n '1,5p' file.txt",
  "grep -i sed notes.md",
  "python -m scripts.run_checks --fast",
  "python -c \"import json;json.load(open('a.canvas',encoding='utf-8'))\"",
  "python - <<'EOF'\nprint(open('x.md').read())\nEOF",
  "python -c \"open('C:/Users/b/AppData/Local/Temp/claude/s/1/scratchpad/o.txt','w').write('x')\"",
  "python gen.py",
  "git restore --staged a.py",
  "git restore -S .",
  "git -C repo restore --staged -- a.py",
  "git checkout main",
  "git checkout -b claude-setup-cleanup",
  "git checkout -",
  'git commit -m "git restore . would discard"',
  "git log --oneline -- tickets/",
  // the "commit chained to a test run" rule is dropped (owner, 20 Dec 2026)
  "python -m scripts.run_checks --fast && git commit -m 'S-1'",
  "npm test; git commit -m x",
  "pytest\ngit add -A\ngit commit -m x",
  "git commit -m x && python -m unittest discover",
  "cargo test && git -C repo commit -m x",
  "npx vitest run && git commit -m x",
  // temp, scratchpad, /tmp and logs/ targets pass
  "echo x > /tmp/out.txt",
  "npm test > /c/Users/b/AppData/Local/Temp/run.txt 2>&1",
  `echo x > "${os.tmpdir()}\\peep\\a.txt"`,
  'echo x > "$env:TEMP\\a.txt"',
  "echo x > $TMPDIR/a.txt",
  "npx vitest run | tee build/logs/vitest.log",
  "cargo test >> src-tauri/logs/test.log",
  "Get-Process | Out-File C:\\Users\\b\\AppData\\Local\\Temp\\claude\\s\\1\\scratchpad\\ps.txt",
  "Set-Content -Path $env:TEMP\\x.txt -Value 'a'",
  "Add-Content logs/run.log 'line'",
  "python -c \"import tempfile,os;open(os.path.join(tempfile.gettempdir(),'x'),'w').write('y')\"",
  "node -e \"require('fs').writeFileSync('logs/x.json', s)\"",
];

test.each(BLOCKED)("blocks %s", (command) => {
  expect(reason(command)).not.toBeNull();
});

test.each(ALLOWED)("allows %s", (command) => {
  expect(reason(command)).toBeNull();
});

test("every block names the allowed route", () => {
  for (const command of BLOCKED) expect(reason(command)).toMatch(/; (use|ask) /);
  expect(reason("echo x > a.md")).toContain("use the Write tool, or write under the scratchpad, the system temp folder, /tmp or a logs/ folder");
  expect(reason("sed -i s/a/b/ a.md")).toContain("use the Edit tool");
  expect(reason("git restore a.py")).toContain("git restore --staged");
});

test("allowed targets", () => {
  for (const t of ["/dev/null", "$null", "NUL", "logs/a", "./logs/a", "x/logs/a", "/tmp/a", "%TEMP%\\a", "C:\\Users\\b\\AppData\\Local\\Temp\\a"]) expect(allowedTarget(t)).toBe(true);
  for (const t of ["a.md", "/tmp", "src/a.ts", "blogs/a", "logs.txt"]) expect(allowedTarget(t)).toBe(false);
});
