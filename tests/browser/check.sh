#!/usr/bin/env bash
# Run from any directory after building vr/dist.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NODE_PATH="$PWD/tests/browser/node_modules${NODE_PATH:+:$NODE_PATH}"
node tests/city-check.cjs
node tests/travel-check.cjs
node tests/editions-check.mjs
node tests/town-check.cjs
node tests/rhythm-check.cjs
node tests/story-check.cjs
node tests/night-check.cjs
node tests/route-check.cjs
node tests/controller-route.cjs
node tests/lines-check.cjs
node tests/lines-pad.cjs
# Online checks. They use only this machine: tests/relay.js and small socket servers on localhost.
# They need the packages of the tests folder (cd tests && npm ci --ignore-scripts).
[ -d tests/node_modules/ws ] || { echo "Run (cd tests && npm ci --ignore-scripts) first: the online checks need the local test relay."; exit 1; }
node tests/code-check.js
node tests/flood-check.js
node tests/deliver-check.js
node tests/hijack-check.cjs
node tests/relay-link.cjs
node tests/room-flood.cjs
node tests/forget-check.cjs
node tests/interop-400.cjs
