#!/usr/bin/env bash
# Claude Code hook. On Stop it runs scripts/check.sh when the working tree has
# changed since the session started and since the last run, and on a failure
# sends Claude back with the output (exit 2). With "baseline", from
# SessionStart, it records the tree the session started with, so your own
# uncommitted work does not trigger a run.
#
# It never blocks twice on the same tree and gives up after three failed
# runs, so a check Claude cannot fix ends in a warning to you, not a loop.

input=$(cat)
sid=$(printf '%s' "$input" | grep -o '"session_id" *: *"[A-Za-z0-9_-]*"' | head -n 1 | sed 's/.*"\([A-Za-z0-9_-]*\)"$/\1/')
state="${TMPDIR:-/tmp}/claude-checks-$(id -u)/${sid:-unknown}"
mkdir -p "$state" || exit 1
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 1

# Hashes HEAD, every change against it and the untracked files; ignored build
# output does not count.
fingerprint() {
  {
    git rev-parse -q --verify HEAD
    git diff HEAD --no-ext-diff --no-color --binary
    git ls-files --others --exclude-standard
    git ls-files -z --others --exclude-standard | xargs -0 -r git hash-object --
  } 2>/dev/null | sha1sum | cut -d ' ' -f 1
}

if [ "${1:-}" = baseline ]; then
  [ -f "$state/baseline" ] || fingerprint > "$state/baseline"
  exit 0
fi

now=$(fingerprint)
same() { [ -f "$state/$1" ] && [ "$(cat "$state/$1")" = "$now" ]; }
same baseline && exit 0
same passed && exit 0
if same failed; then
  echo '{"systemMessage": "scripts/check.sh fails on this tree and Claude stopped without fixing it. Run bash scripts/check.sh to see why."}'
  exit 0
fi

if bash scripts/check.sh > "$state/check.log" 2>&1 < /dev/null; then
  echo "$now" > "$state/passed"
  rm -f "$state/tries"
  exit 0
fi

echo "$now" > "$state/failed"
tries=$(( $(cat "$state/tries" 2>/dev/null || echo 0) + 1 ))
echo "$tries" > "$state/tries"
if [ "$tries" -gt 3 ]; then
  echo '{"systemMessage": "scripts/check.sh still fails after three tries, so Claude was allowed to stop. Run bash scripts/check.sh to see why."}'
  exit 0
fi

{
  echo "scripts/check.sh failed:"
  tail -n 80 "$state/check.log" | tail -c 8000
  echo "Fix what your changes broke; the checks run again when you stop."
  echo "If a failure comes from something you did not change in this session, or a check is wrong or cannot reach what it needs, don't work around it: say what is blocking you and stop."
} >&2
echo "Checks failed"
exit 2
