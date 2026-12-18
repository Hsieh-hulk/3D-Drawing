#!/bin/bash
# Single source of truth for "is this change OK". CI and the Stop hook both run it.
# It needs no external services: the app is a static site, so a build is the smoke test.
set -euo pipefail
cd "$(dirname "$0")/.."

# Skip the install when node_modules is already there (local runs); CI and fresh clones install.
[ -d node_modules ] || npm ci --no-audit --no-fund

echo "== updates.json =="
node .github/actions/release-notice/validate/validate.mjs public/updates.json

echo "== typecheck =="
npm run typecheck

echo "== unit tests =="
npm test

echo "== build =="
npm run build

for f in dist/index.html dist/updates.json; do
  [ -s "$f" ] || { echo "missing build output: $f" >&2; exit 1; }
done
echo "check.sh: all checks passed"
