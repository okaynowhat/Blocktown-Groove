# The Last Ferry · verification record

25 December 2026 · [Draft #10](https://github.com/okaynowhat/Blocktown-Groove/pull/10) · [Tracker #1](https://github.com/okaynowhat/Blocktown-Groove/issues/1)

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
