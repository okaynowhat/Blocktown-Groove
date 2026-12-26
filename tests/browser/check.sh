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
