#!/usr/bin/env bash
# Runs every check a change has to pass, in CI's order: the production build,
# the rendered-site and source checks, the draft build and the template tests.
# Works from a fresh clone with Node and Hugo extended installed. The Claude
# Code Stop hook (.claude/hooks/on-stop.sh) runs it too, so keep it fast.
set -u
cd "$(dirname "$0")/.." || exit 1

if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm ci --no-audit --no-fund || exit 1
fi

failed=()
step() {
  local name=$1
  shift
  echo "== $name"
  "$@" && return 0
  failed+=("$name")
  return 1
}

built=yes
step "css build" npm run --silent build:css || built=no
# CI's command; a clean destination keeps deleted pages from passing the link check.
step "hugo build" hugo --environment production --minify --cleanDestinationDir || built=no
if [ "$built" = yes ]; then
  step "site check" npm run --silent check
else
  # public/ is stale, so only the source rules can be trusted.
  step "source check" node scripts/check-source.mjs
fi
step "draft build" npm run --silent check:drafts
step "template tests" node --test --test-reporter=dot scripts/templates.test.mjs

if [ ${#failed[@]} -gt 0 ]; then
  echo "check.sh failed:"
  printf '  - %s\n' "${failed[@]}"
  exit 1
fi
echo "check.sh: all checks passed"
