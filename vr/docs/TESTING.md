# Testing

How Blocktown Groove VR 0.9.0 is tested, what that proves, and what it cannot prove. The last section is a checklist for the first session on a real Meta Quest.

Read this first (it is true of 0.9.0 as it was of every earlier release): everything automatic here runs on a desktop, in headless Chromium, and the VR part uses the IWER WebXR emulator (an emulated Quest 3 with Touch controllers). The app has never run on a real headset. A green test run says the logic and the code paths work. It says nothing about frame rate on a Quest 2, comfort, how far the pads are from a child's hands, how readable the text is, haptics, or audio delay. Those are what the device checklist is for.

## 1. The test pyramid

| Layer | Command | Count today | Runs in CI | What it proves |
|---|---|---|---|---|
| Typecheck | `npm run typecheck` | whole app and tests | yes | Strict TypeScript compiles; every Estonian string exists |
| Unit tests | `npm test` | 3,192 tests in 36 files (0.9.0) | yes | Pure rules and data: the car motion model, the dark queue, the sit gate and the VR lock, the ten districts (maps, characters, story numbers, the events on foot, the calm battle twists, the number cards, the strings copied from 2D), the Block Academy (its rules, unlocks and rewards, the lesson text, the board's and the GO table's placement), the six places, timing, score, story, the event, deliveries, the shop, players, the mode machine, save, migration and two-tab handling, map, layout, collision, building, teleport arc, pad comfort and reach, panel placement, where a battle fits, strings, dialogs, panel layout |
| Parity tests | part of `npm test` (`map`, `chart`, `fixture`, `content`, `places`) | 45 tests plus the 76 scripted place steps, the 411 scripted academy steps and a few dozen more in `places.test.ts` and `academy.test.ts` (the live ones need `play.html`) | yes | The 3D city, the four charts, the characters, items, prices, palettes, event and delivery numbers, grade cuts, the music, the six places' rules and the Block Academy's rules and sounds, step by step, equal the 2D game's, through a committed snapshot and, when `play.html` is present, live |
| End to end | `npm run e2e` | 720 checks (the whole run takes about an hour; 47 vehicle checks are skipped while driving in a headset is locked) | no | The built app loads and plays in a browser, desktop and emulated VR: the whole Downtown story, the six places and a Block Academy course, the event, deliveries, the shop, players, saves, a 0.1.0 migration and a 0.4.0 migration, and the story, event and delivery of each of the nine other districts, travel, tours and the node carried; it stays within draw call, triangle, CPU and texture upload budgets and makes no outside requests |
| Device checklist | by hand | 75 steps, plus a separate "Before unlocking VR driving" protocol | no | Everything that depends on a real headset |

`npm run check` runs typecheck, unit tests and build. It is what CI runs.

## 2. Typecheck

`npm run typecheck` runs `tsc -p tsconfig.json` (the app, `vr/src`) and `tsc -p test/tsconfig.json` (the app plus `vr/test/unit` and `vr/test/e2e/*.ts`). Strict options are on (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals`, `noUnusedParameters`). `vr/test/e2e/run.mjs` is plain JavaScript and is not typechecked.

## 3. Unit tests

Vitest, in `vr/test/unit/`. No configuration file: defaults apply. The per-file counts below are those of the 0.2.0 run (2026-12-14) plus the new `places.test.ts`, `academy.test.ts` and `academyReach.test.ts`; the total of 1,922 for 0.4.0 was reported by the build run (most of it is the one test per page of the real-font panel check and the 411 + 76 scripted steps), and it also counts the new tests added to the save, panel, content and misc files (`save.test.ts` has the format 3 and 0.2.0 migration cases, `panels.test.ts` the new places panels), which I did not recount. The total includes these documents in the em dash scan.

| File | Tests | What it covers |
|---|---|---|
| `judge.test.ts` | 19 | Perfect and good windows (the edge of the perfect window counts as good), presses outside the window cost a little groove, only the pressed lane is hit, a note cannot be hit twice, the closest note wins, combo bonus capped at 20, misses reset the combo, the meter stays in 0 to 1, a half-full meter wins, the song ends 1.3 s after the last note, grades S, A, B, C and the empty chart |
| `node.test.ts` | 13 | The facts shown for an honest block and for each flaw, the wrong link is never the right one, accept grows the chain and pays nothing, reject of a bad block counts, a wrong call changes nothing and can be retried, nothing happens with no block waiting, the cap of waiting blocks, flaws about one in three, repeatable with the same seed, and the block on show kept when progress changes |
| `save.test.ts` | 31 | Format 2: empty storage, round trip, missing fields, field by field reset of wrong types, bad, out-of-range and duplicate placed blocks, too-large counts clamped not reset, `crownSeen`, conversion of a 0.1.0 save with its backup written once, backup of unreadable data and of repaired slots before anything overwrites them, no second backup of the same text and only the newest three kept, a newer save never touched, no writing when the backup fails, a failed write reported and recovered, storage that cannot be read, a stale tab cannot overwrite another tab's progress, and taking over a newer save |
| `blocks.test.ts` | 14 | Adding, finding and removing blocks, cells outside the grid, insertion order, the placement rules (water, buildings, stage, reserved tiles, the player's spot, floating blocks, stacking, the limit), the building ray, and blocks left touching nothing coming down with a broken block |
| `layout.test.ts` | 8 | Every building tile is covered by exactly one tower of 2 to 5 floors, heights vary, trees, props and the node are solid and the spawn is clear, collision blocks water, buildings and the node but not the spawn or Sam's corner, free movement, sliding along walls, no tunnelling through thin obstacles, all four body corners checked |
| `map.test.ts` | 7 | Grid size, water all round, the same map on every run, off-map is water, landmark tiles, which tiles can be walked on, tile and metre conversion; plus the live parity test below |
| `chart.test.ts` | 6 | The chart is deterministic, depends on the name length, sits on half beats inside the song in order, gets denser with density, is empty for zero length; plus the live parity test below |
| `fixture.test.ts` | 3 | The grid and Sam's chart equal the committed snapshot of the 2D output, and the snapshot equals `play.html` when that file is present |
| `places.test.ts`: "every scripted visit gives what the 2D game gives" (76 steps) | Each step of `vr/test/placeScenarios.mjs` (hut rolls and halving, the chest, the vault, the kiosk, the board, Cody) gives the same message, coins, blocks, node blocks, place state, chest, board and Cody's trick as the 2D code did. The 2D outcomes come from the committed snapshot (`placeRuns`, produced by `places2d()` in `vr/test/parity2d.mjs`), so this runs without `play.html`; regenerating the snapshot needs it |
| `content.test.ts` (and `world.ts`, a helper for the district tests) | 40 | The Downtown data against the 2D game's snapshot: the four rivals in order with their ids, positions, looks and settings; the other characters; items, shop prices, icon colours, palettes and preset names; coin cap, start blocks, win coins, grade cuts; delivery fees and timings; the event's timings and reward; Downtown's song and (when `play.html` is present) every step of 8 bars of all ten 2D songs against the 2D `schedStep`; and strings shared with the 2D game reading as in 2D in both languages, except those listed as VR's own wording |
| `downtown.test.ts` | 45 | The story order and gates (any order for rivals, the boss waits for four pieces), where characters stand, the event (ring, dancers' times, margin, grace, reward), deliveries (destinations, time, fee, payment, arrival, the walking pace needed), the shop and wardrobe, the look creator, players (create, keep apart, delete), the mode machine (only the written transitions; one activity at a time), reach and reading distance of the wardrobe and talk panels, the event board's placement and re-placement rule, the event dancers (free ground, 1.2 m from the head, turning aside), and no battle during an activity |
| `places.test.ts` | about 92 | Where the six places stand (the 2D corners, in the 2D order), their keepers' looks and outfits, no shared tile; the notice board stamps against the 2D `stampOf` and a forged stamp differing in exactly one square; every one of the 76 scripted visits in `vr/test/placeScenarios.mjs` replayed through the VR rules and compared with what the 2D code did (message, coins, blocks, node blocks, place state, chest, board, Cody's trick); the rules at the edges (the hut's pay of 8, 4, 2, 1 and its target kept between 8 and 50, the chest, the lane refund, Cody once a day and the badge on the third no, whole UTC days); and reach and reading (the die at hand height, every place panel in plain view from every spot a body can stand including close range, the node key's hook within an arm of a 140 cm child, no flicker at the edge of the range, the props on their own reserved tiles) |
| `academy.test.ts` | about 430 | The academy's data against the 2D game's (courses, answers and mini-games; the scam and fingerprint lists, with the fingerprints checked against SHA-256 from `node:crypto`); every lesson string and academy text equals the 2D one in both languages (a digest in the snapshot, and key by key against `play.html` when it is present); every lesson has its title, three story pages, a question, three answers and an explanation, and courses 2 to 6 a note for grown-ups; every one of the 411 scripted academy sessions in `vr/test/academyScenarios.mjs` replayed through `vr/src/game/academy.ts` and compared with what the 2D code did (step, wrong flag, sound, coins, lesson bits, pieces, mini-game state); the rules at the edges (course 1 open, the next course opening when the one before is finished, a lesson paid once and a piece once, the player's fee in the 2D queue); and the VR additions (the page before goes back one story page only; reading again keeps the mini-game, stores and pays nothing; one sound per press) |
| `academyReach.test.ts` | about 12 | The board stands beside Professor Block in plain view from every standing spot, 1.6 to 1.9 m away, with Block beside it and not behind or in it; its bottom row stays above the GO table standing or seated (140 cm child); it is placed again only after the eye has moved 0.6 m; it does not close at the edge of where Professor Block offers it; every spot the table may take is within easy reach of a 140 cm child and not far below the eye; it is never put where a pointing hand is, nor in a wall; there is no table when nothing is open; a seated child's table is no lower than 0.6 m; no lesson page is longer than 50 words, and story pages no longer than 45, in either language |
| `districts.test.ts` | not counted separately (many tests are run once per district) | The ten districts against the 2D game (all ten since 0.7.0; Professor Block is at Downtown, Frosty Harbour, Lightning Hills, Cloud Harbour, Volcano Valley, Coral Deep and Star Station, and Copycat Cody in every district but Sunset Shore): ids, names, spawns, flags and palettes in 2D order; each map tile for tile; everyone's place, look and outfit; Professor Block where 2D has him (not at Sunset Shore); a district opens with the previous crown and the boss wants four pieces; every piece's icon colour; the solid tile set; `districtStrings.ts` lists exactly the generator's keys and (with `play.html`) is word for word the 2D text in both languages; the spawn, the ferry landing and everyone's tile are open ground; Stylist Sky's mirror and Professor Block's board find a clear place in every district; arriving by ferry the player faces the longest clear way of eight, at least 6 m open; the places per district (the 2D `spotOn`) |
| `nostr.test.ts` | not counted here | The cryptography of online play (0.8.0): the 2D `net.js` is an exact copy; SHA-256 against Node; the official BIP-340 vectors; signed events (a VR event passes the 2D check and a 2D event passes VR's; the id is the SHA-256 of the NIP-01 serialisation; any changed field fails; an `_ok` field is ignored; rubbish never throws); keys come only from `crypto.getRandomValues`, are not made without a secure source, and must be from 1 to the curve order minus one; two signatures of one event differ and both check |
| `messages.test.ts` | not counted here | Every online message VR sends is the 2D message character for character; decoding agrees with the 2D game case by case (against the stored 2D outcomes, `online-parity.json`, and against `play.html` when it is present); VR is stricter in three stated ways (the right tags, a code that matches, VR's own cells checked); a room, step by step, as a 2D guest sees it; builds' footprint (at most 600 tiles); codes are five digits from the secure source |
| `netPolicy.test.ts` | not counted here | The network policy and hostile input: the content security policy names the relays and nothing else; one socket gate and no other network API in any source file (the vendored module and the worker included); nothing opens with online play off, and `close()` shuts everything; relays come from the shipped list except `ws://` on localhost; every limit in ARCHITECTURE.md section 4 (flood, queue, big frames, rate limits, repeats, forged ids), rooms (12 others, no own or older state, a closed room page starts no song, two hosts warned), leaderboards (a forgery never hides a row, 4 unchecked a key, 400 keys), signature checks waiting, visited builds (at most 2,000 cells) and the review fixes (H1, M1 to M5, L1 to L7) |
| `onlineStrings.test.ts` | not counted here | The 2D online strings copied by `scripts/make-online-strings.mjs` (the file lists exactly the generator's keys and, with `play.html`, is word for word the 2D text); VR's own lines exist in both languages, never hurry a child, say plainly what VR sends and never sends and that codes are not secret, say a lost connection calmly, and use no en or em dashes |
| `twists.test.ts` | not counted here | The six calm battle twists (0.7.0): every rival of districts five to ten has its district's twist; Neon Night only dims the arrows to 70 percent and back, with an exact bound on the fastest change; Volcano Valley's warm tint is on two beats in eight, easing in and out, never darker than 60 percent in any colour; Cloud Harbour and Star Station arrows arrive exactly on their pad and upright; Cloud Harbour's sway is at most 6 cm and under 0.2 m/s sideways; Star Station is upright for the whole last 15 percent; the sand band and the bubbles are always beyond the pads by 0.35 m and inside the track, for every track length from 2 to 4 m; each bubble grows in from nothing and shrinks away; the world's embers and bubbles (`Drift`) never appear or vanish at more than a speck's size, all stand in the district, and their clock stops when they are not updated, with no jump after |
| `huntCards.test.ts` | not counted here | The number cards (0.7.0 review): a player who walks round to the far side of a parcel still sees its number within three seconds (the card turns, yaw only, eased); a card turns only a small step a frame; the beam over a thing starts above its card in every numbered event; every card's bottom edge is at 2.05 m or higher; a card does not turn while the player is within 1 m; cards face the player at once after a teleport; Star Station's parcels are orange for a fee of 5 or more and brown below. It runs the real `HuntFeature` against a stand-in core |
| `wording.test.ts` | not counted here | VR-own lines stay true for ten districts: the last goal line is right for all of them, no guide card promises a numbered academy course, no delivery host hurries the player before the job is taken, and the Estonian snacks use one word ("suupisted") |
| `hunt.test.ts` | 8 test blocks plus per-district runs (changed in 0.7.0: all nine event districts, the order rule, Star Station's 0.8 m rule and fee block) | The events' times, counts, pieces and texts; spots drawn exactly where 2D draws them for the same random numbers; collecting within 1.75 m, winning and losing on time; the piece once, 15 coins every time and a node block; every run can be walked at 1.5 m/s in the VR time, collecting the nearest first, round the player's blocks and the node; no spot on a block, the node or a kept-clear tile; the lantern tiles kept clear of blocks; the Hills' short 2D delivery clock made walkable and deliveries walkable in every district |
| `drive.test.ts` | not counted here | The cars stand where the 2D game puts them, face as its rule says and are offered within its distance; the VR car is far slower than the 2D one with short ramps; the motion model keeps its limits for any stick and any frame time (random sticks in the open, between walls and on the streets of every district); nothing moves without input; letting go stops within the ramp; an eased stop short of a wall never bounces, and something appearing right in front is rolled on to under the fade; step turns only at walking pace and where the car fits; the view stays level; the cockpit stays inside the car's outline; the offer panel is never inside the car; where a car may be left; where the player gets out; off by default and kept per player; no other activity can start while driving and driving cannot start during another |
| `darkQueue.test.ts` | 10 test blocks | Work runs only in the dark, in order, then the view fades in and the fade is given back; a menu opening cannot clear a fade work is waiting for; a job that throws does not stop the others; the watchdog after 2 s; two owners (queue and respawn); calling the queue off while idle; an owner taking the fade twice; a snap to black holds about 0.15 s; an owner that never gives back is let go after the owned limit |
| `seatWatch.test.ts` | about 30 test blocks | The sit gate (a child presses standing then sits; steady standing never opens it; a short duck, a drop just under 0.25 m); the press is only from a standing eye (crouched, sitting, posture seated); the seated baseline and standing up; tracking glitches and dropouts; the review cases (a press at the top of a jump refused, a headset handed to a shorter child under a frozen watch) |
| `vrLock.test.ts` | 3 | The constant is false; in a headset the driving page carries the note and the Settings row says computer only; on a computer nothing changes |
| `carsLock.test.ts` | 3 | The real car code with a headset session and a player standing steadily beside a car: the note shows, every way in refuses, 216 frames with the stick pushed move nothing; a player forced into a car stands still and is taken out |
| `placementScale.test.ts` | not counted here | World panels at every text size (0.9.0 reviews): all 15 world panels placed through the one placer, for every eye from 1.00 to 1.90 m in 5 cm steps at 100, 120 and 140 percent, with walls, characters and hysteresis; for each, the bottom edge stays 0.3 m above the floor, the panel looks no larger than 80 degrees, its top is at most 35 degrees above eye level, every corner is within the pointer's reach, and its text never looks smaller than at 100 percent |
| `access.test.ts` | not counted here | Accessibility, performance and hand tracking (0.9.0): the settings are in four pages of at most six rows each, every new setting has a row and every button changes it; calm mode is one switch for all its parts and each part has a row; the seated lift cannot be changed in a battle; text sizes grow every panel by 20 and 40 percent; calm battles turn every twist, the snow and the speed-up off with the same chart; the lanes' arrows point their own way a quarter turn apart and high contrast makes them white; touching either pad of a double arrow hits both (one-handed) while a single arrow stays single and two hands still need both pads; which sounds are captioned; seated reach of the die, key hook, GO plate, table and pads at a lift of 30, 45 and 60 cm, and a thing out of reach is said so; the pinch (a recorded pinch presses once and releases once, hovering around the middle never presses, a passing tip does not press, a lost hand cancels, two hands keep their own state); the palm counts as turned to the eye within about 50 degrees |
| `hook.test.ts` | 2 | With `?debug=1` on a host the hook has only members that read; on this machine or a file page it also has the members that change the game |
| `arc.test.ts` | 4 | The teleport arc lands on open ground, is invalid where the player may not stand, stops at a wall, and gives up when pointed at the sky |
| `dialogs.test.ts` | 9 | Exit VR on VR and "Back to the start screen" on desktop, the selected options, the paused and break texts, short option labels in VR with the explanation on its own line, the posture row hidden during a battle, the language page, each setting action, unknown settings ignored |
| `review.test.ts` | 67 | Walking under blocks, getting out of a wall but not going deeper, the spawn is reserved, saved blocks that break the rules are dropped, pad angle and reach for a 140 cm child, panel placement for many eye heights, distances and directions, the pausable clock, chain rewards at 20, 40 and 60 and the milestones, and where a battle goes (facing direction, turning away from a wall, refusing when there is no room) |
| `panels.test.ts` | about 970 | The layout of every VR panel and menu page in both languages, one test each (968 panels in 0.4.0, of which most are the Block Academy's pages; 234 before the academy, 182 in 0.2.0): text stays on the panel, nothing overlaps, button labels fit, capital letters are at least 0.9 degrees tall (1.0 for the academy's lesson pages) at the reading distance. This unit run estimates text width; the browser e2e repeats it with real fonts |
| `misc.test.ts` | 132 | Both string tables have the same keys, none empty, same placeholders, the agreed Estonian words and safety wording, no unused strings, formatting and language detection; rewards (piece once, coins each story win, a node block, no build blocks, Freeplay pays nothing, coins capped at 21 million); the song pattern; the random number generator; and a scan that fails if any source, script, HTML, Markdown, JSON or CSS file in `vr/` contains an em dash (one test per file, which is why the count changes when files are added). The scan skips `node_modules`, dot-folders and everything in `vr/.gitignore` (so `dist/` and `test-results/`), so it passes after an e2e run |

## 4. Parity tests against the 2D game

Two ways, both in `vr/test/unit/`:

- Live: `vr/test/parity2d.mjs` (used by `parity.ts`) reads `play.html` from the repository root as text, cuts out the functions and tables it needs by matching braces, and runs them. Tests marked "live" compare the VR code with that fresh read.
- Snapshot: `vr/test/fixtures/downtown-parity.json` holds what the 2D game says about Downtown (the grid, the four charts, characters, items, prices, palettes, event and delivery numbers, grade cuts, the ten songs, and the outcomes of the 76 scripted place visits, `placeRuns`), committed to the repository. `node scripts/make-parity-fixture.mjs` regenerates it from `play.html`.

| Test | Proves |
|---|---|
| `map.test.ts`: "matches the 2D genDown tile for tile" (live) | All 2,640 tiles of Downtown are identical. Since the map depends on the random sequence, it also shows the random number generator is a faithful port. |
| `chart.test.ts`: "matches the 2D genNotes note for note" (live) | Sam's chart (times and lanes) is identical |
| `fixture.test.ts`: grid and Sam's chart against the snapshot, and the snapshot against `play.html` | The VR code still produces what the 2D game produced when the snapshot was made, even where `play.html` is absent, and the snapshot has not drifted |
| `places.test.ts`: "every scripted visit gives what the 2D game gives" (76 steps) | Each step of `vr/test/placeScenarios.mjs` (hut rolls and halving, the chest, the vault, the kiosk, the board, Cody) gives the same message, coins, blocks, node blocks, place state, chest, board and Cody's trick as the 2D code did. The 2D outcomes come from the committed snapshot (`placeRuns`, produced by `places2d()` in `vr/test/parity2d.mjs`), so this runs without `play.html`; regenerating the snapshot needs it |
| `content.test.ts` | Characters, rivals' settings and charts, items, prices, palettes, rule numbers, delivery and event numbers, Downtown's song and shared strings against the snapshot (45 tests in all, counting the above); with `play.html` present also every step of the ten songs against the 2D `schedStep` and the snapshot against a fresh read |

If `play.html` is not found (for example after the app moves to its own repository), the live tests are skipped and `parity.ts` prints a notice; the tests against the snapshot still run, so the parity checks do not disappear silently. Keep the snapshot up to date when the 2D rules change. The step-for-step check of the music, and the check of strings shared with the 2D game, need `play.html` and are skipped without it. Other rules said to match the 2D game (timing windows, the groove meter steps, the win rule, the flaw rate of the node, the chain milestones) were checked by reading `play.html` when this document was written; no test compares them.

The building heights, tower splitting and all VR-only behaviour (the comfort changes, panel placement, the mirror, the pizza box) have no 2D counterpart and are not parity tested.

## 5. End-to-end tests

`vr/test/e2e/run.mjs` (the original blocks and the shared helpers), `vr/test/e2e/downtown.mjs` (the 0.2.0 checks) `vr/test/e2e/places.mjs` (the 0.3.0 checks) `vr/test/e2e/academy.mjs` (the 0.4.0 checks) and `vr/test/e2e/districts.mjs` (the 0.5.0 checks) and `vr/test/e2e/vehicles.mjs` (the 0.6.0 checks), run with `npm run e2e` (which builds first). It starts a tiny static server on a random local port over `vr/dist`, launches headless Chromium with software rendering (`--use-angle=swiftshader`), and prints PASS or FAIL for each check; the process exits non-zero if any fails. The last run I made myself (2026-12-14, for 0.2.0) passed 133 of 133: 70 from the original blocks and 63 new. For 0.3.0 the build run reported 229 checks passing; I did not re-run the e2e for this document, so the new group below is described from reading `places.mjs`. `E2E_ONLY=downtown npm run e2e` runs the checks from 0.2.0 on, `E2E_ONLY=places` those from 0.3.0 on, `E2E_ONLY=academy` those from 0.4.0 on `E2E_ONLY=districts` those from 0.5.0 on and `E2E_ONLY=vehicles` only the 0.6.0 ones. For 0.5.0 the build run reported 384 checks passing (103 more than the 281 of 0.4.0, from that difference); a whole run now takes about 30 minutes, so use `E2E_ONLY=districts` while working on districts, and `E2E_PART=migrate`, `travel`, `story`, `panels`, `vr` or `vrTour` to run one part of those (parts run in the order migrate, travel, story, panels, vr, vrTour). I did not re-run the e2e for this document. It also writes screenshots to `vr/test-results/` (or `$E2E_OUT`), for people to look at; most are not asserted.

The budgets it enforces are in the `BUDGET` constant at the top of `run.mjs` (limits and measured values are in [ARCHITECTURE.md](ARCHITECTURE.md) section 6). Test pages watch for console errors, and the desktop page also checks for any request to an origin other than the test server.

The VR tests drive the emulator: the test moves an emulated controller onto a button (`buttonInRig`) or a pad (`padsInRig`) and presses emulated buttons. A script inside the page plays the notes by reading them from the test hook, because a round trip from the test process takes longer than the timing window when the browser renders in software.

### The original blocks (70 checks)

| Block | Checks | What it proves |
|---|---|---|
| Desktop play, saving and a corrupt save | 13 | The start screen switches to Estonian and shows the version; play starts at the spawn; W walks; a click places blocks; Esc opens the menu, settings are saved, Resume closes it; blocks survive a reload and the save is `fmt` 2; a corrupt save is copied to a backup key and the player is told; no console errors; no requests to other origins |
| A full battle and the node | 8 | Without pointer lock a click builds at once; Sam offers a battle; the score board uploads at most 400 kB per judged note (216 kB measured); the battle is won with the arrow keys (20 coins, the cap, no build blocks); a node block arrives; a wrong call explains and allows a retry; the right call settles it; no console errors |
| Emulated VR with IWER | 27 | A new player starts with the look creator, closed with the controller; the session starts, frames are rendered, both controllers tracked, start at the spawn within the VR budget; teleport (arc, then the jump); a 30 degree snap turn; the vignette during smooth walking; smooth walking at no more than 2 m/s; B opens the menu panel; hovering uploads no textures; the trigger presses Settings, the settings page switches to Estonian, Resume closes the menu; the wrist panel is on the other hand; the view dims with the head inside the node machine (0.92) and clears; Sam offers a battle; headset off in the middle of a battle freezes battle time with no misses and the battle resumes; the battle is won by touching the pads within the VR budget; the node panel shows; Exit VR returns to a clickable start screen; no console errors |
| Leaving VR at awkward moments | 5 | A double click on Enter VR starts VR once; ending the session during a teleport fade clears the fade and nothing fires later; ending it mid-battle ends the battle |
| One controller, then none | 9 | With the right controller off the left one points (Y, trigger on Settings, Back, Resume, Exit VR); with no controllers the "pick up your controllers" panel appears and goes away |
| Two tabs | 4 | The other tab picks up progress; closing a tab with nothing unsaved does not write over the save; the remaining tab keeps saving |
| First click captures the mouse | 1 | Without the mouse captured, a click captures it and builds nothing |
| Panel layout with real fonts | 1 | All 968 VR panels (234 before the academy's pages were added) fit their text, in both languages, with the browser's real fonts, capital letters at least 0.9 degrees tall (the smallest measured was exactly 0.90, an English name label) |
| From a file | 1 | Opening `dist/index.html` from disk starts desktop play with no console errors |
| Measurement | 1 | The desktop start view stays within 30 draw calls, 40,000 triangles and 4 ms of our CPU time per frame (13 calls, 21,926 triangles, 1.40 ms measured) |

### The 0.2.0 checks (63 checks)

| Group | Checks | What it proves |
|---|---|---|
| The story on desktop | 26 | A fresh player starts with 10 blocks and no pieces; Sam, Tina and Tony are beaten in turn with the cap, shades and jacket won and worn and 20 coins each; a beaten rival does not battle again; the boss waits for the four pieces; the event runs (the circle shrinks, the board counts down) within the desktop budget, and staying inside wins the gold shoes and 15 coins; the boss is beaten and the crown won; the crown page opens with confetti; Freeplay pays no coins and a grade B or better sends a node block; outside the circle the board says so and the view is not darkened; staying out too long loses with no reward; a delivery with each fee takes the fee, allows the 2D time times the multiplier times 2 (50, 66 and 80 s measured) and pays 10 coins, 5 blocks and a node block on time; a delivery stays within the desktop budget; buying headphones costs 30 coins, they are worn at once and by the mirror, pressing again takes them off for free; Close shuts the wardrobe; everything is saved; no console errors |
| Fixes found in review | 10 | A dropped saved block is refunded once and the cleaned list is saved; a missed crown page shows at the next play, once; no story battle and no Freeplay song during a delivery, with the reason shown; a fee is not taken when no delivery can start; a late delivery pays nothing; when another tab deletes this player this tab keeps playing and stops saving; an unreadable save from another tab does not freeze this one; no console errors |
| Players | 9 | The creator changes the name and look from presets; a fee the player cannot pay starts nothing; a second player starts fresh with 10 blocks and their own placed blocks; switching back brings the first player's progress; Cancel keeps a player; deleting after the confirmation removes only that one; the start screen creates and deletes players; no console errors |
| Migration of a 0.1.0 save | 4 | A real 0.1.0 save (`vr/test/fixtures/save-0.1.0.json`) becomes player 1 with everything kept; the converted save is `fmt` 2 with the 0.1.0 settings and the original kept as a backup; a reload makes no second backup; no console errors |
| Pages | 1 | Every new page and panel is shown in both languages without errors (screenshots) |
| VR 0.2.0 | 13 | The first look creator is in front of the player at the spawn (1.6 m, straight ahead) and closes with the controller; battles against two rivals are won with the pads; the shop is used with the pointer (tab, then buy); the pizza box rides in the off hand with the seconds on its lid; a delivery within the VR budget (54 calls, 45,100 triangles measured) and walking to the marker delivers it; teleporting keeps up with the shrinking ring (7.3 m to 3.0 m from the centre); the event within the VR budget (30 calls, 43,808 triangles) and won; a new player is moved to the spawn behind a fade with the creator in front of them; no console errors |

### The 0.3.0 checks (about 96 checks; `vr/test/e2e/places.mjs`)

Many run twice, in English and in Estonian (`L` in the file). They use `setDay(d)` to move the day and `chestWords()` to dig up a chest.

| Group | What it proves |
|---|---|
| Migration of a real 0.2.0 save (`vr/test/fixtures/save-0.2.0.json`) | It becomes format 3 with every player kept and the original backed up once; the migrated player plays on with no console errors |
| The hut and the chest on desktop | A found block pays 8 coins and goes to the node; 12 rolls a day, then the die rests and a 13th roll is refused; a new day brings new rolls; a clock set back counts as the latest day seen; burying shows the words before any coin is taken, then takes 20; wrong words leave the chest shut |
| The chest across players and tabs | A second player who knows the words digs up the chest and gets its coins; Cancel keeps the chest; giving up loses it for good; a chest buried meanwhile in another tab is never buried over and no coins are taken |
| The vault, the kiosk, the board and Cody | One key alone never opens the vault; the node key is taken at the node and carried (its own HUD icon and goal line), E at the node puts it back, a rival explains instead of fighting while it is carried; two keys open the vault for 5 coins once a day and the key goes back; no key is offered once the vault was opened today; the kiosk's normal way (3 coins and a fee, blocks after the wait), a lane (12 coins and a fee), buys from the lane with no fee, closing the lane (8 coins back), and closing during the wait still delivers; a real stamp is not the fake and a new board comes; the fake pays 2 coins three times a day, then only praise, and a new day pays again; no battle while a place panel is open and no place during a delivery; Cody: no sends him away for the day, he is gone until tomorrow, the third no earns Scam Spotter (shown on the Goals page in both languages), yes to the words trick loses the chest, yes to the doubling trick costs 10 coins, yes to the prize trick costs 5 coins with its own closing line; a place panel stays within the desktop draw call and triangle budget |
| Leaving in the middle | Switching player during the kiosk wait delivers the blocks to the first player, once; reloading during the wait delivers them on the next play, once and not again; leaving while the chest words show buries nothing and takes no coins |
| Emulated VR | Each of the six panels opened from close range is in plain view and 1.0 to 2.0 m away; touching the big die rolls it (it tumbles where it is) and the Roll button works too; the chest is dug up with the ray; a hand at the hook takes the node key and it is in the other hand; two keys open the vault; a place panel stays within the VR budget; a lane is opened and used with the ray; the forged stamp is picked with the ray; Cody is told no with the ray and stands more than 1.2 m from the head |

### The 0.4.0 checks (about 52 checks; `vr/test/e2e/academy.mjs`)

For 0.4.0 the build run reported 281 checks passing, which is 52 more than the 229 of 0.3.0 (my count from that difference; I did not re-run the e2e). Some of the mini-game checks run in English and Estonian.

| Group | What it proves |
|---|---|
| The board on desktop | The board does not move when the player looks around or takes a small step; it is in plain view 1.6 to 2.0 m from the eye; nothing is built while it is open; Professor Block opens it as a `lesson` activity with course 1 shown and no talk panel; a later course is locked with the 2D reason; a later lesson is locked until the one before is passed |
| Playing a course | GO turns the story pages; Back leaves the lesson for the course list with nothing stored and the lesson starts again at its first page; walking away closes the board and ends the activity; reloading on the question page stores and pays nothing; a wrong answer says try again and stays on the question, for every lesson; each lesson of course 1 pays 15 coins once and is stored (105 coins in all); finishing course 1 gives the Hoodie, owned and worn, with 7 of 7 stored; course 2 opens after course 1; replaying a passed lesson pays nothing |
| Controls and budgets | E turns a page like GO; two GO presses within 300 ms turn one page; the page before goes back one story page; Read again goes back to the first story page with the wrong answer cleared and nothing stored or paid; a GO press uploads at most 2.82 MB (one board repaint); the Goals page shows "Block Academy: 7 of 42 lessons"; the board is still open after the menu; no console errors |
| Blocking | No battle starts while the board is open (every Freeplay song is disabled); the lesson is where it was after the menu; another tab pauses the game and the lesson stays on its page; switching player closes the board and the new player starts with no lessons, while the first keeps theirs; the board does not open during a delivery |
| Every mini-game | Each of the eight mini-games is played and photographed on desktop in both languages; passing the scam lesson stores it; the board open on desktop stays within the desktop budget; no console errors |
| Emulated VR | The board opens in plain view at reading distance (0.9 to 2.0 m); it stays where it is while the head moves and turns; starting a lesson with a hand where the table goes does not press GO and the plate is put clear of the hand; with the other hand resting by the plate the main hand still presses GO each time; a lesson puts the GO table within reach; a lesson with the table stays within the VR budget; the fee lesson is played with the hand on GO (at least five presses by hand) and the Lightning lesson with the ray on GO; headset off pauses and the lesson is still on its page after; leaving VR mid-lesson closes the board and keeps the progress; no console errors |
| Migration | A real 0.3.0 save (`vr/test/fixtures/save-0.3.0.json`) becomes format 4 with every player kept and the original backed up once; the migrated player plays on |

### The 0.5.0 checks (about 103 more checks; `vr/test/e2e/districts.mjs`)

Six parts (the names are the `E2E_PART` values). All in headless Chromium; `vr` and `vrTour` use the emulator.

| Part | What it proves |
|---|---|
| `migrate` | A real 0.4.0 save (`vr/test/fixtures/save-0.4.0.json`) becomes format 5: its blocks are Downtown's, the player plays in Downtown with their block, and the original is backed up once. A 0.4.0 block on the Downtown ferry landing is given back once and the start screen says the save was repaired |
| `story` (desktop) | For each of Sunset Shore, Frosty Harbour and Lightning Hills: travel arrives at the landing, saves the district and Coral is there; the arrival view is within the desktop budget; the boss will not dance without the district's four pieces; the three rivals are beaten; the event stays within the budget, runs out of time calmly with nothing paid, and winning it gives the piece (worn) and 15 coins; a delivery on time pays 10 coins and 5 blocks; the boss is beaten and gives the crown; the crown page is shown once and remembered. Also: a player who has won Downtown is told to take the ferry to Sunset Shore; Freeplay plays a Downtown song in the Hills with no coins; the Goals page names the district and counts four of four crowns; no console errors |
| `travel` (desktop) | A locked district can be toured: shown but not saved as the player's district; rivals only say it is a tour; no battle starts, nothing is built, no delivery starts and no fee is taken; the guide brings a touring player home; Coral offers no travel during a delivery; the node can be picked up, is not put down on a tour (a short line says why), is put down in Sunset Shore on the tile ahead and saved with its district; back in Downtown it is not there and its key cannot be taken for the vault; the Goals page says where it stands; a block waiting at a node in another district names the district; the goal after Downtown and the Shore is the ferry to Frosty Harbour; in the Shore the academy goal says Professor Block is in Downtown; ten round trips leave no more geometries or textures than before; no console errors |
| `panels` (English, then Estonian) | Each district from its spawn is within the desktop budget in both languages, and the new panels (the guide, the events, the node carrying) are photographed; no console errors |
| `vr` (emulated) | Travel to each district and back: the "Sailing" panel is placed once and stays put while the head turns, on view about 1.5 s; no teleport is aimed or made during a trip and the view stays dark until the swap; the new district's textures are sent in the dark (at most 3 late uploads); the player arrives at the landing; the trip fades to black with the panel and fades in at the landing. In each district: the scene is within 60 draw calls and 80,000 triangles, a battle is within them and is won by touching the pads, the event is within them and is won on foot, a delivery is carried in the off hand and delivered. The headset off during a trip pauses it in the light before anything changes, and after resuming the trip goes on and arrives; another tab's progress during a trip calls it off (the player stays in their own district, in the light); leaving VR during a trip calls it off and nothing changed; no console errors |
| `vrTour` (emulated) | A locked district is toured in VR and not saved; a player switch during a trip starts the new player in their own district (Downtown), not on the tour; no console errors |

### The 0.6.0 checks (`vr/test/e2e/vehicles.mjs`)

`E2E_ONLY=vehicles npm run e2e` runs only these; `E2E_PART=` with it runs one part: `off`, `desktop`, `et`, `players`, `budgets`, `vrLock`, `vr`, `vrRandom`, `vrBudgets`. Driving in a headset is locked (`VR_DRIVING` is false in `vr/src/game/drive.ts`), so the three headset driving parts, `vr`, `vrRandom` and `vrBudgets`, are skipped. The file looks at `drive.ts` and, for each skipped part, prints a line such as `skipped: VR driving locked (vr, N checks)`, and at the end one summary line `skipped: VR driving locked, 3 parts, 47 checks in all (vr, vrRandom, vrBudgets)`. Seeing those lines is expected, not a failure; they are what makes a locked run honest. If the constant is ever set to true, the parts run and the lines disappear.

| Part | What it proves |
|---|---|
| `off` | With driving off there is no parked car and none is offered; E where a car would stand does nothing; What's new says driving is an option that is off; switching it on while standing on a car's place leaves that car out until the player is clear; DJ Zone's dancers never stand or walk inside a parked car; no console errors |
| `desktop` (English, `et` for Estonian) | The switch on the start screen and the warning next to it; saved per player; beside a car a panel offers a drive in plain view outside the car; the first drive shows the warning first with "Not now" highlighted; Drive seats the player (the `drive` activity and the cockpit); nothing else starts while driving; W drives and letting go stops, with the limits measured frame by frame (at most 3 m/s and 7.5 m/s squared); nothing is built; D turns one step of 30 degrees at a stop and above walking pace says to slow down; the menu while moving goes black first and the car stops in the dark; the break reminder waits for the car to stop, and a minute overdue stops it in the dark; driving into something eases to a stop without a bounce; E gets out in the dark beside the car; "Put the cars back" works and a car left beside a character goes back to its last proper place; with every update failing the view still comes back; switching driving off in a car gets the player out |
| `players` | A car whose 2D place holds a saved block is not parked there; a player switch while driving puts the new player on foot; the warning is per player, not per slot |
| `budgets` | Driving stays within the desktop draw call, triangle and CPU budgets in every district |
| `vrLock` | In the emulated headset with driving on the parked cars are scenery with the note and no button; A, X and the Drive actions do nothing (not seated, no warning, no fade, the car where it was); the stick held for 3 s moves no car and seats nobody; driving on a computer then Exit and Enter VR leaves the player on foot in the headset; if placing the player at a new spawn fails the view still comes back Also: a headset session that starts while a car is in use on screen (driving, and getting in) leaves the player on foot with no cockpit; "Play on screen" does nothing while the session is being requested; the travel fade still clears when the arrival move fails; and the draw call, triangle and frame budgets hold beside a car with the note open in Downtown and Frosty Harbour. |
| `vr`, `vrRandom`, `vrBudgets` | Skipped while locked (47 checks in all): the observed sit gate, standing up, the dark stops, random input and the headset budgets |

### The 0.9.0 checks (`vr/test/e2e/access.mjs`)

`E2E_ONLY=access npm run e2e` runs only these; `E2E_PART=desktop`, `vr`, `hands`, `alloc` or `academy` picks one part (check the header of `access.mjs` for the exact list; the `academy` part also runs with `vr`). The budgets are tighter in 0.9.0 (`BUDGET` in `run.mjs`, to just above the most any check measured): VR 54 draw calls and 56,000 triangles (60 and 80,000 before), desktop 24 and 28,000 (30 and 40,000), 300 kB of texture uploads per judged note in a battle (400 kB), our CPU time 4 ms (unchanged; software rendering sometimes stalls a single reading past 3 ms), and a new 20 kB of garbage a frame on a screen (measured about 7 kB in play and 6.5 kB in a battle; the middle of five readings counts). The panel layout check runs at every text size in both languages.

| Part | What it proves |
|---|---|
| `desktop` | The four settings pages from the menu on a screen; calm mode on and off (the twist gone and back, the drifting specks gone and back, off clears only the calm parts); captions (a battle's start caption at the bottom right); text size 140 percent with the pointer still pressing buttons; high-contrast arrows; the volume; lower detail (fog, ranges, specks, the smaller frame, fewer draw calls) and its hint, never in a battle; What's new |
| `vr` (emulated) | A one-handed VR battle; the settings pages from the wrist; captions beside the score board and right of every lane; one-handed play (the floating wrist panel, the main hand carrying, walking on the main stick); the left hand (the wrist panel on the right hand, the left stick teleports); the lift when sitting at 30, 45 and 60 cm |
| `hands` (emulator's tracked hands) | Hands never used while the setting is off; pinch to press; the wrist panel on the palm; the other hand's pinch teleport, in the dark; a battle played with the index fingertips; the pause when the hands are lost |
| `alloc` | The frame loop's garbage on a screen, in play and in a battle, measured in a browser of its own that can collect garbage on demand (there is no VR allocation budget) |

Not covered by an end-to-end check: a delivery with tracked hands; a tracked hand that disappears (the emulator cannot keep an input source without joint poses, so it is unit-tested with recorded data only, and a frozen pose is not detected); the one-touch double arrow in the browser (unit-tested only); anything on a headset.

### The 0.8.0 checks (`vr/test/e2e/online.mjs`)

`E2E_ONLY=online npm run e2e` runs only these; `E2E_PART=off`, `migrate`, `room`, `mixed`, `lb`, `drop`, `hostile` or `vr` picks one part. They run against a tiny Nostr relay on `127.0.0.1` (`vr/test/relay.mjs`; the app under `/online/` has its policy pointed at it). `run.mjs` wraps every page's WebSocket, records each construction and refuses any address but `127.0.0.1`, so no test can reach another host. Nothing ever connected to a public relay, and nothing ran on a real headset. The fake members and the hostile input are signed with the 2D game's own `net.js`.

| Part | What it proves |
|---|---|
| `off` | Online play is off by default and no WebSocket is constructed; the shipped page's content security policy names only the three relays; switching it on needs the notice for grown-ups |
| `migrate` | A real 0.7.0 save becomes format 7 with a backup, and online play is off |
| `room` | Two VR players in one room: join by keypad, twist and team goal, emotes, the song started by the host, live scores, medals, rematch, leaving |
| `mixed` | The real `../play.html` (a 2D player) and a VR player in one room, both ways, with scores both ways; leaderboards both ways; a build shared and visited VR to VR, VR to 2D and 2D to VR |
| `lb` | Leaderboards per song |
| `drop` | A relay that drops in the middle of a song: the song goes on and the board says so |
| `hostile` | (Also, in the second round: rematch on a shorter song with either side hosting, with a 2D player and with VR, and the N4 and N5 flows; the local test hook has `refuseBattles` and `breakWorker`.) A flood of forged events, oversized frames, out-of-range values, the wrong kind, a forged id and two hosts: nothing changes on screen that should not |
| `vr` (emulated) | The keypad, a full room of twelve, the room scoreboard and the VR budgets, and going offline in two presses from the wrist |

### The 0.7.0 checks (`vr/test/e2e/districts7.mjs`)

`E2E_ONLY=districts7 npm run e2e` runs only these. `E2E_PART=story`, `vr`, `leak` or `calm` runs one part, and `E2E_DISTRICTS=4,7` runs only some of the six districts (indexes 4 to 9: Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep, Star Station; all six by default). Each check starts from a format 6 save of a player who has won every district before the one tested.

| Part | What it proves |
|---|---|
| `story` (desktop) | The guide turns to its second page and travels from Lightning Hills to Neon Night, which is saved as the player's district. In each new district: the city is within the desktop budget; the boss will not dance without the district's four pieces; the three rivals are beaten; the event is within the budget, lost calmly with nothing paid, and winning it gives the piece (worn) and 15 coins; a delivery on time pays 10 coins and 5 blocks; the boss is beaten and gives the crown; the crown page is shown once and remembered; no console errors |
| `vr` (emulated) | In each new district: the session starts there; the city, a battle with the district's twist and the event are within 60 draw calls, 80,000 triangles and 4 ms of our CPU time (both eyes); the battle is won by touching the pads; the event is won on foot; no console errors |
| `leak` | Ten trips across all ten districts leave the renderer's geometry and texture counts where they were (materials are not counted); no console errors |
| `calm` | Volcano Valley's embers move in play, stand still under the menu and go on from where they stopped (no jump); no console errors |

A loosening, recorded plainly: in the `vr` part the CPU reading is the lower of two readings taken one second apart (`steadyStats`). At the end of a long run the software renderer sometimes stalls for a moment (frames near 100 ms instead of about 70), which once pushed a single reading over the 4 ms limit. The limit itself, and the draw call and triangle limits, are unchanged, and for draw calls and triangles the higher of the two readings is the one checked. The earlier parts still use a single reading.

Also changed in 0.7.0: the shop tests turn to the Shop tab's page (four tabs a page); the migration checks expect format 6; and the Downtown delivery test now retakes a delivery when its random drop-off lands beside Twirl Tina (a delivery that ends by walking up to her would end the test early).

Figures reported by the build agent from the emulator (software rendering, both eyes, not re-run for this document and not headset figures): the highest scene is Coral Deep's event at 50 draw calls and 51,080 triangles; every city, battle and event scene in the six districts was within the limits of 60 calls and 80,000 triangles.

Not asserted, only photographed: the menu, the wrist panel with a raised controller, the battle and its result, the new pages, and every place panel in both languages (the chest's give-up confirmation and the opened chest only in English).

## 6. The IWER emulator and its limits

IWER (the Immersive Web Emulation Runtime, `iwer` 2.9.2) provides a software WebXR runtime. `vr/test/e2e/iwer-entry.ts` creates an `XRDevice` for a Meta Quest 3 and installs it with `forceInstall`, because Chromium already has a native `navigator.xr` with no headset behind it. `run.mjs` bundles that file with esbuild and injects it before the page loads. Tests drive it through `window.__iwer`: for example `controllers.right.updateAxes('thumbstick', 0, -1)`, `updateButtonValue('b-button', 1)`, setting a controller's or the headset's `position` and `quaternion`, and `updateVisibilityState('hidden')` to imitate taking the headset off.

What it can do: open an immersive session, supply head and controller poses, buttons and thumbsticks, change visibility, and render stereo frames. That exercises all the VR code paths.

What it cannot tell you:

- Real performance. Rendering is software (SwiftShader). The frame time of 64 ms in the measurement is meaningless for a headset. Draw calls and triangle counts are real; speed is not.
- Real bodies. An emulated controller is placed on a pad or a button. Nobody's arm has to reach it, so it says nothing about reach, hand size or comfort. The pad reach is checked only against assumed body sizes (a 140 cm child) in a unit test.
- Real tracking: no jitter, no latency, no loss of tracking, no controllers going to sleep.
- The Quest Browser: its permission prompts, its audio output latency, and how it really behaves when the headset is taken off or a system menu opens. The pause code is exercised only by the emulated visibility change.
- Haptics. The code calls the browser's haptic actuator; nothing checks that anything is felt.
- Hand tracking. Not supported, so not tested; the "pick up your controllers" panel is tested with no controllers.
- Quest 2. The emulated device is a Quest 3, the app's target is Quest 2 and newer.
- Foveated rendering, fog and colour on real lenses.
- How anything feels or looks to a person, including panel text size.

## 7. The headless pointer-lock quirk

Headless Chromium renders very slowly while the mouse pointer is locked, which would wreck the battle timing. The e2e tests that run a battle (the battle block, the two-tab block, the measurement run and most of the 0.2.0 desktop checks) therefore replace `HTMLCanvasElement.prototype.requestPointerLock` with a function that rejects, so the page behaves like a browser that refuses pointer lock (`noPointerLock` in `newPage`). That also exercises the app's fallback: with capture refused you look by dragging and a click builds. Block A runs with real pointer lock (it reports `pointer lock: true`). A real desktop browser is not affected.

## 8. Running everything locally

Requirements: Node.js 22.12 or newer. For the e2e only, also Playwright with Chromium installed globally and resolvable from `vr/test/e2e/run.mjs` (it is not a project dependency; in some environments you need to set `NODE_PATH` to the global `node_modules` folder).

```sh
cd vr
npm ci                 # install the pinned dependencies
npm run typecheck      # strict TypeScript, app and tests
npm test               # unit and parity tests (vitest)
npm run build          # writes dist/
npm run check          # all three of the above, what CI runs
npm run e2e            # builds, then runs the browser checks; screenshots in test-results/
E2E_OUT=/tmp/shots npm run e2e   # send screenshots somewhere else
E2E_ONLY=districts npm run e2e   # only the 0.5.0 checks (the others: downtown, places, academy, vehicles)
E2E_ONLY=vehicles npm run e2e    # only the 0.6.0 checks; expect the three `skipped: VR driving locked` lines
E2E_ONLY=access npm run e2e      # only the 0.9.0 checks; E2E_PART=desktop|vr|hands|alloc picks a part
E2E_ONLY=online npm run e2e      # only the 0.8.0 checks, against a relay on 127.0.0.1; E2E_PART=off|migrate|room|mixed|lb|drop|hostile|vr picks one part
E2E_ONLY=districts7 npm run e2e  # only the 0.7.0 checks; E2E_PART=story|vr|leak|calm picks a part, E2E_DISTRICTS=4,7 picks districts (indexes 4 to 9)
E2E_PART=travel E2E_ONLY=districts npm run e2e   # one part: migrate, travel, story, panels, vr, vrTour
```

Run one unit test file with `npx vitest run test/unit/judge.test.ts`. `test-results/` and `dist/` are ignored by git and by the em dash scan, so `npm run check` passes after an e2e run.

## 9. What CI runs

| Workflow | When | What |
|---|---|---|
| `.github/workflows/pages.yml`, job `vr-build` | Every push to `main`, and by hand | `npm ci --ignore-scripts --no-audit --no-fund` then `npm run check` in `vr/`, then uploads `vr/dist` as an artifact. The deploy job needs both this job and the 2D checks to pass, so a failing VR check also stops the 2D site from deploying. |
| `.github/workflows/vr-release.yml`, job `build` | A push to `main` that changes `vr/VERSION`, and by hand | The version consistency checks, then the same install and `npm run check`, then packaging |

Neither runs the e2e tests (they need a browser and Playwright), so the budgets in `BUDGET` are enforced only when someone runs `npm run e2e`. Neither runs on pull requests, so a broken change is found after it reaches `main`, not before. Adding a pull request trigger and an e2e job are candidates for the 0.1.1 phase.

## 10. Not covered by any test

- Anything on a real headset (the whole device checklist).
- How the real Quest Browser behaves when the headset is taken off or a system menu opens (only the emulated visibility change is tested).
- The 20 minute break timer (only the dialog text is tested).
- The look and feel of the comfort fade, the vignette and the wall dimming (their values are asserted; comfort is not).
- Readability in a headset: wrist panel, menu pages, node panel angle, the pizza lid, the event board. Layout and text angle are checked with real fonts in a browser, not through lenses.
- Pad reach and height for real people (only an assumed 140 cm body is computed), and reach to the pizza box and the wardrobe.
- Haptics.
- Audio: that sound plays at all, and that it is in time on a device.
- Left-handed play (the main hand setting) end to end, seated posture, and the 45 degree turn step.
- A save when the real storage is full or blocked, in a browser (the store is unit tested with a fake).
- Memory and garbage collection.
- What happens when the battle faces away from where the VR player looks (the direction is unit tested; the player's experience is not).
- How the pizza box in the off hand and the wrist panel on the same hand look and feel together.
- How the event feels: the size of the 1 m margin and the 3 s grace time, how far the dancers keep away, how the countdown board jumps.
- How the delivery time (twice the 2D time) feels on foot and with teleport.
- The wardrobe panel and mirror in a headset, and the look creator after a player switch.
- Foreman Flo's and Digger Dee's missing straw hats, the mirror standing partly in front of Stylist Sky, and the mirror falling off the screen in a very narrow desktop window.
- How the big die and the node key's hook feel to reach, standing and seated (only computed against an assumed 140 cm body), and how the key rides in the off hand next to the wrist panel.
- Where a place panel stands when the player is pressed against the hut, the vault or the board, and whether a panel at up to 120 degrees to the side needs a head turn to read.
- The readability of the chest's picture-word tiles and of the notice board's stamps in a headset, and how Cody looks and feels at his distance.
- The feature modules in `vr/src/app` (`placesFeature.ts`, `academyFeature.ts`, the panel painters and the others) are covered by the end-to-end checks, not by unit tests of their own; only the pure rules and placement maths are unit tested.
- The Block Academy in a headset: the board's comfort at 1.75 m, its sharpness at 0.75 texture scale, a frame hitch on a page turn on a Quest 2 (about 2.8 MB uploaded each time), the GO plate's reach standing and seated and that it never presses itself, the table's height when seated, how long a real lesson takes a child against the estimate, and how Estonian pages read.
- The chest's give-up confirmation and the opened chest in Estonian (screenshots are English only).
- Travel in a headset: how the fade, the 1.4 s dark hold and the "Sailing" panel feel, whether a trip could make anyone uneasy, and whether the player knows where they are on arrival.
- The guide panel's height: it is 1.8 m tall and its bottom row is about 28 degrees below the eye at the panel's farthest placement (about 1.95 m) and lower when you stand close; whether that needs too much head tilt is unchecked.
- The three events at a real walking pace and seated (the times are computed for 1.5 m/s; nobody has walked them in a headset), how far a thing is seen, and how the beams read.
- The Lightning Hills speed-up and Frosty Harbour's drifting snow in a headset (whether the snow is calm enough, whether the eased speed-up is readable).
- Frame rate in the heaviest new scene, a Frosty Harbour battle (56 of the 60 draw calls the test allows in software rendering), and any hitch at a district swap on a Quest 2.
- The Estonian of VR's own strings (the Sailing panel, the node carrying, the events' goal lines, the tour lines): the author's own translation, not read by a native speaker. The strings copied from the 2D game are the 2D game's.
- One end-to-end check, the notice board one, failed intermittently in an earlier release and has not recurred; its cause is not known.
- Driving in a headset: the sit gate on real people (a chair, a squat, a deep bend, a handed-over headset), the cockpit frame, the 3 m/s limit, the ramps, the fades and the step turns. All of it is locked and unproven; the protocol is at the end of the checklist.
- Driving on a computer has only been tried by automatic tests, not by people.
- Hand tracking, in any form, on a headset: it was tried only with the emulator's hands. Pinch reliability and false presses while dancing, the palm-up angle, the fingertip on the pads, pinch teleport and the pause when hands leave view are all unverified.
- The 0.9.0 settings on a headset: the text sizes, the captions' place, high-contrast arrows in every sky, one-handed and left-handed play (the keypad, die and key hook mirrored), the seated lifts for a 130 to 145 cm child, whether the frame scale of 0.8 is acceptable, and the real frame rate with and without lower detail on a Quest 2. The frame rate cannot be confirmed without a headset.
- Online play on real relays and on a headset: the public relays (primal, ditto, coinos) have never been used by VR, only a test relay on the same computer, so rate limits, dropped connections, slow relays and what strangers send are untested. Also unchecked: whether the notice, the keypad, the lobby figures and the room scoreboard are readable and within reach, and frame rate in a room on a Quest 2.
- Online play was never tried by a child. Whether a grown-up finds the notice clear, and whether "Codes are not secret" is understood, is for the first session.
- The six new districts in a headset: Neon Night's dark sky and dimming arrows, the sand band, the spinning arrows, the embers and bubbles (a world bubble can pass through the head), the larger guide panel and its small maps, whether the event time factors suit a real child (they are distance maths only), and frame rate on a Quest 2. Everything in 0.7.0 was run only in software rendering and the emulator.
- The Estonian of the new VR-own strings (taunts, hosts, delivery and event lines, twist hints, guide cards, What's new, the final line) is the build agent's translation, not read by a native speaker.
- The feature modules `travelFeature.ts`, `huntFeature.ts` and `guidePanels.ts` have no unit tests of their own; the end-to-end `districts.mjs` covers them.

## 11. Device test checklist (first session on a real Quest)

For a parent or helper: steps 1 to 18 take about 15 minutes, steps 19 to 22 (new in 0.2.0) about 6 more and steps 23 to 28 (new in 0.3.0) about 8 more and steps 29 to 34 (new in 0.4.0) about 9 more and steps 35 to 41 (new in 0.5.0) about 17 more step 42 (new in 0.6.0) about 2 more and steps 43 to 56 (new in 0.7.0) about 35 more and steps 57 to 64 (new in 0.8.0) about 25 more (with a grown-up and two devices) and steps 65 to 75 (new in 0.9.0) about 25 more, so do them in further sittings if the player is tired. Steps 35 and 36 can be done on a tour of a district that is not open yet. Steps 37 to 41 need the story played up to the district they use (Sunset Shore needs Downtown's boss beaten, Frosty Harbour the Shore's, Lightning Hills Frosty Harbour's); the app has no shortcut, so plan those for a later sitting. Steps 43 to 56 need the story played up to Neon Night and beyond (the districts after Lightning Hills open one at a time with each crown); step 43 can be done on a tour. Do them over several sittings. You need a Meta Quest 2 or newer with Touch controllers, a clear play space, and Wi-Fi. Nobody has done this yet, so any result is new information and every failure is useful. Stop at once if the player feels dizzy, sick or tired; the notes at the end are still valuable.

Address: https://okaynowhat.github.io/Blocktown-Groove/vr/

Before you start, write down: the headset model, the Meta Quest Browser version (in the browser's about page), whether the player is a child or an adult, and roughly how tall they are. Do the steps in order; the time next to each is a guide.

### 1. Open the address (1 min)

- [ ] In the Meta Quest Browser, type the address above and open it.
- Pass: a page with the title "Blocktown Groove VR", the safety notice, the comfort settings and, after a moment, a button "Enter VR". The text is readable in the browser.
- If it fails, report: what the page shows instead, and the exact words of the line under the buttons (for example "VR is not available in this browser").

### 2. Enter VR (1 min)

- [ ] Press "Enter VR" with the controller laser and trigger. Allow any question the browser asks.
- Pass: you are in a blocky city outside, the ground is at your feet (not floating above or sunk below), you start on a pavement facing towards Sideways Sam's corner of the city, and you hear music after a moment. No sudden jump.
- If it fails, report: what you saw, whether the floor seemed too high or too low, whether there was sound.

### 3. Teleport (0.5 min)

- [ ] Push the right thumbstick forward and hold: a green arc and ring appear. Aim at the road and let go.
- [ ] Aim at a building or the water: the arc turns red with no ring, and letting go does nothing.
- Pass: the screen fades to black very briefly, you arrive where the ring was, with no sliding. Red means you cannot go.
- If it fails, report: whether the arc was too short or too long, whether the fade was noticed, whether anything felt uncomfortable.

### 4. Snap turn (0.5 min)

- [ ] Flick either thumbstick left, then right.
- Pass: each flick turns you by one small step (30 degrees) at once. Holding the stick does not keep turning.
- If it fails, report: continuous turning, or no turning, and which hand.

### 5. Build and break (0.5 min)

- [ ] Point the right controller at the ground and pull the trigger: a block appears. Place a few more, one on top of another. Squeeze the grip while pointing at a block: it disappears.
- [ ] Try to place a block in the water or on a building.
- Pass: a white outline shows where a block goes, a red outline shows the block that would break, you feel a short buzz in the right hand each time, and a message appears when the spot is not allowed.
- If it fails, report: no buzz, outlines not visible, the message hard to read.

### 6. The wrist panel (0.5 min)

- [ ] Raise your left forearm as if looking at a watch.
- [ ] Point the right controller at its "Menu" button and pull the trigger, then close the menu with B.
- Pass: the panel shows Coins, Blocks, Chain height, a goal line and the Neon Cap, readable at the distance you naturally hold your wrist, and the Menu button is easy to hit.
- If it fails, report: where the panel is (too high, too low, behind the wrist), whether the text is too small, and how far you held it.

### 7. Panels, the menu and the settings page (1 min)

- [ ] Press B. Read the menu (it now has Goals, Freeplay, Switch player and What's new as well). Open Settings and read every row and every button, including the line of explanation. Open Goals. Walk to Sideways Sam and read his panel.
- Pass: the menu appears in front of you (about 1.6 m away) and stays there when you turn your head. Every word, including the settings rows and their short option labels, is readable without squinting and nothing is cut off or overlaps. Sam's panel is at a comfortable height and tilted towards your eyes.
- If it fails, report: which words are too small or cut off, and which panel.

### 8. Smooth walking (1 min)

- [ ] Menu, Settings, Moving, "Smooth". Close the menu.
- [ ] Push the left thumbstick forward for a few seconds, then sideways. Flick the right thumbstick to turn.
- Pass: you walk at an even, slow pace (about a brisk walk) with no acceleration, the edges of the view darken while you move, and it feels comfortable. The right stick turns; the left stick does not. If you feel unwell, stop and set it back to "Teleport".
- If it fails, report: any discomfort (and how soon), whether the darkening was too strong or too weak, whether the walking was too slow or fast.

Then set Moving back to "Teleport" (the default).

### 9. Seated mode (0.5 min)

- [ ] Menu, Settings, "How do you play?", "Sitting". Sit down. Look around, then teleport to a street.
- Pass: the world looks as it does when standing (you are not looking up at buildings from a ground-level view), and the ground is below your feet (about half a metre lower than your real floor, because the app lifts you).
- If it fails, report: whether the world seems too low or too high, and your seated eye height if you know it.

Keep "Sitting" for step 11 if the player will sit for the battle, or set it back to "Standing".

### 10. Main hand (0.5 min)

- [ ] Menu, Settings, "Main hand", "Left". Point with the left controller and press the trigger on a button.
- Pass: the laser, building and the A/X button move to the left controller, and the wrist panel moves to the right wrist.
- If it fails, report what stayed on the wrong hand. Set it back to "Right" afterwards.

### 11. Height and reach of the pads, and a full battle (2 min)

- [ ] Walk or teleport to Sideways Sam (about 30 m from the start; the Start panel appears within a few metres). Press A (or point at the button and pull the trigger). If a message says there is no room to dance, move to a more open spot and try again.
- [ ] If you are not looking at the pads and lanes, turn round: the game picks a direction with room, and it may not be the way you faced.
- [ ] Without moving your feet, touch all four coloured pads with the controllers.
- [ ] Play the whole song (about 20 seconds). Touch each pad as its arrow reaches it. A child and an adult, standing and sitting, if you can.
- Pass: the pads are about a third of the way down from eye level, in front of your chest. All four are reachable without stretching, leaning or lifting the arms high, whether standing or sitting. The arrows are easy to follow. You feel a buzz on each good hit. The music and arrows feel in time: when you touch a pad as the arrow arrives you get "PERFECT" or "GOOD" and it sounds and feels on the beat. A win shows "You win!", coins, blocks and "A new block was sent to your node."
- If it fails, report: which pad is hard to reach and why (too high, too low, too far, too close), the player's height, whether hits feel early or late (and by how much, in your own words), whether it lags, whether the score board is readable, whether you could not tell where to look when the battle started.

### 12. Continue and the node (1 min)

- [ ] Press A or the Continue button. Teleport to the small machine two tiles east of where you started (about 4 m). Its panel opens. Stand close to the machine, then a little further away.
- [ ] Read the block's reward, link and signatures, then press Accept or Reject. Try the wrong one once.
- Pass: the panel is readable, at a comfortable height, tilted towards your eyes and not hidden behind the machine, from close and from further away. The buttons are easy to hit, a wrong call explains what to look at again, and a right call adds to the chain height.
- If it fails, report: the panel's height, angle and size, any button that is hard to hit, and whether the machine got in the way.

### 13. Lean into a wall (0.5 min)

- [ ] Stand beside a building or a block you placed. Carefully lean or step your real body so that your head goes into the wall, then back out. Keep your hands clear of real objects.
- Pass: the view goes almost black within a moment while your head is inside, and clears as soon as you move out. You can always get out.
- If it fails, report: whether it dimmed too late, too little or flickered, and whether you could see through the wall.

### 14. One controller off, then both down (1 min)

- [ ] Switch off the right controller (or put it down so it goes to sleep). Try to point, press a button and open the menu with the left one.
- [ ] Put both controllers down for a few seconds, then pick them up again.
- Pass: with one controller, the other points and presses (and Y or B opens the menu). With none, a panel in front of you asks you to pick up the controllers, and it goes away when you do.
- If it fails, report: what happened with one controller, how long the panel took to appear, and whether the headset showed hands.

### 15. Take the headset off (1 min)

- [ ] In the city, take the headset off for about 10 seconds, then put it back on. Also press the Meta button to open the system menu and close it.
- [ ] Start a battle, and in the middle of the song take the headset off for about 10 seconds, then put it back on.
- Pass: when you return, a "Paused" panel is in front of you, the music is quiet, nothing has moved. After Resume, a battle carries on from the same moment with no notes missed.
- If it fails, report: whether it paused at all, whether the music kept playing, whether it paused for the Meta button too, and what the battle did after Resume.

### 16. Frame rate (1 min)

- [ ] Leave VR (Menu, Exit VR), reload the page with `?debug=1` at the end of the address, and enter VR again. A small readout appears on the wrist panel.
- [ ] Read the numbers at the start, in a street between tall buildings, and during a battle.
- Pass: the first number (milliseconds per frame) stays steady and close to the headset's refresh interval: 13.9 ms is 72 frames per second, 11.1 ms is 90. Nothing judders or drags.
- If it fails, report: the three readings (ms, calls and tris), the headset model, and whether it looked smooth.

### 17. Saving across a browser restart (1 min)

- [ ] Make a few changes (blocks placed, a setting, language). Wait five seconds. Leave VR and fully close the Meta Quest Browser, then open the address again and enter VR.
- Pass: your blocks are where you left them, your settings and language are kept, your coins, blocks and chain height are the same.
- If it fails, report: what was lost, and whether the start screen showed a line saying the save could not be read or could not be written.

### 18. Estonian (0.5 min)

- [ ] Menu, Language, "Eesti". Open the menu, settings and Sam's panel.
- Pass: everything is in Estonian, the letters õ, ä, ö and ü and the quotation marks around Jätka in the paused message are drawn correctly, and no text is cut off or overlaps.
- If it fails, report: which text and what was wrong (a missing letter shows as a box).

### 19. DJ Zone's event (2 min, new in 0.2.0)

- [ ] Walk or teleport to DJ Zone (he stands at the block corner (3, 2), about 14 m from where you start) and press A (or his button with the ray). A bright ring appears on the plaza and a countdown board in front of you.
- [ ] Stay inside the ring as it shrinks by walking or teleporting. Step just outside it for two seconds, then back in. Turn right round, then look back for the board.
- [ ] Watch the six dancers. Let one come near you.
- Pass: the ring moves but you do not; being slightly outside the line (up to 1 m) does not count as outside; stepping further out for a few seconds shows "Step back inside the circle!" on the board and never darkens the view; if you keep up for 45 seconds you win and get the gold shoes. The board is readable and stays put when you turn a little, and when you turn right round or walk a long way it appears again in front of you without sliding. No dancer comes closer than about arm's length to your head and none walks through you.
- If it fails, report: whether the margin and grace time felt too tight or too loose, whether you could keep up by teleporting, whether the board was readable and where it was when it jumped, and how close a dancer came.

### 20. A delivery (2 min, new in 0.2.0)

- [ ] Talk to Pizza Pat (block corner (4, 3)), press A, and choose a fee (try the free one first). A pizza box appears in your off hand and a glowing marker in the city.
- [ ] Look at the box in your off hand, then raise your wrist as in step 6. Read the seconds on the lid. Walk or teleport to the marker.
- Pass: the box is easy to see and its lid's number is readable without bringing it right up to your face; the box and the wrist panel do not get in each other's way; the time feels generous for walking and teleporting; reaching the marker pays "Delivered! +10 coins, +5 blocks". If time runs out you just see that the pizza went cold, with no alarm.
- If it fails, report: whether the lid text was too small, whether the box blocked the wrist panel (or the other way round), whether you could reach the box and the panel comfortably on the same hand, and whether the time was too short or far too long.

### 21. The wardrobe and the mirror (1 min, new in 0.2.0)

- [ ] Talk to Stylist Sky (block corner (3, 3)) and press her button. Read the wardrobe panel, switch between the Outfit and Shop tabs, buy nothing or buy the cheapest piece you can afford, and put a piece on and off. Look at the mirror figure.
- Pass: the panel opens beside Sky, readable and tilted towards you, not inside a building; its buttons are easy to hit; the message after buying appears on the panel itself; the mirror figure shows you and your outfit and does not hide Sky or the panel; in Estonian the buttons read "Kanna" and "Võta ära" and the label "Kannad".
- If it fails, report: where the panel was and whether any part was cut off, whether the mirror got in the way, and whether any text was hard to read.

### 22. A second player and the look creator (1 min, new in 0.2.0)

- [ ] Menu, Switch player, "New player" in an empty slot. The look creator opens. Step through the name and colours, then press "Done".
- Pass: you are moved to the spawn behind a short fade (no sliding), the creator panel appears in front of you at a readable size, and its small arrows and colour buttons are easy to hit; the mirror figure stands beside the panel and shows each change; after Done the game continues. Switch back to the first player: their blocks, outfit and settings are as you left them.
- If it fails, report: whether the creator was in front of you or behind, whether the fade was noticed, and what looked wrong in the creator or the mirror.

### 23. The hut and the big die (1.5 min, new in 0.3.0)

- [ ] Walk or teleport to the miner's hut (block corner (1, 1), at the north-west of the city) and press Visit, A or X. Read the panel. Reach out and touch the big die on the table, then press the Roll button once. Do it standing, then sitting if you can.
- Pass: the panel is readable and in plain view beside you; the die is at about hand height and you reach it without stretching from where you stand; touching it rolls it once (it tumbles on the table and does not fly at you), and you feel a short buzz; a second touch needs you to move your hand away first; the number shows on the bar next to the target.
- If it fails, report: whether the die was too high, too low or too far (standing and seated), whether touching it was easy or it rolled by accident, and whether the panel was hard to see.

### 24. The chest and the picture tiles (1.5 min, new in 0.3.0)

- [ ] Talk to Digger Dee (block corner (1, 2)), press Visit, bury the chest and read the four words shown. Press "I have them". Dig: point at the tiles in the same order and press Dig. Try wrong words once. Look at the give-up button but do not need to press it.
- Pass: each word tile shows a picture and the word and is easy to tell from the others without relying on colour; the tiles are big enough to hit with the ray; the words are shown once and the coins are only taken when you press "I have them"; the right words open the chest for 20 coins.
- If it fails, report: which tiles were hard to tell apart or to hit, and whether any text was too small.

### 25. The node key and the vault (2 min, new in 0.3.0)

- [ ] Walk to your node (4 m east of the start). Reach for the key on its hook at the node (a small gold key on the spawn side of the machine). Try touching it, or press A at the node when no block waits. Look at the key in your off hand, then raise your wrist as in step 6.
- [ ] Carry it to the vault (block corner (5, 2)), press Visit, turn your key and the node key, then open the vault.
- Pass: the hook is at a comfortable hand height and you reach it without stretching; the key rides in your off hand, is easy to see and does not hide the wrist panel; the goal says to bring the key to the vault; the vault opens for 5 coins and the key goes back to the node.
- If it fails, report: whether the hook was too high, low or far, whether the key and the wrist panel got in each other's way, and whether the key was hard to see or the carrying felt odd.

### 26. A panel when you stand close (1 min, new in 0.3.0)

- [ ] Stand right against the hut, then the vault, then the notice board (block corner (4, 4)) and press Visit at each.
- Pass: the panel stands beside you in plain view (never inside or behind the prop), at a comfortable distance, and you can read it and hit its buttons; if it stands well to your side, say how far you had to turn your head.
- If it fails, report: which prop, where the panel was, and whether you had to turn your head or step back to read it.

### 27. The kiosk and the notice board stamps (1.5 min, new in 0.3.0)

- [ ] At the Lightning kiosk (Snack Stan, block corner (3, 4)) try the normal way and wait for the bar. At the notice board compare the real stamp with the three notes and pick the fake.
- Pass: the 3 second wait is clear; the stamps are easy to compare (filled and crossed squares against empty ones) and the one different square is findable without colour; a new board comes after each pick.
- If it fails, report: whether the stamps were too small or too similar to compare, and whether the kiosk text was readable.

### 28. Copycat Cody (1 min, new in 0.3.0)

- [ ] Find Cody (block corner (5, 4)) the first time he appears in a day, press Visit and answer no. Note how close he stands to you and how his lines and figure feel.
- Pass: he stays at his corner at a comfortable distance, his lines are readable, the feeling is calm (the prize trick says it is quick, but nothing is timed), and the third no earns the Scam Spotter title on the Goals page.
- If it fails, report: how close he stood, whether anything felt rushed or scary, and which line.

### 29. The board: size, distance and place (1.5 min, new in 0.4.0)

- [ ] Walk or teleport to Professor Block (block corner (2, 1), at the north of the city) and press Visit, A or X. Look at the board without moving your feet, then turn your head and look away and back. Do it standing, then sitting.
- Pass: the board opens in front of you, about 1.75 m away, at about eye level and a little below, with Professor Block standing visibly beside it (not behind or in it); it is big enough to read all of it without moving your head much and it comfortably fits your view; it stays where it is when you turn your head or take a small step. Walking or teleporting more than half a metre makes it jump to a new place in front of you, without sliding.
- If it fails, report: whether it felt too big, too small, too near or too far (standing and seated), whether Block was hidden, and whether it moved when it should not or stayed put when it should have moved.

### 30. Sharpness and frame hitches on a page turn (1 min, new in 0.4.0)

- [ ] Reload with `?debug=1` at the end of the address, enter VR and open the board as in step 16. Start a lesson and turn pages, watching the first number on the wrist panel (milliseconds per frame). Read a story page and the smallest text on the course list (the safeguard line at the foot).
- Pass: every letter on the board is sharp, including the smallest; the frame time stays steady and close to the headset's refresh interval when you turn a page (each page turn uploads about 2.8 MB, the board's texture is drawn at 0.75 of its layout size), with no visible hitch.
- If it fails, report: the frame time before and during a page turn, whether you saw or felt a stutter, and which text looked blurry.

### 31. The GO plate and the table (1.5 min, new in 0.4.0)

- [ ] Start a lesson (course 1, lesson 1) in VR. Find the small table with the round orange plate between you and the board. Reach it and touch the plate with either hand to turn pages. Start another lesson with a hand held out where the table goes. Do all of it standing, then sitting.
- Pass: the table is at a comfortable height and within easy reach without stretching or leaning, standing and sitting (seated, it is not lower than about 0.6 m above the floor); the plate turns exactly one page per touch and you must lift your hand away before the next; it never presses by itself when the table appears or the board moves; the Next button on the board works as well.
- If it fails, report: whether the table was too high, low or far (standing and seated), whether a page turned by itself or two turned at once, and whether it hid the board's lower buttons.

### 32. A whole lesson with a child, timed (3 min, new in 0.4.0)

- [ ] Take the lesson with a child (course 1, lesson 4 has the mining mini-game). Start a stopwatch when the first story page appears and stop it when the answer is explained. Include one wrong answer, one "Previous page" and one "Read again".
- Pass: the child reads each page without help, the pages feel short, the mini-game is understood, a wrong answer feels kind, and the time is close to the estimate in [DESIGN.md](DESIGN.md) (46 to 79 seconds of reading per lesson in English at 100 words a minute, plus the mini-game and answering).
- If it fails, report: the time taken, the child's age, which pages were too long or hard, and whether the child needed the grown-up note.

### 33. Estonian pages (1 min, new in 0.4.0)

- [ ] Menu, Language, "Eesti". Open the academy and read a story page, a question with its three answers and a grown-up note (course 2 or later).
- Pass: the letters õ, ä, ö and ü are drawn correctly, no text is cut off or overlaps, and the three answers fit their buttons.
- If it fails, report: which page, and what was wrong (a missing letter shows as a box).

### 34. Leaving a lesson (1 min, new in 0.4.0)

- [ ] In the middle of a lesson, take the headset off for about 10 seconds and put it back on. Then walk away from Professor Block more than 6 m. Then open the academy again.
- Pass: after the headset comes back a "Paused" panel is in front of you and Resume returns to the same page; walking away closes the board; opening it again starts the lesson from its first page; passing a lesson still pays 15 coins once.
- If it fails, report: where the lesson was after Resume, and whether anything was lost or paid twice.

### 35. The fade and the "Sailing" panel (2 min, new in 0.5.0)

- [ ] Talk to Captain Coral at the ferry in Downtown, point at a district's card (Take a tour is fine if the district is not open) and pull the trigger. Watch the whole trip, then look around where you arrive. Do it standing, then sitting, with Teleport as the move setting.
- Pass: the view fades to black, a calm "Sailing" line is in front of you and stays where it was put when you turn your head (it is not stuck to your face), the view comes back after about one and a half seconds, and you stand at the landing facing open ground with a toast naming the district. Nothing moves you while it is dark, no walking or teleport works during the trip, and nobody feels uneasy.
- If it fails, report: whether the fade was too quick, too long or too dark-light, whether the panel followed your head or was hard to read, whether anything moved or flashed, whether you faced a wall on arrival, and any unease.
- Also try: take the headset off during a trip. Pass: the "Paused" panel is in front of you in the light, Resume goes on with the trip.

### 36. The guide panel's height (1.5 min, new in 0.5.0)

- [ ] Open Captain Coral's guide standing, then sitting, and stand close to him and then a step further away. Read each card and find its button.
- Pass: you can read all four cards, including the small map and "n of 5", and press the lowest buttons (Close, and the cards' buttons) without tilting your head much or leaning; the panel is not too big for your view.
- If it fails, report: standing or seated, how far you stood from Coral, which part was hard to see or press, and whether you had to tilt your head down.

### 37. The shell hunt at walking pace (2.5 min, new in 0.5.0)

- [ ] In Sunset Shore talk to Lifeguard Lulu and start the shell hunt. Walk (smooth walking) or teleport to the shells; do it standing, and once more seated if you can.
- Pass: the shells and their faint beams are easy to see from a distance, walking past one collects it, the goal line counts them down, and you finish without hurrying (about 175 seconds are allowed for 10 shells); running out of time (try it once by standing still) ends the run calmly with nothing taken away.
- If it fails, report: how many shells were collected and how long it took, whether a shell was hard to see or collect, whether the time felt too short or too long, and whether the player felt rushed.

### 38. The lantern run at walking pace (2.5 min, new in 0.5.0)

- [ ] In Frosty Harbour talk to Keeper Kai and start the lantern run, and walk to the lanterns. Standing, then seated if you can.
- Pass: the lanterns and beams are easy to see in the snowy street, walking past one lights it, you can reach all eight without squeezing between your own blocks or the node, and 225 seconds feels like plenty.
- If it fails, report: how many lanterns, how long it took, whether any lantern was hard to see or reach, and the feeling of the pace.

### 39. The payment rush at walking pace (2.5 min, new in 0.5.0)

- [ ] In Lightning Hills talk to Miner Mila and start the payment rush, and walk to the payments. Standing, then seated if you can.
- Pass: the payments and beams are easy to see, walking past one collects it, and 276 seconds for 10 payments feels calm rather than long and empty.
- If it fails, report: how many payments, how long it took, whether the time felt too short or too long, and whether anything was hard to see.

### 40. The Lightning Hills speed-up (2 min, new in 0.5.0)

- [ ] Dance one of the Hills rivals (for example Nonce Nora). Build a combo of 20 or more, then miss on purpose once.
- Pass: the arrows get faster as the combo grows (up to 1.6 times at a combo of 30), they stay readable and reachable, and after a miss they slow down smoothly over a moment instead of jumping nearer; the double arrows are fair to reach with both hands.
- If it fails, report: the combo at which it became too fast, whether the slowdown after a miss felt sudden, and whether you could still reach the pads.

### 41. A Frosty Harbour battle: snow and frame rate (2 min, new in 0.5.0)

- [ ] Add `?debug=1` to the address, enter VR, and dance Glide Greta or Baron Frost in Frosty Harbour. Watch the first number on the wrist panel (milliseconds per frame, 13.9 is 72 Hz) before the song and during it, and watch the snow.
- Pass: the frame time stays at or close to the headset's refresh interval (13.9 ms for 72 Hz; the Frost battle is the heaviest new scene), no visible stutter; the snow drifts beside the track now and then without covering any arrow or pad and without any flash.
- If it fails, report: the frame time before and during the battle, how many draw calls and triangles the wrist panel shows, whether the snow was distracting, and any dropped frames you felt.

### 42. Parked cars stand still in the headset (2 min, new in 0.6.0)

- [ ] Menu, Settings: look at the Driving row. Switch driving on. Walk to a parked car (the 2D game's cars stand on the streets) and read the panel beside it. Press A or X (the main hand's interact button) and push both thumbsticks forward.
- Pass: the row reads "Driving (computer only)" with a note that driving in the headset is not ready; the cars are visible but nothing about them can be driven; the panel beside the car says "Driving in the headset is not ready yet. You can drive on a computer." in letters you can read without leaning, has no button, and is not inside the car; pressing A, X or the sticks does nothing (you are not seated, no fade, the car does not move).
- If it fails, report: whether the note was readable, whether a button or a Drive option showed, and whether anything moved or the view faded.
- Switch driving off again afterwards if the player wants to.

### 43. The guide's pages and its larger panel (1.5 min, new in 0.7.0)

- [ ] Talk to Captain Coral and open the guide, standing, then sitting. Turn to the next page with the arrows at the foot until you have seen all ten districts, read each card, press a card's button, then open the guide again.
- Pass: the guide opens on the page of the district you are in; four cards a page, three pages; the page arrows and every card's button can be pressed without leaning or tilting the head much; the small maps are readable as pictures and no text is too small; "Take a tour" and "Travel here" are clear.
- If it fails, report: standing or seated, which page, which text or button was hard to read or press, and whether the bottom row (the page arrows) was too low.

### 44. Neon Night: the dark sky and the dimming arrows (2 min, new in 0.7.0)

- [ ] Travel to Neon Night. Look round, then dance Flicker Finn.
- Pass: the dark sky with steady stars is not unsettling and the signs, people and panels are readable; in the battle the arrows slowly dim and brighten (about once every two seconds) and stay easy to read at their dimmest; nothing flashes.
- If it fails, report: whether the dark made it hard to see the ground, whether any arrow was hard to read when dim, and any unease.

### 45. Cloud Harbour: swaying arrows (1.5 min, new in 0.7.0)

- [ ] Dance Genesis Gia in Cloud Harbour.
- Pass: the arrows sway a little sideways and settle before the pads; every arrow reaches its pad where you expect it; no unease.
- If it fails, report: whether the sway made the pads hard to hit, and any unease.

### 46. Desert Circuit: the sand band (1.5 min, new in 0.7.0)

- [ ] Dance Drift Dina in Desert Circuit, standing, then sitting.
- Pass: a pale see-through band drifts slowly along the track beyond the pads and never covers the pads or comes between your eyes and them; the arrows stay readable through it.
- If it fails, report: standing or seated, whether the band ever seemed to touch or cover a pad, and whether the arrows were hard to see through it.

### 47. Volcano Valley: the warm tint and the embers (2 min, new in 0.7.0)

- [ ] Dance Hash Harriet, then walk round the city for a minute.
- Pass: on the rumbling beats the arrows glow warm orange and ease back (they do not shake); the embers rise slowly in the world, are never in front of your eyes and are not distracting.
- If it fails, report: whether the tint felt harsh or sudden, and whether the embers bothered you or came close to your face.

### 48. Coral Deep: bubbles in the battle and in the world (2 min, new in 0.7.0)

- [ ] Dance Seed Sasha. Then walk round the city for a minute.
- Pass: five see-through bubbles rise beyond the pads, grow in and shrink away smoothly, and never cover the pads; world bubbles rise slowly; if one passes through your head it does not feel odd or startling.
- If it fails, report: whether a bubble covered a pad, whether a world bubble passing through your head was uncomfortable, and any unease.

### 49. Star Station: spinning arrows (1.5 min, new in 0.7.0)

- [ ] Dance Orbit Opal.
- Pass: each arrow turns once on its way and is upright before it reaches the pad, so you can tell its direction at the pad; no dizziness.
- If it fails, report: whether you could read the direction in time, and any dizziness.

### 50. Sign rush in Neon Night (3 min, new in 0.7.0)

- [ ] Talk to Sparky Sue and start the sign rush; walk to the signs (273 seconds for 9). Seated if you can, once.
- Pass: the signs stand out in the dark, walking up to one lights it, and the time feels calm.
- If it fails, report: how many, how long, which sign was hard to see, and the feeling of the pace.

### 51. Block relay in Cloud Harbour (3 min, new in 0.7.0)

- [ ] Talk to Relay Rae and start the relay (187.5 seconds for 8 nodes).
- Pass: the nodes and their beams are easy to see against the bright sky; the time feels calm.
- If it fails, report: how many, how long, and which was hard to see.

### 52. Flag rally on foot in Desert Circuit (3 min, new in 0.7.0)

- [ ] Talk to Rally Rosa and start the flag rally on foot (300 seconds for 10 flags).
- Pass: the flags on the road are easy to see and reach on foot; the time feels calm.
- If it fails, report: how many, how long, and whether a flag was hard to reach.

### 53. Six confirmations in Volcano Valley (3 min, new in 0.7.0)

- [ ] Talk to Confirm Cora and start the confirmations (314.5 seconds for 6). Collect them in the order shown on the cards.
- Pass: only the next beacon has a beam, its number card is readable, and collecting out of order does nothing; the time feels calm.
- If it fails, report: whether you could always tell which was next, and how long it took.

### 54. Backup dive in Coral Deep, and frame rate (3 min, new in 0.7.0)

- [ ] Add `?debug=1` to the address. Talk to Diver Dara and start the dive (200 seconds for 12 words, in order). Watch the first number on the wrist panel (milliseconds per frame, 13.9 is 72 Hz).
- Pass: the word cards are readable from several metres and from every side; the order is clear; the frame time stays close to the headset's refresh interval (this is the heaviest scene measured in the emulator, 50 draw calls); no stutter.
- If it fails, report: the frame time and draw calls on the wrist panel, whether any card was hard to read, and how long it took.

### 55. Block fill in Star Station: numbers from behind (4 min, new in 0.7.0)

- [ ] Talk to Tally Tess and start the block fill (490 seconds). Read the numbers on the parcels from a distance, then walk round and look at some parcels from behind and from the side. Take six parcels whose fees add up to 38 or more by stepping onto their tiles.
- Pass: every parcel's number card turns to face you and reads from every side and from several metres (it turns smoothly, not fast); walking past a parcel on the way to another does not take it; the factor 7 gives plenty of time.
- If it fails, report: whether a number was ever hard to read from the side or behind, whether a parcel was taken by accident or hard to take, the time it took, and whether the time felt too long or too short.

### 56. Embers and bubbles stand still under the menu (1 min, new in 0.7.0)

- [ ] In Volcano Valley (or Coral Deep) open the menu with B or Y, wait three seconds, look at the embers (or bubbles), and close the menu.
- Pass: the embers or bubbles stop while the menu is open and go on from where they were with no jump.
- If it fails, report: whether anything moved under the menu or jumped when it closed.

### 57. The notice for grown-ups and switching online play on (2 min, new in 0.8.0)

- [ ] With a grown-up beside you: Menu, Online. Read the notice. Press "Not now", then open it again and press "A grown-up said yes". Real public relays are used from here on: they have never been used by VR before, so do this step and the next ones only with a grown-up and only with a throwaway player.
- Pass: the whole notice and both buttons are on one panel and readable from where you stand, without scrolling or leaning; "Not now" connects nothing; after "A grown-up said yes" the page says it is connecting and then how many relays it reached.
- If it fails, report: what could not be read, whether the lines made sense to the grown-up (the first line is the 2D game's wording), and the status line.

### 58. The keypad (1.5 min, new in 0.8.0)

- [ ] On the Online page choose "Dance room: join with a code" and enter a five-digit code with the pointer, standing, then sitting. Use the delete button once.
- Pass: every digit is easy to hit, the entered code is large and clear, and the page says plainly that codes are not secret.
- If it fails, report: standing or seated, which keys were hard to reach or hit, and anything unclear.

### 59. The lobby figures and emotes (2 min, new in 0.8.0)

- [ ] Create a dance room and, from a second device (another headset or a computer), join it with the code. Look at the lobby page on both; press the emote button a few times.
- Pass: each member is shown as a figure in their own look with a preset name; the code and the host are clear; emotes show beside a name for a few seconds and then go; nothing moves or flashes.
- If it fails, report: whether the figures and names were readable, and what was confusing.

### 60. A room song and the scoreboard (3 min, new in 0.8.0)

- [ ] As host choose a song you have beaten and each twist in turn (fast arrows, mirror, the steady dim) and start it. Dance one song with the second device dancing too.
- Pass: the song starts on both at about the same time; the room scoreboard hangs to the left of the battle's own board, turned towards you, and is readable without turning your head far; it changes calmly (not more than every couple of seconds); the arrows in each twist are easy to read; the results show medals; the city's name labels are gone during the song.
- If it fails, report: the scoreboard's place and readability, standing and seated, which twist was hard, the frame time with `?debug=1`, and any stutter.

### 61. A room with a 2D player (3 min, new in 0.8.0)

- [ ] Have a 2D player join the same room code from the 2D game (https://okaynowhat.github.io/Blocktown-Groove/), and dance together.
- Pass: the 2D player appears in the lobby and on the scoreboard with the right look and name; scores both ways match; medals and the rematch work.
- If it fails, report: what did not appear on which side.

### 62. Go offline in two presses (1 min, new in 0.8.0)

- [ ] While in a room, open the menu from the wrist and press "Go offline".
- Pass: that is two presses in all; the room is left, the page says online play is off and nothing is sent, and the second device stops hearing from you (a member not heard from for 40 seconds leaves its list).
- If it fails, report: how many presses it took, and whether anything stayed connected.

### 63. A leaderboard (1.5 min, new in 0.8.0)

- [ ] Online, Leaderboards. Look at a song's rows, turn to another song, and press "Send my best score".
- Pass: rows show a preset name and a score each, up to eight; the page says when there are none; sending says it was sent.
- If it fails, report: how long rows took to appear and what was unclear.

### 64. Sharing a build, visiting it, and coming back (3 min, new in 0.8.0)

- [ ] Place a few blocks. Online, "Share my build" and read the code. From the second device, visit that code. Read the question page, press "Go back" once, then do it again and press the visit button. Look round, then go home with the Online page's leave button.
- Pass: the question page shows who shared it, in their look, with "Go back" highlighted; the visit shows the blocks (a look-only tour); you can come back to your own district; nothing was built or earned during the visit.
- If it fails, report: whether the question page was clear, what the build looked like, and how coming back worked.

### 65. Text sizes 120 and 140 percent (2 min, new in 0.9.0)

- [ ] Menu, Settings, "More settings", Seeing and hearing: set the text size to 120, then 140 percent. Open the menu, the node, a talk panel, the wardrobe and the guide.
- Pass: every panel is larger and still fits its text, nothing is cut off or overlaps, and every button can still be hit with the ray.
- If it fails, report: the size, which panel, and what was cut off or hard to press.

### 66. Calm mode (2 min, new in 0.9.0)

- [ ] Switch calm mode on (Calm page). Dance a rival from districts five to ten (for example Flicker Finn), then walk round Volcano Valley or Coral Deep. Switch it off again.
- Pass: with it on, no twist (the arrows move straight to the pads), no drifting embers or bubbles, teleport and the vignette are on; switching it off brings the twist back and leaves teleport and the vignette as they were.
- If it fails, report: what stayed on or what did not come back.

### 67. Captions in a battle (1.5 min, new in 0.9.0)

- [ ] Switch captions on (Seeing and hearing). Dance a song, finish it, and in the city collect some coins.
- Pass: a short line such as "Sound: it starts" shows for a couple of seconds to the right of the score board, never over the lanes or pads; hits and misses have no caption; in the city the captions are below your eyes and calm.
- If it fails, report: where the caption was, whether it ever covered an arrow, and whether it moved or flashed.

### 68. High-contrast arrows in every sky (3 min, new in 0.9.0)

- [ ] Switch high-contrast arrows on. Dance one song in Downtown, Neon Night (dark), Cloud Harbour (bright) and Desert Circuit.
- Pass: the arrows are white and easy to see against each sky, and you can tell the lanes apart by the arrow's direction.
- If it fails, report: which sky, and which arrows were hard to see.

### 69. One-handed play (3 min, new in 0.9.0)

- [ ] Switch one-handed play on (Body and hands) and put the other controller down. Turn and teleport with the main stick, press the stick to show and hide the wrist panel, place and break a block, talk to someone, carry a delivery, and dance a song with a double arrow.
- Pass: everything above works with one controller; the floating panel appears in front of you and is easy to read; a carried thing rides in the main hand; touching either pad of a double arrow counts both.
- If it fails, report: what needed the other hand, and whether the floating panel was in the way.

### 70. Left-handed mirroring (3 min, new in 0.9.0)

- [ ] Set the main hand to left. Use the keypad (Menu, Online, "Dance room: join with a code"; this needs online play switched on with a grown-up, so skip it if it is off), roll the hut's die, and take the node key from its hook.
- Pass: the layout is the mirror of the right-handed one; the keypad's keys, the die and the key hook are all easy to reach with the left hand.
- If it fails, report: which one was hard to reach, and from which side.

### 71. Seated lift at 30 and 60 cm (3 min, new in 0.9.0)

- [ ] Sit on a chair and set the lift to 30, then 60 cm (outside a battle). With a child of 130 to 145 cm if you can, reach the dance pads, the die, the key hook, the GO plate and the academy table.
- Pass: each is within easy reach at the lift that fits the person; none needs leaning or stretching.
- If it fails, report: the person's height, the chair height, the lift, and what was out of reach.

### 72. Lower detail on a Quest 2 (5 min, new in 0.9.0)

- [ ] Add `?debug=1` to the address. Watch the frame time on the wrist panel with lower detail off, then on (the smaller frame applies from the next headset session: leave VR and enter again). Do it in Downtown, in the Coral Deep event, in a full room's song and in a battle.
- Pass: the frame time is at or near 13.9 ms (72 Hz) at least with lower detail on, and the world still looks acceptable at the 0.8 frame size, with a nearer fog and fewer far people.
- If it fails, report: the frame times in each place with it off and on, and whether the picture was too soft or the fog too near. Say whether lower detail should be the default on Quest 2.

### 73. Hand tracking: pinching and false presses (3 min, new in 0.9.0)

- [ ] Switch hand tracking on (Body and hands, experimental), put the controllers down, and enter VR. Point and pinch at a menu button, then dance a song with your fingertips and watch for presses you did not mean.
- Pass: a pinch presses once and a release ends it; no presses happen while you dance or move your hands about.
- If it fails, report: how often a pinch was missed or doubled, and any false presses.

### 74. Hand tracking: palm, fingertips and teleport (3 min, new in 0.9.0)

- [ ] Turn one palm up towards you for the wrist panel; use the index fingertip on the dance pads, the die and the GO plate; aim a teleport with the other hand's pinch and let go.
- Pass: the panel shows at a comfortable palm angle and hides again; the fingertip touches pads and plates; the teleport fades as always and a lost hand cancels the aim.
- If it fails, report: the angle that worked, and what was hard to touch.

### 75. Hand tracking: hands leaving view, and the setting off (2 min, new in 0.9.0)

- [ ] With hand tracking on, take both hands out of view for two seconds. Then switch it off, put the controllers down and look at the panel that appears.
- Pass: the game pauses after about a second (not in the middle of a teleport or with a menu open); with the setting off, hands are not used and the "pick up your controllers" panel says where the setting is.
- If it fails, report: what happened when the hands left view, and what the panel said.
- [ ] Also, one-handed with only the main hand tracked, in a battle: hold the palm towards your face, still, just below your eyes, for one second.
- Pass (new, thresholds untested): the menu opens and the game pauses once, and does not fire again until the palm turns away; it never opens during normal dancing.
- If it fails, report: whether it opened by accident while dancing, or never opened.

### Before unlocking VR driving (a separate protocol, not part of the 75 steps)

Do not do this as part of the checklist above. Driving in the headset is locked in 0.6.0 (`VR_DRIVING` is false), so it cannot be tried until someone builds a copy with the constant set to true for this test. It is run once, by an adult, to decide whether the constant may ever be set to true in a release.

Rules for the session: a grown-up stays beside the player the whole time; the player sits on a stable chair without wheels and with a clear space round it; the first drives are by an adult; stop at the first sign of discomfort (dizziness, nausea, sweating, headache, or "I feel odd") and do not go on to the next item; short sessions, with a rest between them.

- [ ] U1. Sit gate, adult standing then sitting: stand beside a car, press Drive, then sit on the chair. Pass: the dashboard says "Now sit down on a chair." and the car does not move until you are seated; once the eye is about 0.25 m lower for half a second you can drive. Report: how long it took and whether it opened too early or not at all.
- [ ] U2. Sit gate, a child of about 143 cm on an ordinary chair (the 0.25 m drop may be borderline). Pass: the gate opens when they sit normally. Report: the child's height, the chair height, and whether it needed an exaggerated sit.
- [ ] U3. Not sitting: press Drive and stay standing for a minute; then press Drive while sitting; then press it in the middle of a jump or hop. Pass: the car never moves while standing; sitting at the press gets "Stand up, then press Drive."; a jump gets "Stand still, then press Drive.". Report which message came and whether the awkward refusal after sitting down or a hop (up to 10 s) was confusing.
- [ ] U4. Squat or bend: press Drive standing, then squat, or bend deeply at the waist, for a second. Expected result today: this counts as sitting (eye height cannot see a chair). Record it, and whether the player can then be moved by the car while not sitting.
- [ ] U5. Standing up: while driving, stand up. Pass: you are taken out of the car in the dark with the message "To drive again: stand beside the car, press Drive, then sit." and nothing moves in a lit view.
- [ ] U6. Headset off and a handover: while driving, take the headset off (the car must stop under the pause and the player is taken out in the dark). Then, with no pause (for example the headset slipped down and was handed on without taking it off), see whether a different, shorter person could be driven. Expected today: a handover with no pause is not detectable. Record exactly what happened.
- [ ] U7. A player who cannot stand: confirm they cannot start a drive in the headset (Drive needs a standing eye). Record whether a grown-up-confirmed override is wanted (see the owner questions in [ROADMAP.md](ROADMAP.md)).
- [ ] U8. Comfort: with the cockpit frame, the 3 m/s limit, the 0.4 s ramps, the step turns and the fades, drive for 3 minutes with a rating after each minute (0 fine to 10 unwell), then an 8 minute session for the break suggestion. Pass: nobody rates above 2, and nobody needs to stop. Report: the ratings, which part bothered them, and the frame time from `?debug=1`.
- [ ] U9. Every stop in the dark: open the menu while moving, get out while moving, drive into a wall, leave the break suggestion unanswered. Pass: each stop is in black, the view always comes back, nothing is seen to jump in a lit view. Report anything lit that moved.

If any item fails, `VR_DRIVING` stays false. Write the result into the changelog and the roadmap either way.

### Report

Send back: the headset model, the Browser version, the player's age group and height, then for each step PASS or FAIL with one or two sentences. Say plainly if anyone felt unwell and at which step. Photos or short recordings of the wrist panel, the settings page and the battle are especially useful. Not covered by this checklist: the boss fight and the crown moment, the chest's give-up and Cody's other tricks (they need the whole story first), the 20 minute break reminder, two tabs open at once, and long sessions.

| Step | Result | Notes |
|---|---|---|
| 1 Open the address | | |
| 2 Enter VR | | |
| 3 Teleport | | |
| 4 Snap turn | | |
| 5 Build and break | | |
| 6 Wrist panel | | |
| 7 Panels, menu, settings | | |
| 8 Smooth walking | | |
| 9 Seated mode | | |
| 10 Main hand | | |
| 11 Pads and a full battle | | |
| 12 Continue and the node | | |
| 13 Lean into a wall | | |
| 14 One controller, none | | |
| 15 Headset off | | |
| 16 Frame rate | | |
| 17 Saving | | |
| 18 Estonian | | |
| 19 DJ Zone's event | | |
| 20 A delivery | | |
| 21 Wardrobe and mirror | | |
| 22 Second player and creator | | |
| 23 Hut and die | | |
| 24 Chest and picture tiles | | |
| 25 Node key and vault | | |
| 26 Panel when close | | |
| 27 Kiosk and stamps | | |
| 28 Cody | | |
| 29 Board size and place | | |
| 30 Sharpness and page-turn hitch | | |
| 31 GO plate and table | | |
| 32 A lesson timed | | |
| 33 Estonian pages | | |
| 34 Leaving a lesson | | |
| 35 Fade and Sailing panel | | |
| 36 Guide panel height | | |
| 37 Shell hunt | | |
| 38 Lantern run | | |
| 39 Payment rush | | |
| 40 Hills speed-up | | |
| 41 Frost battle: snow and frame rate | | |
| 42 Parked cars stand still | | |
| 43 Guide pages | | |
| 44 Neon Night: dark sky, dimming | | |
| 45 Cloud Harbour: sway | | |
| 46 Desert Circuit: sand band | | |
| 47 Volcano Valley: tint, embers | | |
| 48 Coral Deep: bubbles | | |
| 49 Star Station: spin | | |
| 50 Sign rush | | |
| 51 Block relay | | |
| 52 Flag rally on foot | | |
| 53 Six confirmations | | |
| 54 Backup dive and frame rate | | |
| 55 Block fill: numbers from behind | | |
| 56 Embers and bubbles under the menu | | |
| 57 Notice and switching on | | |
| 58 The keypad | | |
| 59 Lobby figures and emotes | | |
| 60 A room song and the scoreboard | | |
| 61 A room with a 2D player | | |
| 62 Go offline in two presses | | |
| 63 A leaderboard | | |
| 64 Share a build, visit, come back | | |
| 65 Text sizes | | |
| 66 Calm mode | | |
| 67 Captions | | |
| 68 High-contrast arrows | | |
| 69 One-handed play | | |
| 70 Left-handed mirroring | | |
| 71 Seated lift | | |
| 72 Lower detail on Quest 2 | | |
| 73 Hands: pinch and false presses | | |
| 74 Hands: palm, fingertips, teleport | | |
| 75 Hands: leaving view, setting off | | |
