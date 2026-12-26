# Tests

Run `npm install` in this folder first.

- `npm run es5`: checks that `play.html`, `index.html` and `net.js` use only ES5 syntax.
- `npm run crypto`: checks SHA-256 and Schnorr signing in `net.js` against the official BIP-340
  vectors and a reference library. Download the vectors first:
  `curl -o bip340-vectors.csv https://raw.githubusercontent.com/bitcoin/bips/master/bip-0340/test-vectors.csv`
- `npm run relay`: starts a small local Nostr relay on port 7777 that verifies every event. Open
  `play.html?relay=ws://localhost:7777` in two browser windows to try online play locally.
- `npm run backoff`: checks that the client backs off when a relay answers rate-limited or keeps refusing.
- `npm run real-relays`: publishes a few test events to the default public relays in a test namespace and
  reports acceptance, read-back, live delivery, replacement and pacing. Needs an open network connection.

## If the site deploy fails with "Deployment failed, try again later"

The Pages deployment is identified by the commit hash. When the first attempt for a commit fails on
GitHub's side, re-running the same commit can keep failing. Push any new commit and let the deploy
run again.

## Offline browser checks

Run these commands from the repository root with Node 22.12 or later.

```sh
(cd vr && npm ci --ignore-scripts && npm run check)
(cd tests/browser && npm ci --ignore-scripts && ./node_modules/.bin/playwright install chromium)
bash tests/browser/check.sh
```

Set `CHROMIUM` to an existing Chromium executable to skip the browser download. The launcher exposes the pinned Playwright installation to the browser scripts. The city check uses a temporary copy with a test hook, a stub WebSocket and simulated saves, inputs and dance results. The travel check loads the production files from the checkout through Playwright routing, exercises both file pickers and verifies an offline copy after a round trip. Neither scenario requires public relays.

The browser job runs the city, travel, edition, town, rhythm and story checks. The gameplay suites expose internal state only in a temporary page. They can inject note judgements, advance walking steps or seed earlier wins. The transfer suite uses actual browser file pickers on a local origin. No new public posts are required.

After a version or content change, run `node tests/editions-check.mjs --write` from the repository root and review the generated changes. Run without the flag to check for drift.

See [campaign test notes](../docs/FERRY_CHECKS.md) for what still needs human and device testing.


## Offline Radio archive · #18

Extract the review archive into an empty folder. From the repository root, after installing the browser test dependencies above, point the test at the extracted 2D game.

```sh
NODE_PATH="$PWD/tests/browser/node_modules" node tests/radio-offline.cjs /path/to/extracted/play.html
```

Omit the final argument to check this checkout. The separate one-minute check opens a fresh offline browser, plays the starter set in real time using repeated Space presses, reloads after the first song and checks the programme download. It fails on page errors, attempted external requests or a changed first result. It uses no test hooks. Its automatic taps give no information about human timing or how easily a player finds Radio.

## The Night Line · offline route checks

The browser job also runs the three scripts below. To run them individually, install the browser dependencies above and use the repository root.

```sh
export NODE_PATH="$PWD/tests/browser/node_modules"
node tests/night-check.cjs
node tests/route-check.cjs
node tests/controller-route.cjs
node tests/lines-check.cjs
node tests/lines-pad.cjs
```

The first covers the depot, three journeys and earlier player progress. The second compares all 64 track layouts against an independent list of simple paths. It also checks real clicks on the scaled map, editing across reloads, invalid data and two-tab conflicts. The last supplies a simulated gamepad after Quick play and verifies muted travel in both languages, including held inputs during reconnection. These checks do not replace physical device testing.

For an end-to-end check of the actual offline file, run `node tests/route-inputs.cjs` with the same browser dependencies. The script creates an isolated temporary copy, or accepts the path to an existing preview as its first argument. It checks six muted journeys from first launch to the morning, with mouse, keyboard and touch separately in English and Estonian. This matrix is separate from the main browser job.

### Lines N2 to N5, shared turns and First Light

`tests/lines-check.cjs` plays the first line, then every later line through the real controls: both failing transfers and the working one on N2, each missing sign detail on N3 by keyboard only, both wrong loads on N4 and three wrong card orders on N5. It covers the line map, the workshop on a second switchboard, a stale second tab, both First Light endings with an interrupted ride, the eight district stop signs, every incomplete combination of middle lines, a damaged record, and shared turns in Estonian at 320 px with touch on a second player. Only the lock matrix and the damaged record are seeded. It compares coins, scores, Ferry, Radio and the other players before and after.

`tests/lines-pad.cjs` uses the simulated gamepad for shared turns in both languages, including a second pad picked up with a button held during a handoff.

`tests/lines-rollback.cjs` is not part of the browser job because it reads earlier builds from Git history. It loads a save with network progress into the 3.0.0 build and into the 3.2 route editor build, changes it there and returns. Run it from a full clone:

```sh
NODE_PATH="$PWD/tests/browser/node_modules" node tests/lines-rollback.cjs
```

These checks establish state changes and recovery. They do not show that a first-time player understands a line. See [the playtest protocol](../docs/NIGHT_LINE_PLAYTEST.md).
