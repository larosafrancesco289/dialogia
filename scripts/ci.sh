#!/usr/bin/env bash
# Everything a change must pass, side by side. A check that fails prints its own output.
set -uo pipefail

cd "$(dirname "$0")/.."

checks=(
  "hygiene|scripts/hygiene.sh"
  "types|bun run lint:types"
  "tests|bun run test"
  "format|bun run format:check"
  "lint|bun run lint"
  "dead code|bun run knip"
)

logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT

pids=()
for i in "${!checks[@]}"; do
  ${checks[$i]#*|} >"$logs/$i" 2>&1 &
  pids+=($!)
done

failed=0
for i in "${!checks[@]}"; do
  if wait "${pids[$i]}"; then
    echo "✓ ${checks[$i]%%|*}"
  else
    failed=1
    echo "✗ ${checks[$i]%%|*}"
    sed 's/^/    /' "$logs/$i"
  fi
done
exit "$failed"
