# Blocktown Radio · Roadmap to v3

[Delivery tracker #19](https://github.com/okaynowhat/Blocktown-Groove/issues/19) · [Block Party plan](BLOCK_PARTY.md) · [The Last Ferry](THE_LAST_FERRY.md) · [Edition guide](EDITIONS.md)

Sam has found a radio in the old ticket booth. You put three dancers on air. Ten neighbourhoods can hear you, and each has a request. When the last one answers, choose the roof or the ferry for the closing show.

**Released as 3.0.0 on 26 December 2026.** Open the game, press **Q**, choose **Explore first** if prompted and press **M → Blocktown Radio**. No account, external server, completed district or time limit is required. The milestone numbers below (2.1 to 2.7) were planning targets on the way to 3.0.0, not published versions. WebXR stays at 0.9.0.

## What the v2 plan delivered

[Block Party](BLOCK_PARTY.md) planned small, testable releases. Several later features were already playable together in rc.16. [PR #10](https://github.com/okaynowhat/Blocktown-Groove/pull/10) connected them into a ten-district campaign. The second release goal concerned portability. Reaching it depends on preserving both editions' original saves.

| Target | What to keep | What the next version must prove |
| --- | --- | --- |
| rc.15–16 | Rewards before results, permission per dancer, quick start, route finding, Tap and Lanes, calm effects and practice | A new player can start immediately. A practice round never changes a competitive result. |
| 1.0 | PS4 Pro as the 2D reference device, separate Quest review | Actual browser input, audio, pace, persistence and rooms still need hardware sessions. |
| 1.1–1.2 | Map pins, passport, home floor, trophies, trails and driving | Make requests reachable. Use earned designs without spending blocks or overwriting the home floor. |
| 1.3–1.4 | Touring, local posters, family turns, championship checkpoints and applied lessons | Give a builder, a beginner and a dancer different jobs in one show. Let a family stop after a song. |
| 2.0 | Preview an offline copy in an empty slot. Keep edition-specific data on the source device. | Preserve another tab's changes at confirmation. Keep transferring a dancer separate from exchanging a running order. |

### Handoff from PR #10

The handoff started at cc832a5. Changes through e774c88 address [#7](https://github.com/okaynowhat/Blocktown-Groove/issues/7) and [#8](https://github.com/okaynowhat/Blocktown-Groove/issues/8). A stale destination is rejected with a fresh slot search. Import rereads and writes the latest stored profiles, avoiding a second save from an outdated active profile. It does not provide transactional locking between simultaneous localStorage writers.

The WebXR runner previously forced SwiftShader on every machine. It now reports the renderer, checks for software fallback in accelerated runs and lets a developer rerun one failing group. The two-tab test waits for both the committed write and the other page's update. Performance budgets are unchanged.

## Release sequence and acceptance checks

| Target | Playable change | Acceptance route |
| --- | --- | --- |
| [2.1 · #11](https://github.com/okaynowhat/Blocktown-Groove/issues/11) | Host a three-song set with Sam, Wes and Greta. Replace any unplayed song with a starter or a defeated rival. | Change the order, switch controls, finish one song, interrupt the second, reload and continue. Compare local results, quests, coins and bests. |
| [2.2 · #12](https://github.com/okaynowhat/Blocktown-Groove/issues/12) | Answer ten listeners with short dances, signal puzzles and pinned reports. | Revisit an old crown, try a locked district and a tour, retry a missed request and keep all ten replies through reload. |
| [2.3 · #13](https://github.com/okaynowhat/Blocktown-Groove/issues/13) | Preview a saved floor or a crown design and cue a companion per song. The lights shift halfway through. | Undo a change, reset, choose a scene and pause the song. Check silent, calm, high contrast and low detail. Original workshop edits survive. |
| [2.4 · #14](https://github.com/okaynowhat/Blocktown-Groove/issues/14) | Assign each turn to a profile or guest. Choose dancing, a one-button spotlight or a skip at handoff. | Pass the same controller around, lose a guest slot, resume with the original host and save a shared programme. Online permission stays with its owner. |
| [2.5 · #15](https://github.com/okaynowhat/Blocktown-Groove/issues/15) | Rehearse a difficult eight-beat phrase. Solve equipment, routing and mystery-caller jobs. | Check paired arrows, early, late and missed groups. A silent or zero-hit song can finish. Coaching never replaces a result. |
| [2.6 · #16](https://github.com/okaynowhat/Blocktown-Groove/issues/16) | Edit and exchange a local set card with the stationary WebXR start screen. | Preview every chart ID, try both file pickers, reject unknown formats and locked selections, and confirm replacement separately. Retest ordinary travel. |
| [2.7 · #17](https://github.com/okaynowhat/Blocktown-Groove/issues/17) | Stage a rooftop or ferry finale after ten replies. Keep a PNG with the cast, lighting, results and district stamps. | Finish each route, retry a song, check ten callbacks and switch venues. The original ferry ending, balance and campaign rewards remain independent. |
| [3.0 · #18](https://github.com/okaynowhat/Blocktown-Groove/issues/18) | Qualify a specific commit. | Complete the test record below and [device checklist](THE_LAST_FERRY.md#how-to-decide-whether-to-ship). Reconcile release files only after review. |

**Build order.** The set and save contract come first. District calls, coaching, lighting and cards can then be checked separately. Family play uses the light desk. The finale depends on completed requests, scenes and handoffs. Neither Academy exercises nor WebXR transfer is required for either ending.

## Ten local stories

| Stop | Request | Reply |
| --- | --- | --- |
| Downtown | Try Sam’s sidestep | The ticket booth starts dancing |
| Sunset Shore | Build a wave of lamps | The smallest dancers can see |
| Frosty Harbour | Deliver a forecast | Gran sees the fog lift |
| Lightning Hills | Dance for the night shift | The miners hear you |
| Neon Night | Rebuild a theatre sign | The door lights the street |
| Cloud Harbour | Carry a rooftop forecast | Clear skies for the stage |
| Desert Circuit | Start the drivers | Ten flags wave together |
| Volcano Valley | Light the ridge | The builders find their way home |
| Coral Deep | Carry a sound check | The reef answers |
| Star Station | Send the beat into orbit | The city shares one frequency |

For a report, choose **Pin caller**, follow the marker and return to the listener’s request while standing beside them. If a district is locked, earn the preceding crown in The Last Ferry. Completed requests are permanent on the host’s profile.

## Local data and rollback

- The optional 2D slot field `air` holds ten reply bits. `radio` holds three chart IDs, three scene choices, three companion cues, local host positions, venue and up to three finished turns. A turn records hit count, input style and optional grouped coaching totals or a skip. The difficult phrase is an index. Raw timestamps are discarded.
- Solo, local and guest turns leave story victories, coins, ranked and assisted bests, quest totals and room messages alone. The host can replay, retry or restore the starter set. Save a PNG before clearing results.
- The standalone JSON card is `{"format":"btg-set-1","ids":["r1","s1","f1"]}`. Limit 1,024 bytes. Exactly three recognised IDs and no extra fields. Repeated songs are allowed. The receiving player must have access to every selection. WebXR edits last on the start screen only. Export before leaving or rebuilding that screen.
- The existing [travel file](FORMATS.md#town-and-local-progress-copies) continues to carry the shared dancer. Neither transfer format carries Radio results, host choices or listener stamps. Keep the original browser data.
- For a rollback drill, use a temporary browser profile. Save a Radio show and a story prize, load the same origin with the PR #10 build, change an ordinary field, then reopen Radio. Verify both the new value and the show. Avoid replacing a real player's data during verification.

## Release evidence and remaining work

Use [the repository checks](../tests/README.md) with local dependencies. Keep a clean copy of each build. Use `CHROMIUM` for an installed browser and point `NODE_PATH` at the pinned browser test dependencies. From the repository root run

```sh
node tests/es5-check.js
node tests/backoff-check.js
(cd vr && npm run check)
bash tests/browser/check.sh
(cd vr && E2E_GROUP=tabs npm run e2e)
(cd vr && E2E_GPU=1 npm run e2e)
```

The default WebXR run uses software rendering. A single group isolates a failure. The accelerated run requires an identified hardware renderer. Record the browser, device, build, input method and failed steps. Recheck fixes on the original device.

| Manual gate | Record before promotion |
| --- | --- |
| First visit | Five anonymous sessions. Aim for four players starting a dance unaided in 90 seconds and independently resuming a set. Record where help was needed. |
| PS4 Pro | Controller and pointer-only runs, legibility, sound, persistence after browser restart and mixed rooms. |
| Phone | Portrait and landscape, safe areas, interruption during a dance and file handling. |
| Quest 2 and newer Quest | Run the [WebXR checklist](../vr/docs/TESTING.md). Check tracking loss, reach, comfort, performance, seated use and recovery. Keep headset driving disabled. |
| Release review | Done for 3.0.0. See the release record below. |

Automated fixtures can advance a clock, inject hits and seed crowns. They establish state transitions and recovery. Only observed sessions can establish rhythm difficulty, unaided discovery and device comfort.

## Release record · 3.0.0

Radio was rebuilt on top of the released 2.0.0 line, which added the 17 later Last Ferry fixes the review branch lacked. On that tree the syntax, relay backoff, WebXR type check, 3,208 unit tests, the WebXR build, all 24 browser checks, the 51-check campaign run, the first-visit run, the real-time offline set (`tests/radio-offline.cjs`) and the copied-profile rollback (`tests/radio-rollback.cjs`) passed in desktop Chromium. The browser suite covers each milestone: set editing and resume (2.1), ten requests (2.2), the light desk (2.3), guest and profile turns (2.4), coaching and studio jobs (2.5), set cards through both file pickers (2.6) and both closing venues with the programme (2.7).

The accelerated WebXR emulator suite passed on a hardware GPU for the 2.0.0 line, as recorded in [FERRY_CHECKS.md](FERRY_CHECKS.md#hardware-gpu-run-and-release--26-december). It was not repeated for 3.0.0. Radio changes one WebXR file, the start screen that exchanges set cards, and the unit tests and the cross-edition browser checks cover it.

**Shipped with every manual gate in the table above unverified**, by the project owner's decision: five first visits, PS4 Pro, phone, Quest 2 and a newer Quest. They are tracked in [issue 31](https://github.com/okaynowhat/Blocktown-Groove/issues/31).
