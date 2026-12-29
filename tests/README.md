# Tests

## The release gate

State at 4.1.0: the gate passed on the build machine (35 steps, about 11 minutes) and the proof below caught all 28 deliberate breaks, in two runs. The three workflows that call the gate have not run on GitHub since they were changed. Everything here runs in one desktop browser (headless Chromium): a pass says nothing about a real PS4, phone, headset or controller. For those see [the Gate A checklist](../docs/GATE_A.md).

One script decides whether a version may go out: `tests/browser/check.sh`. The pull request checks
(`checks.yml`), the Pages deploy (`pages.yml`) and the release (`release.yml`) all run it, and none of them goes on
unless it exits 0. The release job, the only one that can write a tag, starts only after the gate passed in the
same run.

Run it from the repository root with Node 22.12 or later:

```sh
(cd vr && npm ci --ignore-scripts && npm run check)
(cd tests && npm ci --ignore-scripts)
(cd tests/browser && npm ci --ignore-scripts && ./node_modules/.bin/playwright install chromium)
bash tests/browser/check.sh
```

Set `CHROMIUM` to an existing Chromium executable to skip the browser download. Everything stays on the
machine: pages come from the checkout and sockets go to `tests/relay.js` or to small servers on `localhost`.

The gate runs these steps in order and prints a summary with every failed step at the end
(`GATE_FAIL_FAST=1` stops at the first failure; `GATE_STEP_SECONDS` limits one step, 900 by default):

1. **Every test is in the gate.** Each file in `tests/` and in its folders (only `node_modules` is not looked
   into) must be on the run list, on the skip list (with a reason) or on the list of known files at the top of
   `check.sh`. A new file that nobody listed fails the gate, so a test cannot be forgotten.
2. **Version agreement** (`tests/version-check.sh`): `VERSION`, `var VERSION` in `play.html` (which must be
   there exactly once), the newest entry of `CHANGELOG.md` (the first heading that is not `[Unreleased]`; it
   must read `## [x.y.z] - YYYY-MM-DD` and have at least three lines of text) and the footer of `index.html` in
   both languages must name the same version.
3. **Size budget:** `play.html` may be at most 640,000 bytes.
4. **Thirty-five check scripts**, quick ones first. Each must exit 0 and print at least the number of passed
   lines written next to its name in `check.sh` (lines that start with `PASS` or `ok`, or carry the word `OK`),
   so a script that was emptied or cut short does not pass. When a check gains or loses a part, change its
   number in the same commit. For `code-check.js`, `backoff-check.js`, `editions-check.mjs` and
   `radio-offline.cjs` the number is 1, because they print one result line: for these four the count proves
   little.
   `es5-check.js`, `crypto-check.js`, `code-check.js`, `backoff-check.js`, `flood-check.js`, `deliver-check.js`,
   `editions-check.mjs`, `pages-check.cjs`, `backup-check.cjs`, `tabs-check.cjs`, `locker-check.cjs`, `bench-check.cjs`, `human-check.cjs`, `radio-rollback.cjs`, `lines-rollback.cjs`, `interop-400.cjs`,
   `press-lock.cjs`, `city-check.cjs`, `town-check.cjs`, `rhythm-check.cjs`, `story-check.cjs`,
   `campaign-check.cjs`, `night-check.cjs`, `route-check.cjs`, `route-inputs.cjs`, `controller-route.cjs`,
   `lines-check.cjs`, `lines-pad.cjs`, `hijack-check.cjs`, `relay-link.cjs`, `room-flood.cjs`, `forget-check.cjs`,
   `travel-check.cjs`, `first-visit.cjs`, `radio-offline.cjs`.

Not run by the gate, each named on its skip list:

- `real-relay-check.js` publishes test events to public relays. It is never part of an automatic run.
- `verify-webxr.mjs` is for the VR edition only: a recorded run on real graphics hardware from a clean checkout,
  started by hand (see [the device review](../docs/DEVICE_REVIEW.md)).
- `relay.js` (the local test relay), `online-lab.cjs` (shared functions of the online checks) and `ports.js`
  (picks free ports on the machine, so two runs at the same time do not collide) are helpers.
- `gate-proof.sh` is the proof below.

The VR unit tests and build run in the `vr-build` job before the gate (`npm run check` in `vr/`). The VR headset
suite (`npm run e2e` in `vr/`) is in no workflow.

### Proof that the gate can fail

`bash tests/gate-proof.sh` copies the working tree to a temporary folder, runs the whole gate there once, then
makes one deliberate break at a time and checks that the gate stops at the step meant to catch it. The breaks:
a signature check that accepts everything, three ways of losing data when an old save is loaded, four kinds of
version disagreement, a changelog heading without a date, a second `var VERSION=` in a comment, a `play.html`
padded past the size budget, a new file that nobody listed (in `tests/` and in `tests/fixtures`), a check script
replaced by one line that prints PASS, a hit window of half a second, a timing setting that does nothing, a
challenge won with fewer points, confetti in calm mode, a grown-up page without its explanation, a save that
overwrites another tab's other player, a deletion request that names one vote, keys made with `Math.random`,
broken Play links, a page script that stops at its first line (both pages), a built-in that old browsers lack,
`BTG_NET` set in the caller's shell, and a changed stored build. It is slow (the whole gate once, then about
fifty minutes for all cases; name cases on the command line to run a few), so it is not part of the gate. Run
it before a release and whenever `check.sh` or a workflow changes. The comment at the top of the script lists
the cases and options.

The gate drops `BTG_NET`, `BTG_PLAY` and `BTG_REALTIME` before it starts. Those variables point single checks at
other files when a check is run by hand; inside the gate only the checkout counts.

### What the single scripts are

- `es5-check.js` (`npm run es5`): `play.html`, `index.html`, `parents.html` and `net.js` use only ES5 syntax.
  Every inline script is parsed whatever attributes its tag has, and a page with no inline script fails.
  The parsed code is also searched for built-in objects and methods newer than ES5 (`Promise`, `Set`, `Map`,
  `Object.assign`, `Array.from`, `padStart`, `includes` and others, listed in the script), because the browser
  tests run in a current Chromium and would not notice them. `typeof Name` is allowed. The list was not made
  on a PS4: nobody has looked which of these a console really lacks.
- `pages-check.cjs`: opens `index.html` and `parents.html` in English and Estonian at a desktop and a phone
  size. It fails on a script error, on a request to another address, on a local link or picture that
  `pages.yml` would not publish, on a text missing in one language, on a link or button under 44 px tall, on a
  Play link that does not reach `play.html`, and when the note about what has been tried no longer names the
  one browser, or the invitation to report is no longer addressed to grown-ups.
- `crypto-check.js` (`npm run crypto`): SHA-256 and Schnorr signatures in `net.js`. It signs the four official
  BIP-340 signing vectors, verifies vectors 0 to 14 (five must be accepted, ten refused), signs and verifies
  random events against a reference library in both directions, and refuses messages with a correct id and a
  wrong signature (flipped bits, another key, all zeros, a forged "already checked" mark). Any mismatch exits 1.
  The vectors are stored as `bip340-vectors.csv`, a copy of `bip-0340/test-vectors.csv` from the `bitcoin/bips`
  repository, and pinned by their SHA-256 hash inside the script, so nothing is downloaded. Vectors 15 to 18
  sign messages that are not 32 bytes long; `net.js` refuses those on purpose, and the check says so.
- `code-check.js` (`npm run code`): the three check digits of a full code and the slow six-part key stamp against
  an independent computation, with fixed vectors.
- `backoff-check.js` (`npm run backoff`): the client backs off when a relay answers rate-limited or keeps
  refusing. Uses a free port on localhost. Exits 1 on failure.
- `flood-check.js` (`npm run flood`): a hostile socket server on localhost sends forged messages. They must be
  rejected cheaply, signature checks stay inside their budget, an honest relay is not starved and a relay that
  keeps sending rubbish is dropped. Starts `relay.js` on a spare port as the honest relay.
- `deliver-check.js` (`npm run deliver`): the deletion request reaches every relay over its own connection and
  each answer (took it, refused, silent, unreachable) is reported.
- `backup-check.cjs`: three reloads of one unreadable save leave one backup, not three.
- `tabs-check.cjs`: two real tabs of one browser with the same or different players, with and without storage
  events, a player made or deleted in one of them, and storage cleared during a game.
- `locker-check.cjs`: when Sam's Locker makes a copy, what a copy never holds, every way back, deletion, a full or
  blocked store and a damaged locker.
- `bench-check.cjs`: the Tune-up Bench by keyboard, simulated controller, mouse and simulated touch.
- `human-check.cjs`: a test dancer whose presses are early or late by a random amount plays thirty songs per row and prints
  arrows hit and score. The spreads (30, 65 and 120 ms) are assumptions, not measurements of children. It also
  limits how much a wrong offer of the bench may cost.
- `press-lock.cjs`: keys, a controller button and taps repeated through the end of a song do not choose
  anything on the page that follows. Also: a finger on a dance pad of the phone layout when the song ends, a
  key or right mouse button whose release never arrives, and late arrow or D-pad presses, which must not move
  the chosen button. Touch and controller are simulated.
- `npm run relay` starts the local relay on port 7777. Open `play.html?relay=ws://localhost:7777` in two browser
  windows to try online play locally.
- `npm run real-relays` is `real-relay-check.js`: it needs an open network connection and writes to public relays. It exits 1 unless every relay accepted, delivered, replaced and read back the test events.

The browser scripts fail on an uncaught page error, and also on an error printed to the console, because the
game catches errors inside its frame loop and prints them.

## If the site deploy fails with "Deployment failed, try again later"

The Pages deployment is identified by the commit hash. When the first attempt for a commit fails on
GitHub's side, re-running the same commit can keep failing. Push any new commit and let the deploy
run again.

## Offline browser checks

The city check uses a temporary copy with a test hook, a stub WebSocket and simulated saves, inputs and dance results. The travel check loads the production files from the checkout through Playwright routing, exercises both file pickers and verifies an offline copy after a round trip. Neither scenario requires public relays.

The gameplay suites expose internal state only in a temporary page. They can inject note judgements, advance walking steps or seed earlier wins. The transfer suite uses actual browser file pickers on a local origin. No new public posts are required.

After a version or content change, run `node tests/editions-check.mjs --write` from the repository root and review the generated changes. Run without the flag to check for drift.

See [campaign test notes](../docs/FERRY_CHECKS.md) for what still needs human and device testing.


## Offline Radio archive · #18

Extract the review archive into an empty folder. From the repository root, after installing the browser test dependencies above, point the test at the extracted 2D game.

```sh
NODE_PATH="$PWD/tests/browser/node_modules" node tests/radio-offline.cjs /path/to/extracted/play.html
```

Omit the final argument to check this checkout, which is what the gate does. The one-minute check opens a fresh offline browser, plays the starter set in real time using repeated Space presses, reloads after the first song and checks the programme download. It fails on page errors, attempted external requests or a changed first result. It uses no test hooks. Its automatic taps give no information about human timing or how easily a player finds Radio.

## The Night Line · offline route checks

The gate runs the scripts below. To run them individually, install the browser dependencies above and use the repository root.

```sh
export NODE_PATH="$PWD/tests/browser/node_modules"
node tests/night-check.cjs
node tests/route-check.cjs
node tests/controller-route.cjs
node tests/lines-check.cjs
node tests/lines-pad.cjs
```

The first covers the depot, three journeys and earlier player progress. The second compares all 64 track layouts against an independent list of simple paths. It also checks real clicks on the scaled map, editing across reloads, invalid data and two-tab conflicts. The last supplies a simulated gamepad after Quick play and verifies muted travel in both languages, including held inputs during reconnection. These checks do not replace physical device testing.

For an end-to-end check of the actual offline file, run `node tests/route-inputs.cjs` with the same browser dependencies. The script creates an isolated temporary copy, or accepts the path to an existing preview as its first argument. It checks six muted journeys from first launch to the morning, with mouse, keyboard and touch separately in English and Estonian. The gate runs this matrix with a temporary copy.

### Lines N2 to N5, shared turns and First Light

`tests/lines-check.cjs` plays the first line, then every later line through the real controls: both failing transfers and the working one on N2, each missing sign detail on N3 by keyboard only, both wrong loads on N4 and three wrong card orders on N5. It covers the line map, the workshop on a second switchboard, a stale second tab, both First Light endings with an interrupted ride, the eight district stop signs (only that drawing them raises no error, not what each sign shows), every incomplete combination of middle lines, a damaged record, and shared turns in Estonian at 320 px with touch on a second player. Only the lock matrix and the damaged record are seeded. It compares coins, scores, Ferry, Radio and the other players before and after.

`tests/lines-pad.cjs` uses the simulated gamepad for shared turns in both languages, including a second pad picked up with a button held during a handoff.

`tests/lines-rollback.cjs` loads a save with network progress into the 3.0.0 build and into the 3.2 route editor build, changes it there and returns. `tests/radio-rollback.cjs` does the same with the build from before Blocktown Radio. The three earlier builds are stored as they were in `tests/fixtures/rollback` (never edit them), so both scripts run from any clone and are part of the gate. Each stored file is pinned by its SHA-256 hash inside the script (as are the two 4.0.0 files in `interop-400.cjs`), and with Git history at hand it is also compared with the commit it came from. Two extracted `play.html` files can be given as arguments instead.

These checks establish state changes and recovery. They do not show that a first-time player understands a line. See [the playtest protocol](../docs/NIGHT_LINE_PLAYTEST.md).


## Online checks on the local relay

The gate also runs the scripts below. They need the packages of this folder as well as the browser ones
(`cd tests && npm ci --ignore-scripts`). Every page is served from the checkout, every socket goes to
`tests/relay.js` or to a small server inside the test on `localhost`, and a socket to any other address is refused
by the test before it is opened. No public relay is contacted, and `real-relay-check.js` is not part of any of
them.

```sh
export NODE_PATH="$PWD/tests/browser/node_modules"
node tests/hijack-check.cjs
node tests/relay-link.cjs
node tests/room-flood.cjs
node tests/forget-check.cjs
node tests/interop-400.cjs
```

- `hijack-check.cjs`: a stranger tries to take over a build code or a challenge code: a backdated twin, six newer
  keys, forty entries under other names, a key ground to match the check digits (beside the friend, and alone when
  the friend's entry is gone, for builds and for challenges, where looking at the page must remember nothing), a friend whose entry is only on a relay that answers late or never, two answers with
  the same stamp, and a swap after a first visit. Also the wire format of a share, the eight boxes with a
  controller, the saved memory of codes and the layout of the new screens in both languages.
- `relay-link.cjs`: a `?relay=` link on a made-up outside address with a stub socket. The link must get the
  grown-up page, never switch online play on, print host names only, leave out host names long enough to carry a sentence and keep its shape with long addresses. Also:
  switching the saved setting off from a link visit, a player switched on by 4.0.0 being asked once more, and the
  usual relays staying on the deletion list whatever links were agreed to. The last part uses the local relay to
  show that a local copy behaves as before.
- `room-flood.cjs`: a hostile relay floods a dance room, a leaderboard and a code search with forged messages while
  the game keeps drawing frames, no signature check runs during a song or outside the queue, and a forged message
  under the host's key cannot stop a guest from following the host.
- `forget-check.cjs`: deleting a player who went online: the page before anything connects, all three relays
  asked, silent and refusing relays reported, retry, device-only deletion, a relay that really deletes, and a
  4.0.0 save that first publishes through another relay.
- `interop-400.cjs`: plays builds, reactions, scores and rooms between 4.0.0 and this build in both directions,
  pairs each page with the other version's `net.js`, and takes a save with the new optional fields to 4.0.0 and
  back. The 4.0.0 files are stored as released in `tests/fixtures/4.0.0` (never edit them); with Git history at
  hand the script also compares them with the release commit.

`online-lab.cjs` holds what these share. Setting `BTG_PLAY` and `BTG_NET` to the files of another build runs
a check against that build; against 4.0.0 each of the first four fails, which is how the fixes were shown to matter.

These checks run in one desktop browser on a fast machine. They say nothing about an old console browser, real
relay software or whether a child compares stamps.
