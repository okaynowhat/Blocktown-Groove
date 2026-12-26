# Route editor handoff · 26 December 2026

**Superseded.** This was the handoff note for the 3.2 route editor on 26 December 2026. The work it describes was merged and released in 4.0.0, together with the later lines. It is kept for the history of the branch stack and the test commands. For the current state read [THE_NIGHT_LINE.md](THE_NIGHT_LINE.md#what-shipped-in-400).

**Original note.** Start at [draft PR #30](https://github.com/okaynowhat/Blocktown-Groove/pull/30), branch `codex/v4-route-editor`. The last gameplay change is [53d3156](https://github.com/okaynowhat/Blocktown-Groove/commit/53d3156235ec5535ff4eca79b6174e74c19cd186).

## Resume in a fresh checkout

```sh
git clone --branch codex/v4-route-editor https://github.com/okaynowhat/Blocktown-Groove.git
cd Blocktown-Groove
git status --short --branch
git log -3 --oneline
node scripts/night-preview.mjs
```

Open **Blocktown-Groove-Route-Editor.html** and choose **Build a route**. The builder refuses to overwrite an existing file. Pass a new output path on subsequent runs. No installed dependencies are required to make the preview. The tested HTML has SHA-256 `e383e2df340cc5786c7f932c88138a6bda348ed8891279d61e41b62499578b7d`.

Select tracks 2 and 4 to complete the Market route with the prebuilt pier. Apply, choose the 18:00 departure, let Sam signal and ride. Expect 18:15 Downtown on the postcard. Replay, edit, clear, select 1, 3 and 5, apply and retain the tram until 22:00. Both groups should ride and the pier kiosk should open. Check the linked morning after reload.

## Branches and decisions

| Branch or task | State and next action |
| --- | --- |
| [#10 · The Last Ferry](https://github.com/okaynowhat/Blocktown-Groove/pull/10) | Separate v2 review branch. Its observed head 194bbb0 contains later fixes and tests absent from the base of #20. Check the live head and reconcile these upstream before release. Read the verification notes on that branch. |
| [#20 · Radio](https://github.com/okaynowhat/Blocktown-Groove/pull/20) | Radio at 406ecce targets #10. Recheck transfers, storage and all browser cases after synchronizing. |
| [#28 · design](https://github.com/okaynowhat/Blocktown-Groove/pull/28) and [#29 · pilot](https://github.com/okaynowhat/Blocktown-Groove/pull/29) | #28 targets Radio. #29 at 3fbbd94 targets #28. Preserve this baseline for the [five first-time sessions](NIGHT_LINE_PLAYTEST.md) under #22. Zero sessions observed. |
| [#23 · editor](https://github.com/okaynowhat/Blocktown-Groove/issues/23) | #30 targets #29. Review the browser evidence and test a physical controller. Keep the existing safety and release gates in #8, #9, #18 and #27. |
| [#21 · v4](https://github.com/okaynowhat/Blocktown-Groove/issues/21) | After the pilot review, start [#24 with the fog transfer](NIGHT_LINE_DISTRICTS.md) and [#25 with the optional handoff](NIGHT_LINE_FAMILY.md). Both are designs. #26 depends on both. [Roadmap](THE_NIGHT_LINE.md) |

Use draft branches for changes. Preserve existing player progress, the offline path, English and Estonian and the headset driving lock. Do not treat automated play as human usability evidence. The latest release evidence belongs in [#27](https://github.com/okaynowhat/Blocktown-Groove/issues/27), with VR failures in [#8](https://github.com/okaynowhat/Blocktown-Groove/issues/8).

## Code and data

- Work in `play.html` for the ES5 game. Find `routeMap`, `routeSolve`, `routeEditor`, `cleanNight`, `nightView`, `nightOpen`, `persist` and `pollPad`. The shipped page needs `net.js` alongside it. The standalone script bundles that module.
- There are six track bits, 64 layouts and four simple paths. The solver minimizes missing segments then time. The editor keeps committed `mask`, editable `draft`, and bounded undo and redo. Compare the stored slot before saving. Keep the other two slots and player-owned builds intact.
- Normal play uses `blocktown-groove-v2`. The standalone file uses `blocktown-night-preview-v1`. The version 2 journey is local to the player. An older pilot journey defaults to the Clock line. A copied rollback preserved non-route data, completed journeys and song choice, but 3.1 dropped custom tracks and history and reset an open workshop to setup. Use disposable profiles when testing either direction.

## Repeat the checks

Use Node 22.12 or newer. From a fresh checkout, install the pinned packages. Use an installed browser via `CHROMIUM` or install Playwright Chromium.

```sh
(cd tests && npm ci --ignore-scripts)
(cd tests/browser && npm ci --ignore-scripts && ./node_modules/.bin/playwright install chromium)
(cd vr && npm ci --ignore-scripts && npm run check)
export NODE_PATH="$PWD/tests/browser/node_modules:$PWD/tests/node_modules"
node tests/es5-check.js
node tests/backoff-check.js
bash tests/browser/check.sh
node tests/route-inputs.cjs Blocktown-Groove-Route-Editor.html
node tests/radio-offline.cjs
(cd vr && npm run e2e)
```

See [test setup](../tests/README.md) for the official signing vectors. Keep live relay tests separate because they publish public events. Use the existing approval only within its scope. The local browser and WebXR tests do not need public posting.

**Passed on this branch.** Full browser job, all 64 layouts, two simulated controller runs, six muted standalone journeys across language and input combinations, separate offline Radio test, ES5, signing interoperability, local backoff, VR type checks, 3,204 unit tests and build. The approved live run reported acceptance, live delivery, read-back, replacement and pacing on all three relays.

**VR is not qualified.** The accelerated check rejected SwiftShader. The standard emulator run stopped in the two-tab group after 64 passes and four failures. The unchanged desktop group passed 17/17 with software compositing and the two-tab group passed 4/4 independently. Timing, performance, pad and interaction failures remain. Check the latest comments on #8 before repeating tests. A timeout can skip later checks in a group.

```sh
cd vr
E2E_GPU=1 npm run e2e
E2E_GROUP=desktop npm run e2e
```

Run the first command on real GPU hardware. The independent group names in `test/e2e/run.mjs` are desktop, battle, xr, exit, left, tabs, capture, layout, file, performance, downtown, places, academy, districts, vehicles, districts7, online and access. Use one group per process to isolate timeouts. Record renderer, revision, remaining failures and any skipped cases. Keep timing and resource thresholds unchanged.

## Recovery copy

The separate [VR input experiments branch](https://github.com/okaynowhat/Blocktown-Groove/tree/codex/recovery-vr-input-experiments) preserves an older working tree based on cc832a5. It is an archive for comparison with #10. It includes test helpers for waiting on rendered frames, pad timing, Academy input and a stricter relay probe. It does not contain the route editor or the latest #10 follow-ups. Inspect changes individually before considering any port. No release or test claim in this document applies to that snapshot.
