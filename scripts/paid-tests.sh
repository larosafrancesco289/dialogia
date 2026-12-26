#!/usr/bin/env bash
# What .github/workflows/paid-tests.yml runs. Everything it is asked for comes in variables, and
# every file a test wrote is printed into the log, because the log is all a cloud session can fetch.
# `scripts/paid-tests.sh unpack <log> <folder>` turns a downloaded log back into those files.
set -euo pipefail

MOST=5 # dollars, whatever is asked for
AT_ONCE=6

if [[ "${1:-}" == unpack ]]; then
  [[ $# == 3 ]] || { echo "Usage: scripts/paid-tests.sh unpack <log> <folder>"; exit 1; }
  mkdir -p "$3"
  # Each line starts with GitHub's timestamp. The mark is random and printed before any model has
  # said anything, so nothing a model writes can pass for the start of a file.
  awk -v out="$3" '
    { sub(/^\xef\xbb\xbf/, ""); sub(/^[0-9T:.-]+Z /, "") }
    !mark && /^files marked [0-9a-f]+$/ { mark = $3; next }
    !mark { next }
    index($0, mark " file ") == 1 {
      file = out "/" substr($0, length(mark) + 7)
      folder = file; sub(/\/[^\/]*$/, "", folder)
      system("mkdir -p \"" folder "\"")
      printf "" > file
      next
    }
    $0 == mark " end" { close(file); file = ""; next }
    file { print > file }
  ' "$2"
  find "$3" -type f
  exit 0
fi

cd "$(dirname "$0")/.."

fail() {
  echo "$1"
  exit 1
}

[[ -z "${LIMIT:-}" || "$LIMIT" =~ ^[1-9][0-9]*$ ]] || fail "limit is a whole number."
[[ -z "${MODEL:-}" || "$MODEL" =~ ^[A-Za-z0-9~][A-Za-z0-9~._:/,-]*$ ]] || fail "model is not a model id."
[[ -n "${ANTHROPIC_API_KEY:-}${OPENROUTER_API_KEY:-}" ]] ||
  fail "No key: add ANTHROPIC_API_KEY to the repository's Actions secrets."

case "${TEST:-}" in
  lessons | mark | recall)
    [[ "${BUDGET:-}" =~ ^[0-9]+(\.[0-9]+)?$ ]] || fail "budget is a number of dollars."
    awk -v b="$BUDGET" -v most="$MOST" 'BEGIN { exit !(b > 0 && b <= most) }' ||
      fail "budget is above 0 and at most $MOST."
    ;;
esac

mark=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
echo "files marked $mark"
# From here on GitHub obeys no command that a model's words happen to spell.
echo "::stop-commands::$mark"

runs=evals/tutor/runs/github
mkdir -p "$runs"

# The header goes in on standard input, so that the key is in no process list.
key_works() {
  local name=$1 url=$2 header=$3 status
  status=$(printf 'header = "%s"\n' "$header" "anthropic-version: 2023-06-01" |
    curl -sS -o /dev/null -w '%{http_code}' -K - "$url") || true
  echo "$name: $status"
  [[ "$status" == 200 ]]
}

check_keys() {
  local ok=0
  if [[ -n "${ANTHROPIC_API_KEY:-}" ]]; then
    key_works "Claude API" https://api.anthropic.com/v1/models "x-api-key: $ANTHROPIC_API_KEY" || ok=1
  fi
  if [[ -n "${OPENROUTER_API_KEY:-}" ]]; then
    key_works OpenRouter https://openrouter.ai/api/v1/key "Authorization: Bearer $OPENROUTER_API_KEY" ||
      ok=1
  fi
  return $ok
}

play_lessons() {
  local repeats=${REPEATS:-1} personas=() lessons=() persona n lang dir failed=0
  [[ "$repeats" =~ ^[1-9]$ ]] || fail "repeats is from 1 to 9."
  [[ "${LEARNER:-2}" =~ ^[12]$ ]] || fail "learner is 1 or 2."
  if [[ "${PERSONAS:-all}" == all ]]; then
    personas=($(basename -s .md evals/tutor/personas/*.md))
  else
    IFS=', ' read -ra personas <<<"$PERSONAS"
  fi
  for persona in "${personas[@]}"; do
    [[ "$persona" =~ ^[a-z-]+$ && -f "evals/tutor/personas/$persona.md" ]] ||
      fail "No persona is called that."
  done

  for persona in "${personas[@]}"; do
    # The persona's file says how its session starts, its language included.
    lang=$(sed -nE 's/.*start:.*--lang ([A-Za-z-]+).*/\1/p' "evals/tutor/personas/$persona.md")
    for ((n = 1; n <= repeats; n++)); do
      dir="$runs/$persona-$n"
      bun run tutor:step -- new --run "$dir" --persona "$persona" --provider anthropic \
        --budget "$BUDGET" --budget-root "$runs" \
        ${lang:+--lang "$lang"} ${MODEL:+--tutor-model "$MODEL"} >/dev/null
      lessons+=("$dir")
    done
  done

  local running=0
  for dir in "${lessons[@]}"; do
    if ((running >= AT_ONCE)); then
      wait -n || failed=1
      running=$((running - 1))
    fi
    # The repeat's number seeds the dice, so two versions of the tutor meet the same learners.
    bun run tutor:play -- --run "$dir" --learner "${LEARNER:-2}" --seed "${dir##*-}" \
      >"$dir/play.log" 2>&1 &
    running=$((running + 1))
  done
  while ((running > 0)); do
    wait -n || failed=1
    running=$((running - 1))
  done

  for dir in "${lessons[@]}"; do
    echo "${dir##*/}"
    if grep -q '^Ended: ' "$dir/play.log"; then
      grep -E '^(Ended: |Tutor \$|✗ )' "$dir/play.log" | sed 's/^/  /'
    else
      tail -n 4 "$dir/play.log" | sed 's/^/  /'
    fi
  done
  bun run tutor:evals -- summarize "$runs" || failed=1
  find "$runs" -name session.json -exec cat {} + |
    jq -rs --arg stop "$BUDGET" \
      '"Spent $\(map(.meta.cost + (.meta.learnerCost // 0)) | add * 10000 | round / 10000) of $\($stop), learners included."'
  return $failed
}

ask_recall() {
  local models=${MODEL:-} reader=()
  if [[ -z "${OPENROUTER_API_KEY:-}" ]]; then
    models=${models:-anthropic:claude-haiku-5-5,anthropic:claude-sonnet-5-6}
    reader=(--reader anthropic:claude-opus-5-6)
  fi
  bun run tutor:recall -- --run "$runs" --budget "$BUDGET" "${reader[@]}" \
    ${models:+--models "$models"} ${LIMIT:+--limit "$LIMIT"}
}

status=0
case "${TEST:-}" in
  key) check_keys || status=1 ;;
  providers) bun run smoke:providers || status=1 ;;
  lessons) play_lessons || status=1 ;;
  mark)
    bun run tutor:mark -- --run "$runs" --budget "$BUDGET" \
      ${MODEL:+--model "$MODEL"} ${LIMIT:+--limit "$LIMIT"} || status=1
    ;;
  recall) ask_recall || status=1 ;;
  *) fail "test is key, providers, lessons, mark or recall." ;;
esac

# GitHub hides a key it finds in the log. This is for the day it does not.
for key in "${ANTHROPIC_API_KEY:-}" "${OPENROUTER_API_KEY:-}"; do
  if [[ -n "$key" ]] && grep -rqF -f <(printf '%s\n' "$key") "$runs"; then
    fail "A key is in the results, so they are not printed."
  fi
done

# The recall questions stay out: published with their answers, they would end up in training data.
while IFS= read -r file; do
  echo "$mark file ${file#"$runs"/}"
  cat "$file"
  [[ -z "$(tail -c1 "$file")" ]] || echo
  echo "$mark end"
done < <(find "$runs" -type f ! -name questions.json | sort)

exit $status
