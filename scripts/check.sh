#!/usr/bin/env bash
# Runs the production Hugo build, source/schema checks, and the full Playwright
# project suite (source, site, mobile-no-js, drafts, components) in one pass.
set -u
cd "$(dirname "$0")/.." || exit 1

node_major() {
  command -v node >/dev/null 2>&1 || return 1
  node -p 'Number(process.versions.node.split(".")[0])' 2>/dev/null
}

required_major=$(tr -d '[:space:]' < .nvmrc)
current_major=$(node_major || echo 0)
if [ "$current_major" -lt "$required_major" ]; then
  for nvm_dir in "${NVM_DIR:-}" "$HOME/.nvm" "$HOME/.config/nvm" "/usr/local/share/nvm"; do
    if [ -n "$nvm_dir" ] && [ -s "$nvm_dir/nvm.sh" ]; then
      # shellcheck disable=SC1090
      . "$nvm_dir/nvm.sh"
      nvm use --silent >/dev/null 2>&1 || true
      break
    fi
  done
  current_major=$(node_major || echo 0)
fi

if [ "$current_major" -lt "$required_major" ]; then
  echo "check.sh: Node >= ${required_major} is required (found $(command -v node >/dev/null 2>&1 && node -v || echo 'none')). Run 'nvm use' or open the devcontainer." >&2
  exit 1
fi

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
step "hugo build" npm run --silent build || built=no
step "source & schema check" node scripts/check-source.mjs
if [ "$built" = yes ]; then
  step "playwright suite" npx playwright test
fi

if [ ${#failed[@]} -gt 0 ]; then
  echo "check.sh failed:"
  printf '  - %s\n' "${failed[@]}"
  exit 1
fi
echo "check.sh: all checks passed"
