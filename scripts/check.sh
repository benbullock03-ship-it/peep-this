#!/usr/bin/env bash
# Stop check: vitest for changed src files, plugin tests when plugin/ changed. cargo is left to CI and `cargo test` by hand (5+ min).
cd "$(dirname "$0")/.." || exit 1

base=$(git merge-base HEAD origin/main 2>/dev/null || git rev-parse HEAD)
changed=$( { git diff --name-only "$base"; git ls-files --others --exclude-standard; } | sort -u)

failed=()
run() {
  local name=$1; shift
  echo "== $name"
  "$@" || failed+=("$name")
}

src=$(grep -E '^src/.*\.(ts|tsx|js|mjs)$' <<<"$changed" | while read -r f; do [ -f "$f" ] && echo "$f"; done)
[ -n "$src" ] && run "vitest (changed src)" npx vitest related --run --passWithNoTests $src
grep -q '^plugin/' <<<"$changed" && run "plugin tests" npx vitest run plugin/ --exclude 'src-tauri/**'

if [ ${#failed[@]} -gt 0 ]; then
  echo "FAILED: ${failed[*]}"
  exit 1
fi
echo "check.sh: all legs passed"
