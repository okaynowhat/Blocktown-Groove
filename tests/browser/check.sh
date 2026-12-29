#!/usr/bin/env bash
# The release gate. A pull request, a deploy and a release all run this one script, and none of them
# may go on unless it exits 0. Run it from any directory:
#
#   (cd vr && npm ci --ignore-scripts && npm run check)        builds vr/dist, which two checks read
#   (cd tests && npm ci --ignore-scripts)                      local relay and reference libraries
#   (cd tests/browser && npm ci --ignore-scripts)              browser runner
#   bash tests/browser/check.sh
#
# Everything stays on this machine: pages come from the checkout, sockets go to localhost only.
# By default every step runs and the failures are listed at the end. GATE_FAIL_FAST=1 stops at the first failure.
# GATE_STEP_SECONDS (default 900) is the longest one step may take before it counts as failed.
set -uo pipefail
cd "$(dirname "$0")/../.."
export NODE_PATH="$PWD/tests/browser/node_modules${NODE_PATH:+:$NODE_PATH}"
SIZE_BUDGET=640000
STEP_SECONDS="${GATE_STEP_SECONDS:-900}"

# Every check script in tests/, in the order it runs. Quick ones first, real-time ones last.
# The number is how many passed lines the script must print at least (lines that start with PASS or "ok",
# or that carry the word OK). A script that exits 0 with fewer was emptied or cut short and counts as failed.
# When a check gains or loses a part, change its number here in the same commit.
RUN=(
  "es5-check.js 5"           # old-browser syntax of the three pages and net.js
  "crypto-check.js 17"       # hashing and signatures against the stored BIP-340 vectors and a reference library
  "code-check.js 1"          # check digits and key stamp
  "backoff-check.js 1"       # client slows down for a relay that refuses (a small server on localhost)
  "flood-check.js 36"        # forged messages from a hostile local server
  "deliver-check.js 13"      # deletion request reaches every relay
  "editions-check.mjs 1"     # 2D and VR lists agree, docs/EDITIONS.md is current
  "pages-check.cjs 4"        # landing page and parents page in a browser, both languages, links, Play link
  "backup-check.cjs 2"       # an unreadable save is put aside once
  "tabs-check.cjs 11"        # two real tabs with one or two players (findings M4 and M5)
  "locker-check.cjs 9"       # copies of a dancer: made, brought back, deleted, never with a key
  "bench-check.cjs 10"       # Tune-up Bench by keyboard, controller, mouse and touch
  "human-check.cjs 4"        # a dancer that misses like a person
  "radio-rollback.cjs 3"     # save goes to the build before Radio and back
  "lines-rollback.cjs 3"     # save goes to 3.0.0 and to the route editor build and back
  "interop-400.cjs 6"        # saves and online messages between 4.0.0 and this build
  "press-lock.cjs 14"        # a late press after a song does not choose anything
  "city-check.cjs 5"
  "town-check.cjs 4"
  "rhythm-check.cjs 6"
  "story-check.cjs 7"
  "campaign-check.cjs 51"
  "night-check.cjs 6"
  "route-check.cjs 4"
  "route-inputs.cjs 6"       # builds the offline route editor preview in a temporary folder
  "controller-route.cjs 2"
  "lines-check.cjs 12"
  "lines-pad.cjs 2"
  "hijack-check.cjs 19"
  "relay-link.cjs 22"
  "room-flood.cjs 7"
  "forget-check.cjs 12"
  "travel-check.cjs 6"       # needs vr/dist
  "first-visit.cjs 2"        # real time
  "radio-offline.cjs 1"      # real time, about a minute
)
# Files in tests/ that the gate does not run, each with its reason. Nothing else may be left out.
SKIP=(
  "real-relay-check.js|publishes to public relays; never part of any automatic run"
  "verify-webxr.mjs|VR edition only: a recorded run on real graphics hardware from a clean checkout, started by hand"
  "relay.js|helper: the local test relay that the online checks start"
  "online-lab.cjs|helper: shared functions of the online checks, has no checks of its own"
  "version-check.sh|run by this gate as the step 'version agreement'"
  "gate-proof.sh|slow proof that the gate fails for deliberate breaks; run by hand before a release (tests/README.md)"
  "ports.js|helper: picks free localhost ports for the checks, has no checks of its own"
)
# Every other file under tests/, by its full path below tests/. Folders are walked, so a file added to
# browser/, ci/, fixtures/ or a new folder is seen too. Only node_modules folders are not looked into.
KNOWN=(
  README.md package.json package-lock.json bip340-vectors.csv .gitignore
  browser/check.sh browser/package.json browser/package-lock.json
  ci/package.json ci/package-lock.json
  fixtures/4.0.0/play.html fixtures/4.0.0/net.js
  fixtures/rollback/play-3.0.0-8f97a58.html fixtures/rollback/play-before-radio-8da24a9.html fixtures/rollback/play-route-editor-25401b0.html
)
# The gate checks this checkout and nothing else: variables that point single checks at other files are dropped.
unset BTG_NET BTG_PLAY BTG_REALTIME

passed=0; failed=(); t_start=$(date +%s)
finish() {
  echo
  echo "GATE SUMMARY: $passed passed, ${#failed[@]} failed, $(( $(date +%s) - t_start )) s"
  if [ "${#failed[@]}" -gt 0 ]; then
    for f in "${failed[@]}"; do echo "  FAILED: $f"; done
    echo "GATE FAIL"; exit 1
  fi
  echo "GATE PASS"; exit 0
}
step() { # step "name" command...
  local name="$1" t0 code; shift
  echo; echo "=== $name"
  t0=$(date +%s)
  "$@"; code=$?
  if [ "$code" = 0 ]; then passed=$((passed+1)); echo "--- ok: $name ($(( $(date +%s) - t0 )) s)"
  else
    failed+=("$name"); echo "--- FAILED: $name (exit $code, $(( $(date +%s) - t0 )) s)"
    [ "${GATE_FAIL_FAST:-0}" = 1 ] && finish
  fi
  return 0
}

# A test that exists but is neither run nor skipped with a reason would be a hole in the gate.
unlisted() {
  local bad=0 f base e known names=()
  for e in "${RUN[@]}"; do names+=("${e%% *}"); done
  while IFS= read -r f; do
    base="${f#tests/}"; known=0
    for e in "${names[@]}" "${KNOWN[@]}"; do [ "$e" = "$base" ] && known=1; done
    for e in "${SKIP[@]}"; do [ "${e%%|*}" = "$base" ] && known=1; done
    if [ "$known" = 0 ]; then echo "tests/$base is not run by the gate and is not on its lists. Add it to RUN, to SKIP (with a reason) or to KNOWN in tests/browser/check.sh."; bad=1; fi
  done < <(find tests -name node_modules -prune -o ! -type d -print | LC_ALL=C sort)
  for e in "${RUN[@]}"; do
    [ -f "tests/${e%% *}" ] || { echo "tests/${e%% *} is on the run list but does not exist."; bad=1; }
    case "${e##* }" in ''|*[!0-9]*|0) echo "tests/${e%% *} has no number of passed lines on the run list."; bad=1;; esac
  done
  for e in "${KNOWN[@]}"; do [ -f "tests/$e" ] || { echo "tests/$e is on the list of known files but does not exist."; bad=1; }; done
  for e in "${SKIP[@]}"; do
    [ -f "tests/${e%%|*}" ] || { echo "tests/${e%%|*} is on the skip list but does not exist."; bad=1; }
    [ -n "${e#*|}" ] && [ "${e#*|}" != "$e" ] || { echo "tests/${e%%|*} is skipped without a reason."; bad=1; }
  done
  [ "$(printf '%s\n' "${names[@]}" "${SKIP[@]%%|*}" "${KNOWN[@]}" | sort | uniq -d | wc -l)" = 0 ] || { echo "A file is listed twice in RUN, SKIP and KNOWN."; bad=1; }
  [ "$bad" = 0 ] && echo "${#RUN[@]} check scripts run, ${#SKIP[@]} files skipped with a reason, nothing unlisted in tests/ or its folders."
  return "$bad"
}
# One check script: it must exit 0 and print at least the expected number of passed lines.
run_check() { # run_check file minimum
  local f="$1" min="$2" log code n
  log="$(mktemp)"
  timeout "$STEP_SECONDS" node "tests/$f" 2>&1 | tee "$log"; code="${PIPESTATUS[0]}"
  n="$(grep -Ec '^PASS|^ok |(^| )OK([^A-Za-z0-9_]|$)' "$log")"; rm -f "$log"
  [ "$code" = 0 ] || return "$code"
  if [ "$n" -lt "$min" ]; then
    echo "tests/$f exited 0 but printed $n passed lines, the gate expects at least $min. A check that was emptied or cut short does not pass."
    return 1
  fi
  return 0
}
size_budget() {
  local n; n=$(wc -c < play.html | tr -d ' ')
  echo "play.html is $n bytes, the budget is $SIZE_BUDGET."
  [ "$n" -le "$SIZE_BUDGET" ]
}
setup() {
  local bad=0
  [ -d tests/node_modules/ws ] && [ -d tests/node_modules/acorn ] && [ -d tests/node_modules/@noble/curves ] || { echo "Run (cd tests && npm ci --ignore-scripts) first: the local relay and the reference libraries are missing."; bad=1; }
  [ -d tests/browser/node_modules/playwright ] || { echo "Run (cd tests/browser && npm ci --ignore-scripts) first: the browser runner is missing."; bad=1; }
  [ -f vr/dist/index.html ] || { echo "Run (cd vr && npm ci --ignore-scripts && npm run check) first: vr/dist is missing."; bad=1; }
  return "$bad"
}

step "every test is in the gate" unlisted
step "version agreement" bash tests/version-check.sh
step "size budget" size_budget
if ! setup; then failed+=("setup"); finish; fi
for s in "${RUN[@]}"; do
  step "${s%% *}" run_check "${s%% *}" "${s##* }"
done
# Again at the end, in case a run left a new file behind in tests/.
step "every test is in the gate (after the run)" unlisted
finish
