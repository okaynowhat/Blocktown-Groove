# The Last Ferry · verification record

25 and 26 December 2026 · [PR #10](https://github.com/okaynowhat/Blocktown-Groove/pull/10) · [Tracker #1](https://github.com/okaynowhat/Blocktown-Groove/issues/1)

## What is live

The published 2D game is rc.16 at 39ecae5, with WebXR 0.9.0. [Pages deployment](https://github.com/okaynowhat/Blocktown-Groove/actions/runs/51827868105) succeeded. Ten served files matched the deployment build. A fresh Chromium save reached Sam, earned the first prize, built the stage, delivered the speakers, finished the show, downloaded a poster and survived a reload. The approved public relay test for that build reached all three relays. No new public relay posts were needed for this preview.

## Preview checks

The game changes through 84f6a40 were checked locally. See [commands](../tests/README.md). The 2D tests and travel check ran separately with local Chromium. The integrated VR check used a separate copy of the source tree to preserve the published build under test.

| Check | Evidence |
| --- | --- |
| Syntax and networking | ES5 checks of both HTML pages, parents guide and network script passed. Relay backoff passed. |
| City and controller | First prize after reload, profile opt-in isolation, blocked route, ferry pin, title focus, dialogue navigation, touch layouts in both orientations and both languages passed. |
| Dance | Tap and Lanes score isolation, doubles, timing feedback, interrupted solo play and ten boss endings passed. Historical public results have no reliable input metadata. Live rooms still accept mixed inputs. |
| Story | All ten chapter transitions, including every earlier district after each crown, ticket recovery, five workshop widths, ten delivery routes and ten guest turns passed. |
| Extras | Retry, poster, two local turns, ten championship rounds, field trips with unchanged balance, rooftop edits and the Estonian ending passed. |
| Travel | 2D → VR → 2D through real file pickers passed, including the last hair colour, rejection of an unknown item, preservation of an occupied slot and exclusion of online identity. |
| WebXR build | Type checks, 3,204 unit tests in 38 suites and the production build passed. |
| WebXR focused checks | At 980 × 660 the Play button ended at y438 in English and y488 in Estonian. Keyboard focus, narrow screens and ticket progress passed. Two tabs passed 4/4. The revised desktop steering, profile switch and Estonian driving checks passed in isolation. |

The browser checks simulate successful note judgements, step movement and seed campaign states. They use actual game logic for progression, saving and delivery. A human has yet to play all ten chapters in real time.

## Open WebXR checks · #8

The full published-build end-to-end run was incomplete. A subsequent diagnostic run used isolated groups, headless Chromium, SwiftShader and the free-mouse fallback, with reduced rendering resolution. The isolated online group passed 69 checks using a local relay. This is diagnostic evidence only. Keep the existing budgets and repeat the complete suite on accelerated graphics.

| Area | Observed on the baseline | Retest |
| --- | --- | --- |
| Desktop | The 11 draw calls and 21,898 triangles were within budget. CPU time was 17.57 ms against 4 ms. | Record the GPU, browser, frame time, CPU and allocation samples. |
| Dance and hands | The headset emulator hit 9 of 19 pads in one attempt. Timing, one-handed play, pinch, palm and fingertip checks still failed in some groups. | Verify controller and hand paths separately. Include tracking loss. |
| Locations | Shop, delivery, kiosk and next-day checks failed. Some Academy and ferry checks stopped on missing buttons or timeouts. | Repeat each affected group from a clean profile. Distinguish frame pacing from state or focus errors. |
| Cars and tabs | A steering tap could fall between frames. A parked car could take too long to reappear. The two-tab checks failed in the first run. | Targeted checks passed after corrections. Repeat the full vehicle group and mixed session. |

Keep headset driving disabled. Complete the [device and first-session checklist](THE_LAST_FERRY.md) before release. Record failures against a build, hardware, language and input mode. Reproduce the same route after fixing each blocker.

## PR #10 follow-up · 25 December 2026

**Hold for devices.** [The Last Ferry](THE_LAST_FERRY.md) is a review build. [Block Party](BLOCK_PARTY.md) requires hardware evidence before promotion. The source versions and headset driving lock are unchanged.

The new import check uses two live tabs. A preview waiting in one tab can no longer overwrite newer progress from the other. The file remains available on failure and the player can retry. The full browser checks also cover the last empty slot, malformed files, full storage and a real 2D → WebXR → 2D round trip. ES5, relay backoff, edition comparison, WebXR type checks, 3,204 unit tests and the production build passed.

### WebXR baseline and retests

The run on [e774c88](https://github.com/okaynowhat/Blocktown-Groove/commit/e774c88) used Linux, headless Chromium 158.0.8127.0, Playwright 1.62.1, SwiftShader and IWER. It reported **715 passes and 10 failures**. The first nine were assertions and the last was a browser launch failure. The runner explicitly skipped 47 headset-driving checks. The application bundle was `app-06b9bdc510.js`. The start view drew 21,898 triangles in 11 calls. CPU time was 0.79 ms and software frame time was 43.0 ms. The local room group passed 69 checks, including play across editions. No public relay was required.

| Initial result | Diagnosis and retest |
| --- | --- |
| Six node failures | After turning the camera the old projected button was at y570 and the rendered button at y525. Wait for rendering, hover and the saved move. The node stays in hand on a tour, moves to Sunset Shore and appears in the correct goals. |
| One additional geometry | The ferry guide’s hover highlight first appeared after the initial count. Hover during warm-up too. The ten measured return trips keep 21 geometries and 22 textures. The all-district route keeps 19 and 21. |
| One car entry failure | The seat moves in the dark after the frame has cached the old eye position. Inspect the lit cockpit. The head and car agree at x57, z45 within the original 0.01 tolerance. |
| One ember pause failure | The pre-menu sample and Escape occurred in one frame. Take the sample before the play interval. The clock advances, freezes for the menu and continues without jumping. |
| Allocation browser failed to start | The separate browser ignored `CHROMIUM`. Both launchers now use the same executable and renderer checks. The original 20 kB per frame budget remains in force. |

The updated test files on this branch passed all 52 checks in the five affected groups on a rebuilt copy. Counts were 17 for travel, 2 for all-district memory, 29 for desktop driving, 3 for pausing and 1 for allocation. Allocation was 8.1 kB per frame during play and 7.4 kB during a battle. A separate rerun of the full accessibility group, including hand tracking, seated play, captions and the allocation test, passed 67 of 67. These focused results overlap the original run. A single clean hardware run is still required.

To rerun from the repository root after installing the [test dependencies](../tests/README.md), set `CHROMIUM` if needed and run the following.

```sh
export NODE_PATH="$PWD/tests/browser/node_modules"
cd vr
npm run build
E2E_GROUP=districts E2E_PART=travel node test/e2e/run.mjs
E2E_GROUP=districts7 E2E_PART=leak node test/e2e/run.mjs
E2E_GROUP=vehicles E2E_PART=desktop node test/e2e/run.mjs
E2E_GROUP=districts7 E2E_PART=calm node test/e2e/run.mjs
E2E_GROUP=access E2E_PART=alloc node test/e2e/run.mjs
```

For #8 run `E2E_GPU=1 npm run e2e` in `vr` on a machine with a hardware WebGL2 renderer. This environment reported SwiftShader even when acceleration was requested. The guard correctly stopped the run. Keep #9 open until the [device and player record](THE_LAST_FERRY.md#how-to-decide-whether-to-ship) is complete.

## 26 December 2026 · overlapping imports and malformed files

The initial check on [5f209b4](https://github.com/okaynowhat/Blocktown-Groove/commit/5f209b4) reproduced a slow file replacing a later choice in WebXR. After selecting a 21-coin profile, the preview reverted to the older 87-coin profile. [06b90f6](https://github.com/okaynowhat/Blocktown-Groove/commit/06b90f6) gives each selection a request number and ignores late reads and detached confirmation buttons.

The [regression test on aa9415d](https://github.com/okaynowhat/Blocktown-Groove/blob/aa9415d/tests/travel-check.cjs) deliberately completes the first read last. The newer choice survived preview, confirmation, reload and a trip back to 2D. Both production file pickers rejected 92 malformed inputs each with unchanged saved data. Cases include malformed JSON, oversized input, missing fields, wrong types, invalid ranges, repeated IDs and unknown content. The WebXR assertion now inspects the actual per-profile online setting and best score. ES5, relay backoff, both type checks, 3,204 unit tests, production build and all six browser and edition checks passed.

The accelerated launch on this host returned SwiftShader. The [device review worksheet](DEVICE_REVIEW.md) includes the command to collect a fresh GPU report, the physical device routes and anonymous player observations. These remain pending.

### Playing offline through a restart

From the repository root with the browser dependencies on `NODE_PATH`, run `node tests/first-visit.cjs`. Optionally supply the path to an extracted `play.html`. This opens a fresh offline browser profile for each language. The English route uses a pointer. The Estonian route uses touch and rotates from portrait to landscape during the song. Each takes the guided walk to Sam, plays in real time, wins the cap and 20 coins, closes Chromium and reopens the same profile. The test checks the Tap result and the story reward after restart, then removes only its own temporary data.

Both routes passed against the game in aa9415d. The scripted inputs reached the dance in 5.7 and 6.7 seconds respectively. There were no external requests or page errors. This verifies the route in Chromium. It does not measure how long a new player takes to discover it or how input feels on a console or phone.

### Race inventory and the city routes

The [pre-fix build](https://github.com/okaynowhat/Blocktown-Groove/commit/f7cc8a0) wrote five loaned blocks into a player’s permanent inventory on a mid-race save, even when that player owned none. The [fix](https://github.com/okaynowhat/Blocktown-Groove/commit/f742f80) gives the race five temporary blocks, limits construction to its plot while the timer runs and restores the original tiles on departure. Existing saves keep their recorded inventory. The game has no way to tell old loans from earned blocks.

On [db269b2](https://github.com/okaynowhat/Blocktown-Groove/commit/db269b2), ES5 syntax, local relay backoff, WebXR type checks, **3,206 tests across 38 files**, the production build and all six browser checks passed. The WebXR bundle was `app-fe095ea762.js`. This includes the [slow-frame hand tracking and stale prompt changes](https://github.com/okaynowhat/Blocktown-Groove/commit/ae461a4). The rotation test now waits for the replacement touch controls before measuring their position. Both offline first visits passed again, in 5.6 s and 5.9 s to the first dance.

The expanded [story check](../tests/story-check.cjs) passed these routes.

- Tour all nine locked districts, try to start a rival battle and take the ferry home without earning a crown.
- With access and companion ownership supplied, walk all 60 two-stop trails, solve the puzzles, find all ten stamps and retain the awards on reload.
- Save during a build race, reload, place and recover temporary blocks, win, travel away, time out and recover an earlier city edit.
- Steer through all three licence rings with simulated directional keys. Enter the final ring above the parking limit, slow down to qualify and find the licence after reload.

### From first visit to the encore

Run `node tests/campaign-check.cjs` with the same Playwright setup. This separate [campaign test](../tests/campaign-check.cjs) starts with an empty browser, earns the prizes through the game and never supplies crowns, items, event outcomes or note judgements. It walks to the stops, completes the ten events, plays 40 charts, reloads at five crowns, builds the finale, delivers the speakers, plays the encore and checks the ending and saved progress on reload. The 40 Tap scores remain separate from lane scores. Four runs passed with the virtual song clock on the 2D game in db269b2.

Use `BTG_REALTIME=1 node tests/campaign-check.cjs` to play songs with the normal clock and scripted Space presses. Both modes accelerate walking and events in a temporary instrumented page with sockets stubbed. Neither measures human timing or discovery.

**Real-time songs passed on 26 December.** The [campaign test](https://github.com/okaynowhat/Blocktown-Groove/commit/579249b) played all 40 story tracks and the encore with keyboard presses. It reached the ending from an empty slot, resumed at five crowns and retained the ticket, ten crowns, all 40 local Tap scores and one encore after the final reload. This took about 22 minutes with accelerated walking and district events.

### WebXR follow-up on the review build

The runs below use Chromium 158.0.8127.0, SwiftShader and IWER on Linux. No headset driving was enabled. The software runs overlapped on a shared host, so the timing measurements include load from other tests. The 4 ms CPU budget and gameplay timing windows are unchanged.

- The run on 5f209b4 stopped at Coral Deep after 524 passes and two failures. The vehicle check had sampled before entry began. A later ordered pickup timed out. The [entry test](https://github.com/okaynowhat/Blocktown-Groove/commit/51bfad4) now requires the entering phase. All 79 enabled vehicle checks passed, including leaving the car before the first headset frame. All 47 locked driving checks remained skipped. Waiting for each actual pickup passed all 26 desktop checks across Coral Deep and Star Station.
- In the aa9415d run a player creation check read before the save completed. [Waiting for a saved reload](https://github.com/okaynowhat/Blocktown-Groove/commit/ba7a8bb) passed the Downtown group on that build, 63/63. A ferry interruption observed darkness 1 during recovery. With the second tab prepared before departure, the test verifies the active trip, adopted progress and final lit view. The district VR group passed 30/30. Driving CPU samples of 9.63 and 8.03 ms for Downtown and Sunset Shore exceeded budget in the full run. Both passed on the updated build at 2.61 and 1.61 ms. Real hardware measurements remain open.
- In the latest Downtown run the virtual controller missed enough notes for Tina to win. That left 20 coins instead of 40, also failing the shop and post-delivery balance assertions. The test now holds contact for a rendered sample. The 13 Downtown VR checks passed on rerun including both victories, 40 coins, the headphones purchase and pizza delivery.
- The accessibility group passed 67/67 with the revised hand tracking logic, including loss of tracking and one-handed menus. Allocation was 11.0 kB per frame during play and 12.2 kB in battle against the 20 kB limit. The basic headset emulator group passed 28/28. Local network tests passed 69/69 with mixed-edition play. No public posts were used.
- The kiosk assertion initially failed in both languages. Taking a screenshot could run past the pending period. Sampling first confirmed a charge of four coins and zero blocks added at the intermediate step, followed by five blocks. All 96 location checks passed on rerun.
- A lesson reload sampled the wrong step. The test now allows for the simulation cooldown and confirms that the question is open before reloading. All 52 Academy checks passed. The two-controller emulator had also missed a Neon Night victory. After synchronizing contacts with rendered frames, all 42 VR checks for the six later districts passed. The original judgement window still applies.
- The Sunset Shore story timed out while the test was stepping past pickups. Waiting for the actual collection flag passed all 40 story checks in the first three expansion districts.

### Result on 26 December

**All 725 enabled checks have passed across 18 software groups and targeted reruns.** The [group results](WEBXR_RESULTS.json) count each check once. The test revisions run through [8fb1073](https://github.com/okaynowhat/Blocktown-Groove/commit/8fb1073). The two test worktrees produced byte-identical WebXR bundles. The separate 2D campaign and cross-edition checks used the corrected game. The desktop start view measured 11 calls, 21,898 triangles, 0.94 ms CPU and 104.5 ms per software-rendered frame.

The earlier uninterrupted run on aa9415d finished with **721 passes and four failures** (player creation, ferry recovery and the two driving CPU samples). The 725 total combines separate runs of the updated build. It is not a single uninterrupted pass. For Downtown the first 50 checks were followed by the complete 13-check VR retest. For the later district stories the first four districts were followed by the Coral Deep and Star Station retest, counting the shared guide check only once. The 47 disabled driving scenarios are outside the 725.

### Hardware GPU run and release · 26 December

The accelerated run that SwiftShader blocked was completed on a machine with hardware WebGL2: Chromium 151.0.7922.34 (the pinned Playwright build), ANGLE on an AMD Radeon (radeonsi renoir, OpenGL 4.6). `node tests/verify-webxr.mjs` on 154db9d ran the full suite in one uninterrupted pass: **724 passed, 1 failed**, with the 47 locked headset driving checks skipped as designed. The [report](WEBXR_GPU_RESULTS.json) lists the renderer, the 40 measurements and the failure. Every draw call, triangle, CPU, allocation and memory budget held without changing a threshold. The desktop start view measured 0.82 ms of CPU per frame against the 4 ms limit.

The one failure was real. "Headset off pauses the battle" saw the paused battle time move from 5.50 to 5.51 s. The battle clock subtracted the sound device's live output latency, and a real device keeps revising that estimate while the game is paused. Software runs have no real device, so they never showed it. c122983 freezes the heard time for the length of a pause and adds a unit test that reproduces the 10 ms drift. On that commit the same hardware ran the VR session group again: 28 passed, 0 failed, with the pause check reading 5.50 to 5.50. The other 17 groups were not rerun on the fixed commit, so this is 724 checks from the full run plus a group rerun, not a single clean 725.

The system Chromium 150 could not run the suite: it rejects the empty 404 page the desktop test navigates to. Use the pinned browser.

On the same commit line the syntax, relay backoff, WebXR type, 3,206 unit, build, 21 browser, 51 campaign and first-visit checks passed after merging the 1.0.0 release.

**Released as 2.0.0 on 26 December 2026 by the project owner's decision, with the following not verified:** PS4 Pro, a phone in both orientations, Quest 2, a newer Quest and five first-time players. The [device review](DEVICE_REVIEW.md) worksheet stays open for them. Headset driving stays disabled.
