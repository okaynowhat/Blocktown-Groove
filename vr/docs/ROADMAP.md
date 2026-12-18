# Roadmap

A phased plan from Blocktown Groove VR 0.9.0 to parity with the 2D game. It is a plan, not a promise: no dates, and the sizes are rough guesses. Phases can change after the first real headset test, which has not happened yet. The order of the numbers is not the order of the work: 0.2.0 to 0.8.0 were built and released before 0.1.1, so 0.1.1 (device hardening) is still open and now has more to test.

Where things stand: 0.9.0 "Hand tracking, accessibility and performance" (2026-12-18, alpha) is built and released, on top of 0.8.0 "Online" (2026-12-17), 0.7.0 "Districts five to ten" (2026-12-17), 0.6.0 "Vehicles (experimental, computer only)" (2026-12-16), 0.5.0 "Districts two to four" (2026-12-16), 0.4.0 "Block Academy" (2026-12-15), 0.3.0 "Downtown places" (2026-12-15) and 0.2.0 "Downtown complete" (2026-12-14). Between them they have all ten of the 2D game's districts (Downtown, Sunset Shore, Frosty Harbour, Lightning Hills, Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep and Star Station, reached by Captain Coral's guide with a fade, each with three rivals, a boss, a song, an event on foot and a delivery job), Downtown's six places and the Block Academy: DJ Zone's Shrinking Dance Floor, pizza deliveries on foot with the fee choice, Stylist Sky's wardrobe and shop with a look creator and an Academy tab, Freeplay, three players per browser, the crown moment, the miner's hut, the buried chest, the two-key vault, the Lightning kiosk, the notice board, Copycat Cody, Professor Block's six courses of seven lessons with eight mini-games, block building, the player's node, saving (format 6, with conversion of 0.1.0 to 0.6.0 saves), English and Estonian. It has been tested only in headless desktop Chromium and in the IWER emulator (an emulated Quest 3). It has never run on a real Meta Quest, and 0.1.1 (the device test) is still open. The 2D game has ten districts and 40 songs; VR has all ten districts and their ten district songs; the 2D game also has cars, companions, quests, seasons and optional online play over Nostr, and of those only cars are in VR, as an experimental option that is off by default and works on a computer screen only; companions, quests, seasons, online play and districts five to ten are not in VR yet. See [DESIGN.md](DESIGN.md) section 11 for what 0.5.0 leaves out and why.

## Principles for every release

These carry over from the 2D game's roadmap and from the VR comfort rules.

- **Comfort rules are binding** (DESIGN.md section 2). A feature that cannot meet them does not ship in that form.
- **Honest about devices.** Nothing is described as working on a headset until someone has tried it on one. Every release notes what was and was not tested on a device.
- **Safe for children.** No free text, no typed names, no adverts, no trackers, no purchases, no pressure mechanics. No network access until the online phase, and then only as the 2D game does it.
- **Both languages.** Every new string ships in English and Estonian (the tests enforce it).
- **Same rules as 2D.** Where the 2D game defines a rule, a map, a chart or a message format, the VR app reuses it and a parity test compares the two.
- **Release checklist.** `npm run check` and `npm run e2e` pass, the relevant steps of the device checklist in [TESTING.md](TESTING.md) are done on a headset, the changelog has an entry, `vr/VERSION`, `vr/package.json` and `vr/CHANGELOG.md` agree.

## Overview

| Version | Goal | Scope | Done when | Main risk | Size |
|---|---|---|---|---|---|
| 0.1.1 | Device hardening | The first real Quest session and what it finds: pad height and reach, panel readability, haptics, audio delay, the wrist panel, the headset coming off. Replace the generous test budgets with ones set from device readings. Fix the open items below. | The device checklist passes on a Quest 2 and, if available, a newer headset; 72 fps holds at the start, in a street and in a battle; the numbers are written into the docs | Nobody has a headset to test on; results differ between headsets and between children and adults | Small |
| 0.2.0 (built and released 2026-12-14, not tested on a headset) | Downtown complete | Twirl Tina, Tiptoe Tony and the boss The Groovemaster; DJ Zone's event; deliveries on foot with Pizza Pat and the fee choice; the wardrobe and shop with Stylist Sky; three players; Freeplay; the crown moment | A new player can play Downtown's whole story in VR and on a screen; the save round trips and converts 0.1.0 saves; the Downtown data matches the 2D game in parity tests. Met in the emulator and by the automatic tests (582 unit tests, 133 e2e checks) | Scope, and the `Game` class growing too large (it is now a coordinator of about 640 lines with one module per feature) | Large (done) |
| 0.3.0 (built and released 2026-12-15, not tested on a headset) | Downtown places | Miner's hut, buried chest with four secret words, two-key vault, Lightning kiosk, notice board, Copycat Cody, each as a hands-on toy | Each place can be finished with controllers only, with its rules replayed step by step against the 2D rules. Met in the emulator and by the automatic tests (738 unit tests, 229 e2e checks, 76 scripted place steps) | Giving the four secret words without typing; rules copied rather than shared (both handled: picture tiles, and one scripted replay against the 2D code) | Medium (done) |
| 0.4.0 (built and released 2026-12-15, not tested on a headset) | Block Academy in VR | Six courses, 42 lessons, eight mini-games, rewards and pieces; built as a world-fixed board beside Professor Block with a GO plate, not as rooms | Every lesson and mini-game can be completed, seated or standing, in both languages. Met in the emulator and by the automatic tests (1,922 unit tests, 281 e2e checks, 411 scripted academy steps replayed against the 2D code, 968 panels laid out with real fonts). How long a lesson takes a child was estimated, not measured | A lot of content to read in a headset; reading fatigue | Large (done) |
| 0.5.0 (built and released 2026-12-16, not tested on a headset) | Districts two to four with travel | Sunset Shore, Frosty Harbour, Lightning Hills, travel by Captain Coral's guide (a fade, never a ride) and tours of districts not yet open, their rivals, bosses, songs, events on foot and deliveries, the node carried between districts, save format 5 | A player can travel to and play each of the three districts and the save remembers progress in each. Met in the emulator and by the automatic tests (2,165 unit tests, 384 e2e checks, ten round trips with no growth in what the renderer holds) | One generator, palette and song per district (done); weather and slippery movement against comfort (handled: ice is only a look, snow is calm, the speed-up is eased). Still open: the heaviest scene, a Frosty Harbour battle, is 56 of the 60 draw calls the tests allow, in software rendering | Large (done) |
| 0.6.0 (built and released 2026-12-16 as computer only, not tested on a headset) | Vehicles, with their own comfort design | The 2D game's parked cars driven slowly with a cockpit frame, step turns, eased stops and every stop in the dark, off by default, on a computer screen only; in the headset the code is built but locked (`VR_DRIVING` false), the cars are scenery with a note | Met for computers by the automatic tests. Headset driving is not done: it moved to a gated item (below) that needs an observed headset test | Motion sickness; five review rounds each found a way to drive while standing, so the sit gate is not trusted until it is seen on people | Medium (computer part done) |
| Gated: VR driving | Unlock driving in the headset | Set `VR_DRIVING` to true in a release | The "Before unlocking VR driving" protocol in [TESTING.md](TESTING.md) passes with a grown-up present, on a Quest 2 and a newer headset, with nobody above 2 on the comfort rating | Everything in the list of accepted residuals in [DESIGN.md](DESIGN.md) section 9; real children on real chairs | Small to code, long to test |
| 0.7.0 (built and released 2026-12-17, not tested on a headset) | Districts five to ten | Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep, Star Station: maps, rivals, bosses, songs, events on foot, deliveries, pieces, crown pages, guide cards (paged), tours, travel, the node, a calm version of each 2D battle twist, save format 6 | All ten districts playable and each checked against the comfort rules. Met in the emulator and by the automatic tests (2,628 unit tests and 584 end-to-end checks). Not met on a headset | Flashing lights, dark scenes, bubbles and spinning arrows need a real-headset comfort review; the event time factors are distance maths only | Very large (done) |
| 0.8.0 (built and released 2026-12-17, not tested on a headset or on the public relays) | Online play | The 2D game's own messages, so scores and rooms are shared; off by default, per player, switched on by a grown-up; dance rooms by code, leaderboards, build sharing and visiting; going offline in two presses. Reactions, the district vote, challenge codes and deletion requests are not built | A score and a room work both ways between VR and 2D against a local test relay with online off by default. Met against a relay on 127.0.0.1 by the automatic tests (3,064 unit tests and 653 end-to-end checks); two independent reviews, the second's fixes checked only by tests | Breaking the "no network" promise (handled: one gate, a policy naming three relays); strangers' codes; the real public relays and a headset are untried | Large (done) |
| 0.9.0 (built and released 2026-12-18, not tested on a headset) | Hand tracking, accessibility, performance | Four pages of settings (calm mode, text size, captions, high-contrast arrows, volume, one-handed play, seated lift, lower detail); experimental hand tracking, off by default; 12 fewer VR draw calls in every battle and tighter budgets | Met in the emulator and by the automatic tests (3,191 unit tests and 720 end-to-end checks); one independent review (nothing critical, 2 high, 8 medium and 8 low findings, all fixed with tests), and a second (16 of 18 fixes confirmed, nothing critical or high, 2 medium placement problems and several low, all fixed with tests; those last fixes checked by tests and a full clean test run, not a third review). Not met on a headset: the real frame rate and hand tracking were never tried | Hand tracking latency, jitter and false presses against the 0.08 s window (untested); the frame rate on a Quest 2 is unknown | Medium (done) |
| 1.0.0 | Stable | A full device test pass; the save format frozen as the 2D game did at its release candidate | The whole device checklist passes on a Quest 2 and a newer headset with no open comfort failures | Hardware and browser changes; the device matrix | Small, but the test is long |

## Notes per phase

### 0.1.1: device hardening

The first headset session answers the questions this app cannot answer from a desktop. Expect to change numbers, not features. What still needs a real headset, all named in the code or docs as unverified (the device checklist in [TESTING.md](TESTING.md) has 42 steps for them, and a separate protocol for unlocking VR driving):

- Pad height and reach (`VR_PADS` in `vr/src/game/padLayout.ts`). Reach is computed from assumed body sizes for a 140 cm child (eye 1.30 m, shoulder 0.15 m below it, arm 0.5 m), not measured. Check children and adults, standing and seated.
- Panel readability. Panel text is sized to at least 0.9 degrees of letter height at its reading distance, slightly under the usual guidance of about 1 degree; the smallest measured is 0.90 degrees (the name labels). Check the wrist panel above all (2600 pixels per metre, read from 0.45 m), then the menu pages, the node panel, the talk panels, the wardrobe, the event board and the pizza lid.
- The wrist panel's position on the grip (`attachWrist` in `vr/src/app/huds.ts`), and whether the pizza box held in the same off hand (0.12 m in front of the grip, the wrist panel 0.1 m behind it) gets in its way.
- The 0.5.0 choices: how the fade, the 1.4 s dark hold and the "Sailing" panel feel; the guide panel (1.7 m by 1.8 m, its bottom row about 28 degrees below the eye at its farthest placement and lower when you stand close); the three events at a real walking pace and seated (3.5, 3 and 4.6 times the 2D time, computed for 1.5 m/s); the Lightning Hills speed-up eased over about 0.3 s; Frosty Harbour's drifting snow; and frame rate in the heaviest new scene, a Frosty Harbour battle. Steps 35 to 41 of the checklist.
- The 0.4.0 Block Academy choices: the board's size and distance (1.7 m by 1.5 m at 1.75 m, 0.1 m below the eye), its sharpness at 0.75 texture scale, a frame hitch when a page is turned (about 2.8 MB uploaded each time), the GO plate's and table's reach standing and seated (computed for an assumed 140 cm child), whether the plate ever presses itself, the table's height when seated, how long a lesson really takes a child (the estimate is 46 to 79 seconds of reading in English, 36 to 68 in Estonian), and how Estonian pages read.
- The 0.3.0 hands-on choices: the die's height and the 0.3 m touch distance, the node key's hook (0.95 m up, 0.85 m to the spawn side of the node, 0.25 m grab distance) and carrying it in the off hand beside the wrist panel, how readable the chest's picture tiles and the notice board's stamps are, where a place panel stands against a prop, and how Cody feels at his corner. Reach for these is computed for an assumed 140 cm child, not measured.
- The 0.2.0 comfort choices, which are numbers picked from reading the code and the 2D game: the event's 1 m margin and 3 s grace, how far the dancers keep away (1.2 m), how the countdown board jumps (70 degrees, 1.5 m and 4 m), the delivery time (twice the 2D time), the node panel's and wardrobe panel's tilt, and the mirror.
- Haptics: the code uses `gamepad.hapticActuators[0].pulse`. If a Quest does not offer it, try the newer `vibrationActuator`.
- Audio delay: the code subtracts the browser's reported output latency. If hits feel early or late, add a measured offset or a setting.
- Foveated rendering is set to its maximum (`vr/src/xr/session.ts`); check the edges look acceptable, or lower it.
- A refresh rate: the code does not ask for one.
- The real Quest Browser's behaviour when the headset comes off, the Meta button is pressed, controllers are put down or one is off, and when the head goes into a wall (the logic is tested in the emulator only).
- Replace the generous budgets in `BUDGET` (`vr/test/e2e/run.mjs`) with limits set from real device readings.

Open items, true today (the first four were reported by the developer; the rest were found while writing the 0.2.0 documents):

- Nothing tells a VR player to turn round if the battle has to face away from where they look (`findBattleSpot` may pick another direction; in VR the head is not turned).
- The two-tab conflict warning is only a toast. Consider a clearer, lasting notice.
- Panel text minimum is 0.9 degrees of letter height, slightly under the usual 1 degree guidance. Raise it if the device test finds text hard to read.
- Pad reach is computed from assumed body sizes for a 140 cm child, not measured on real people.
- Foreman Flo's straw hat (a Sunset Shore piece) is not modelled, so she wears nothing.
- The mirror stands 1.4 m east and 0.7 m south of Stylist Sky and may stand partly in front of her.
- On a very narrow desktop window the mirror beside the look creator may fall off the screen (it is placed 3.2 m ahead and 3.4 m to the right of the head).
- The Estonian word "edu" (progress) in the delete-player warning is still to be reviewed with a native speaker.
- Digger Dee's straw hat (a Sunset Shore piece) is not modelled, so she wears nothing, like Foreman Flo.
- The chest's give-up confirmation and the opened chest were checked in screenshots in English only.
- A place panel beside the player at close range, up to 120 degrees to the side, may need a head turn to see.
- The feature modules in `vr/src/app` (including the academy's) are covered by the end-to-end checks but not by unit tests of their own.
- The reading load is an estimate (100 words a minute for a child of 10 to 11, excluding mini-games and notes for grown-ups), not a measurement.
- Professor Block stands in Downtown, Frosty Harbour and Lightning Hills (not Sunset Shore, as in 2D) and every one opens the same academy; decide whether that stays when more districts come.
- The Estonian of VR's own strings added in 0.5.0 (the Sailing panel, the node carrying, the events' goal lines, the tour lines) is the author's own translation and has not been read by a native speaker.
- One end-to-end check, the notice board one ("a real stamp is not the fake, and a new board comes"), failed intermittently in an earlier release and has not recurred. Its cause is not known.
- The 0.5.0 guide panel is tall; check its bottom row on a headset (step 36).
- The name labels are exactly at the 0.9 degree limit.
- Each district's rivals dance to that district's song (as in 2D); the other six districts' songs are in the music code and tested step for step but no battle uses them yet.

Process items for the same release that remain open: run the unit tests and build on pull requests, and add an e2e job to CI (the e2e budgets are enforced only when someone runs `npm run e2e`).

### 0.2.0: Downtown complete (built, released 2026-12-14)

Built as planned, and not tested on a headset. What it added: Twirl Tina, Tiptoe Tony and The Groovemaster with the 2D game's settings and rewards; the crown moment; Freeplay with best scores and grades; DJ Zone's event with VR comfort changes (the ring moves, never the player; 1 m margin; 3 s grace; dancers keep 1.2 m away; a board that jumps rather than animates); deliveries on foot with the fee choice and twice the 2D time; the wardrobe, shop, mirror and look creator; three players per browser; save format 2 with conversion of 0.1.0 saves; the game's code split into a coordinator, a state machine and one module per feature. The 2D game's music step function, including melodies, is ported and checked, though no extra song is used yet. The full list is in [CHANGELOG.md](../CHANGELOG.md).

What was learnt for later phases: the game now has an activity concept (`vr/src/app/modes.ts`) that places and deliveries can reuse; characters are data (`vr/src/game/rivals.ts`) so new districts add data rather than code; the parity snapshot (`vr/test/fixtures/downtown-parity.json`) and `scripts/make-parity-fixture.mjs` are the way to copy more 2D rules and test them.

### 0.3.0: Downtown places (built, released 2026-12-15)

Built as planned, and not tested on a headset. What it added: the six places as hands-on toys with their rules replayed step by step against the 2D code (`vr/test/placeScenarios.mjs`, 76 steps); the chest's four words as picture tiles picked by ray, stored on the device so any player who knows them can dig it up; the node's key on a hook at the node, carried in the off hand to the vault; the hut's big die touched by hand; place panels that stand beside the player in plain view even when pressed against a prop; a minimum button size of 3 degrees on every panel; save format 3; and daily limits that a clock set back cannot reset. The full list is in [CHANGELOG.md](../CHANGELOG.md).

What was learnt for later phases: places are characters and props in `vr/src/app/cast.ts` and `vr/src/world/placeProps.ts` with their panels in `vr/src/app/placePanels.ts`, so new districts add data and a panel painter, not a new system; the scripted-replay approach (`places2d()` in `vr/test/parity2d.mjs` plus a committed outcome list) is the way to copy more 2D rules; draw calls rose (the heaviest VR scene is now a delivery at 48 calls against a limit of 60), so name labels and far figures are hidden beyond 15 m and 40 m, and a new district will need the same care.

### 0.4.0: Block Academy in VR (built, released 2026-12-15)

Built, and not tested on a headset. What it added: all six courses and 42 lessons with the 2D game's text (generated from `play.html`, 519 strings per language), the eight mini-games with the 2D numbers, the unlock order, 15 coins for each lesson passed the first time, and a piece and a title for each finished course (all six pieces drawn on the VR figure and shown on a new Academy tab in the wardrobe); a world-fixed 1.7 m by 1.5 m board beside Professor Block, placed once and re-placed only after a 0.6 m move; a small table with a round GO plate in VR; a new `lesson` activity in the mode machine; and save format 4. The rules and the 2D sounds were replayed step by step (411 scripted steps) against the 2D code. The full list is in [CHANGELOG.md](../CHANGELOG.md).

Two things differ from the plan above. The plan said "lessons as rooms to walk into"; the build is an open-air classroom with one board, which keeps the city alive and needs no new space. And the plan said to measure how long a lesson takes in VR before building the rest; that was not possible without a headset, so a reading-load estimate replaced it (4,118 words in English, about 41 minutes for all six courses at 100 words a minute, 46 to 79 seconds of reading per lesson; Estonian 3,515 words, about 35 minutes; the table is in [DESIGN.md](DESIGN.md) section 9). Measuring a real lesson with a child is now part of 0.1.1 (step 32 of the device checklist).

What was learnt for later phases: a lesson is an activity like a place, so new learning content can reuse it; the page painters are pure functions, so every page is laid out and checked with real fonts in both languages (968 panels); a large board uploads a large texture (about 2.8 MB a page turn at 0.75 scale), which is why it is a device test item; and the generated-strings approach (`vr/scripts/make-academy-strings.mjs`) is the way to bring more 2D text across without retyping.

### 0.5.0: districts two to four (built, released 2026-12-16)

Built, and not tested on a headset. What it added: Sunset Shore, Frosty Harbour and Lightning Hills, each ported from its 2D generator and covered by the parity fixture, each opening with the previous district's crown, with three rivals, a boss, its song, an event played on foot (a shell hunt, a lantern run, a payment rush, with 3.5, 3 and 4.6 times the 2D time) and a delivery job (Hills at 2.6 times the 2D time); travel by Captain Coral's guide as a fade to black with a calm "Sailing" panel, arriving at the landing facing a clear way; tours of districts that are not open (no battles, events, building or jobs, never saved); the node carried and put down in any open district; the places by the 2D rule (all six in Downtown, none at the Shore, Copycat Cody in Frosty Harbour and Lightning Hills); a wardrobe tab for each district; and save format 5 with a migration from format 4. The full list, with the deviations from 2D, is in [CHANGELOG.md](../CHANGELOG.md).

How the comfort concerns were met: nothing moves the player on ice, nothing flashes in the snow (a few flakes drift beside the track), the speed-up is eased over about 0.3 s, travel is a fade and not a ride, and no input does anything during a trip.

What was learnt for later phases: districts are data (`vr/src/game/districts.ts`), so a new district adds an entry, a generator, characters, pieces, an event and generated strings, and the save reads its keys from the same list; one district's meshes exist at a time and are disposed on travel (ten round trips leave no growth), so district count does not grow the scene; the district swap took 7 to 22 ms in the emulator and sending textures while dark moved the rest out of view; the heaviest scene is now a Frosty Harbour battle at 56 of the 60 draw calls the tests allow, so the next districts need the same care, and the bundle is 891 KiB (840 KiB in 0.4.0). The full end-to-end run now takes about 30 minutes; `E2E_ONLY=districts` and `E2E_PART=` run parts.

Not done, on purpose: cars, the build race and car tag (so Marshal Max and Foreman Flo still say their activities come later), companions, quests and seasons.

### 0.6.0: vehicles (released 2026-12-16 as computer only; VR driving is gated)

Built, and not tested on a headset. What it added: driving of the 2D game's parked cars, off by default and switched on per player in Settings, on a computer screen only; a slow, comfort-first motion model (3 m/s, 0.4 s ramps, eased stops, step turns at walking pace, no roll, pitch or bob); every stop and exit in the dark through one dark queue that owns the fade, with a watchdog; and, kept in the tree and unit tested but locked, the headset version with a cockpit frame, an observed sit gate and stand-up detection. In the headset the parked cars are scenery with the note "Driving in the headset is not ready yet. You can drive on a computer.". The full list is in [CHANGELOG.md](../CHANGELOG.md).

Why the headset part is locked: five independent review rounds each found a way to drive while standing (the posture button pressed while standing, the seated setting while standing, a headset handed to a shorter person under the pause page, Drive pressed mid-jump). Eye height alone cannot prove a chair, and nothing has run on a real headset. The owner had asked for an opt-in, off-by-default experimental build before device testing; that is what shipped, for computers. The rule stands: headset driving ships as a supported feature only if device testing shows it is comfortable.

What remains (the gated item): run the "Before unlocking VR driving" protocol in [TESTING.md](TESTING.md) with a grown-up present, and re-check what the review left open: a handover with no pause cannot be detected; a squat or deep bend counts as sitting; a player who cannot stand cannot use headset driving; a 0.25 m drop may be borderline for a 143 cm child on a normal chair; the "Stand up, then press Drive." refusal is awkward for up to 10 s after a jump; and there is no end-to-end check of the pause exit while the lock is on. Only then may `VR_DRIVING` become true. If the result is not good, cars stay computer-only, and later phases do not wait for it.

Not done, on purpose: car tag and the flag rally by car.

### 0.7.0: districts five to ten (built, released 2026-12-16)

Built, and not tested on a headset. What it added: Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep and Star Station, each ported from its 2D generator (tile for tile, in the parity fixture), with three rivals and a boss, their songs and rewards, an event on foot (the sign rush, the block relay, the flag rally on foot, the six confirmations in order, the backup dive in order, the block fill) with VR time factors, a delivery job, five outfit pieces, a crown and its page, a paged guide (four cards a page), tours while locked, the node carried, their own placed blocks, Copycat Cody (not at the Shore) and Professor Block where 2D has him. Each 2D battle twist is kept in a calm form: no flashing, nothing between the eye and the pads, every arrow arrives on its pad. Save format 6. The full list is in [CHANGELOG.md](../CHANGELOG.md).

An independent review found one High (event numbers readable from one side only, which could have stalled the story at Star Station), two Medium (the sand band and bubbles in front of the pads, mainly on a computer; world effects moving under menus) and several Low findings; all were fixed with tests. A second review of the fixes found two more Medium (oversized bubbles in the lead-in of Coral Deep battles; word cards at head height) and seven Low, also fixed with tests.

Not built: a setting to turn the twists off (see 0.9.0), car tag, quests and seasons. Marshal Max and Foreman Flo still say their activities come later.

What was learnt for later phases: a district is data plus a generator, characters and strings, so the cost per district was mostly review and comfort work, not code; the heaviest scene measured in the emulator is Coral Deep's event (50 draw calls, 51,080 triangles against limits of 60 and 80,000), so the budget has little room left on a weak GPU and the Quest 2 numbers matter more than before; and the settings page and the guide panel are now full, which is why the next settings need a new layout.

### 0.8.0: online play (built, released 2026-12-17)

Built, and tested only against a relay on the same computer (`127.0.0.1`); never against the real public relays and never on a headset. What it added: online play, off by default and switched on per player only through the notice for grown-ups; dance rooms by a five-digit code (lobby figures, six emotes, the host's song, twist and team goal, a calm scoreboard, medals, rematch), leaderboards per song, builds shared and visited by code (look only, always after a question page naming the maker); the 2D game's own messages, namespace and three default relays, so VR and 2D players meet; every received message treated as hostile (size, shape, range and signature checks, bounded queues, signatures in a Web Worker); a single socket gate and a content security policy naming only the three relays; save format 7 (the online switch and a signing key per player). The full list is in [CHANGELOG.md](../CHANGELOG.md).

Not built: reactions and the district vote (the Online page says "coming later"), challenge codes, requests to delete published messages, a What's new page for this release, and a moving avatar (deliberately: it would send head and hand movement, which the game never sends).

The first independent review found one High (a guest opening the room page mid-song could be reported as finishing the host's next game), six Medium (a leaderboard row hidden by an unsigned forgery, a build search settling on the first relay, large hostile frames parsed before rejection, a solo team-goal coin farm, builds visited without confirmation, wording that suggested codes were private) and eight Low findings; all were fixed with tests. A second independent review confirmed 13 of the 15 first-round fixes and found one new High (after a game, a finished player's message carried the host's next song beside the old score, so with a shorter next song everyone refused it and the player dropped out of the room) plus leftovers; all are fixed with tests. Those second-round fixes were checked by the build agent's tests and a full clean test run, not by a third independent review.

Also this release, outside `vr/`: the 2D game's signature check trusted an `_ok` field arriving with a message (a hostile relay could have skipped the check), fixed in 2D 1.0.0-rc.14. VR was never affected.

Later work on online play, in rough order:
- Reactions and the district vote, as the 2D game has them.
- Per-room throwaway keys, so a player's rooms, scores and builds are not all linked by one long-lived key.
- Limiting build visits to people met in a room, instead of any code a stranger might hold.
- Requests to delete published messages (a kind 5 deletion request), so a room or a build can be taken back.
- Challenge codes.
- A decision on a moving avatar: deliberately not built, because it would send head and hand movement. Revisit only with a design that sends nothing from the body.
- The first run against the real public relays, and the first headset test of the notice, keypad, lobby and scoreboard (steps 57 to 64 of the device checklist in [TESTING.md](TESTING.md)).

### 0.9.0: hand tracking, accessibility and performance (built, released 2026-12-18)

Built, and tested only in the emulator (including its tracked hands); never on a headset. What it added: settings in four pages (Comfort unchanged; Calm; Seeing and hearing; Body and hands); calm mode, text size 100, 120 and 140 percent with the panel layout check at every size, high-contrast arrows (the lanes are told apart by direction, never colour alone), captions for sounds that carry news (never over the lanes), volume in four steps, one-handed play (with one-touch double arrows in VR), a seated lift of 30, 45 or 60 cm, lower detail (a nearer fog, fewer far people and labels, no drifting specks, a 0.8 frame size) with a once-a-session hint that never changes a setting; experimental hand tracking, off by default (pinch, palm-up wrist panel, fingertip touch, pinch teleport, pause when both hands are lost); pads and arrows as two instanced meshes (12 fewer VR draw calls a battle) and tighter budgets. The full list is in [CHANGELOG.md](../CHANGELOG.md). The independent review found nothing critical, 2 high (world panels placed as if normal size at 140 percent text, and a lost tracked hand leaving the wrist panel and carried things frozen in mid-air), 8 medium and 8 low findings; all were fixed with tests. A second review confirmed 16 of 18 fixes and found nothing critical or high; 2 medium placement problems (text up to 20 percent smaller for eyes under 1.30 m at 140 percent, and the wardrobe near a wall) and several low were fixed with tests, checked by tests and a full clean test run, not by a third review.

Not built: hand gestures for smooth movement, an end-to-end check of a delivery with tracked hands, and a VR allocation budget. The real frame rate and everything about hand tracking on a headset are unknown.

What remains before 1.0.0, in rough order:
- The first real headset session (the whole device checklist, now 75 steps) and fixing what it finds, including whether lower detail should be the default on Quest 2 and replacing the emulator budgets with ones set from device readings (0.1.1).
- The decision on unlocking headset driving after its observed protocol (see 0.6.0).
- The first run against the real public relays.
- Reactions and the district vote in rooms, and the later online work listed under 0.8.0.
- Items already listed under 0.1.1 and the owner questions below.

### 1.0.0: stable

The version number means the full checklist has been passed on a real Quest 2 and a newer headset and nothing in the comfort rules is open. At that point the save format and the online message formats are frozen as the 2D game froze its own, with a document like `docs/FORMATS.md`.

## Deliberately not planned

- Voice chat, or any live audio from other people.
- Free text: no typed names, chat or comments, and no on-screen keyboard.
- Purchases of any kind, including paid random rewards or anything for sale inside the game.
- Adverts.
- Trackers and analytics. The app makes no network requests unless a grown-up switches online play on, and then sends only the game messages to the three relays.
- Accounts and sign-in.
- Submission to a headset store, for now. The app is a web page; a store brings review, age ratings, data declarations and a different update path. This can be revisited after 1.0.0 (see the questions below).

## Open questions for the owner

1. Is "Meta Quest is for ages 10 and up. Players aged 10 to 12 need an account set up by a parent." the right statement for your audience and region today? It is in the safety notice; the app does not check or enforce it.
2. Who has a Meta Quest 2 (and a newer headset) for the 0.1.1 test, who will run it, and may children be test players? Parental consent and a stop rule are assumed.
3. Should progress ever be shared between the 2D game and VR (for example through a build code), or stay separate? Today the two saves are separate.
4. When should the app move to its own repository? DEPLOY.md lists exactly what changes. The live parity tests need a copy of `play.html` after the move; the committed snapshot keeps the rest running.
5. Is a headset store a goal after 1.0.0? It changes the plan (review, ratings, data declarations).
6. Which of the 40 songs matter most for VR, and should VR use new songs instead? The synth plays a simple groove; the 2D melody lines are not ported yet.
7. Should deliveries in VR have timers at all, given the "no pressure" principle?
8. Is a desktop (keyboard and mouse) mode a permanent feature or a development aid? It costs effort in every phase.
9. Is a Quest 2 the lowest device you are willing to support, or should Quest 3 and newer be treated as the baseline once measurements are in?
10. Should the release workflow publish 0.x releases as pre-releases (it does today) all the way to 1.0.0?
11. Should the calm snow in Frosty Harbour battles stay as it is (a few flakes drifting beside the track), or should the 2D gust challenge, which hides arrows for a moment, come back in some comfortable form (for example a fade of the arrows' brightness, never a white flash)?
12. Are the time factors right? The events are 3.5, 3 and 4.6 times the 2D time and Lightning Hills' deliveries 2.6 times (the others twice), chosen so every run can be walked at 1.5 m/s. They are computed, not tried by a child on a headset. Should they be shorter once someone has played, or should the timers be dropped altogether (see question 7)?
13. Should the goal line keep pointing at the first unwon district (as VR does now) instead of the 2D wording that can say everything is done too early?
14. (Answered by 0.7.0: the guide lists all ten districts, four a page.)
15. Should parked cars be visible scenery for everyone even with driving off? Today they appear only when a player has switched driving on, and in the headset they then stand still with a note.
16. If VR driving is ever unlocked, is a grown-up-confirmed override wanted for players who cannot stand (the sit gate needs a standing press), and how would a grown-up confirm it in the headset?
17. Is Star Station's time factor of 7 (raised from 3 after the review) and its step-on-the-tile rule (0.8 m instead of the 2D 1.75 m, one parcel to a tile) right for children? They are distance maths and a reviewer's judgement, not tried with a child.
18. Should the twists be switchable off sooner than 0.9.0, for example as a one-line setting before the settings page is redesigned?
19. Should Neon Night's dark sky and dimming arrows have a brighter option for children who find the dark hard?
20. Should `nos.lol` be added back to the relays? The 2D game removed it from its defaults after connection resets in its own test, so VR's list is the 2D list of three; the content security policy would need the new host too.
21. The team goal in VR needs at least two players who finished, and a room song pays only on songs the player has beaten (2D pays both without these limits). Are those differences from 2D wanted, or should rooms follow 2D exactly?
22. Should visiting a build from a code a stranger gave stay possible (there is always a question page naming the maker), or be limited to people met in a room, or to friends only?
23. Is the cap of 5 team-goal payouts a player and day wanted? It limits a second device or scripted member helping to farm team coins, and 2D has no such cap.
24. Scores made with calm mode, one-handed play (one-touch double arrows) or hand tracking count on the leaderboards unmarked, a deliberate decision so that players who need these settings are not excluded (scores are self-reported anyway). Should they be marked instead?
25. Should lower detail be the default on Quest 2? It costs a nearer fog, fewer far people and a smaller picture, and the real frame rate is unknown until a headset session.
