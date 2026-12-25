#!/usr/bin/env bash
# Run from any directory after building vr/dist.
set -euo pipefail
cd "$(dirname "$0")/../.."
export NODE_PATH="$PWD/tests/browser/node_modules${NODE_PATH:+:$NODE_PATH}"
node tests/city-check.cjs
node tests/travel-check.cjs
