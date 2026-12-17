# Architecture

How Blocktown Groove VR 0.8.0 is built, and why. Everything here describes the code as it is now; file paths are relative to the repository root. For the player-facing design see [DESIGN.md](DESIGN.md), for tests [TESTING.md](TESTING.md), for building and hosting [DEPLOY.md](DEPLOY.md).

Status in one line: the app has been run only in headless desktop Chromium and in the IWER WebXR emulator (an emulated Quest 3). It has never run on a real Meta Quest headset, so nothing below about performance on a device is verified.

## 1. Purpose and constraints

Purpose: a WebXR version of the 2D game `play.html`, for Meta Quest 2 and newer in the Meta Quest Browser with Touch controllers, with a keyboard and mouse fallback on desktop. Version 0.7.0 ("Districts five to ten") has all ten of the 2D game's districts (Downtown, Sunset Shore, Frosty Harbour, Lightning Hills, Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep and Star Station) reached by Captain Coral's guide, each with its three rivals, boss, song, event played on foot and delivery job, plus Downtown's six small places and the Block Academy (six courses of seven lessons at Professor Block's spot): walking, block building, forty dance battles (three rivals and a boss in each of ten districts) and Freeplay, DJ Zone's event, deliveries on foot, the wardrobe and shop, the miner's hut, the buried chest, the two-key vault, the Lightning kiosk, the notice board and Copycat Cody, three players per browser, the player's node (which can be carried between districts), saving, English and Estonian. Version 0.6.0 adds experimental driving of the 2D game's parked cars, off by default and working on a computer screen only; in a headset driving is locked (section 4, "Driving and the VR lock"). Version 0.7.0 adds the six districts Neon Night to Star Station, each with a calm version of its 2D battle twist. Version 0.8.0 adds online play, off by default: dance rooms, leaderboards and shared builds, using the 2D game's own messages (section 4, "Online play"). Car tag, quests and seasons are not in it, and Desert Circuit's flag rally is on foot.

Constraints that shaped every decision:

| Constraint | Consequence |
|---|---|
| Children play it, a grown-up sets it up | No network unless a grown-up switches online play on (and then only the three relays of the 2D game), no accounts, no analytics, no free text. Comfort and safety rules are requirements, not options (see DESIGN.md). |
| The 2D game is a static site on GitHub Pages | The VR app is static files too, deployed to `/vr/` of the same site and also as a zip that any static host can serve. |
| Standalone headset, weak GPU (target: 72 fps on Quest 2, unverified) | Unlit materials, merged and instanced geometry, few draw calls, panels drawn only when they change. |
| Must match the 2D game's world | The city and the battle charts are generated with the 2D game's own rules and seeds, and tested against `play.html`. |
| Small team, long-lived code | Strict TypeScript, pure logic separated from rendering, one module per feature with the game class only wiring them together, one place for every string, one place for every panel size. |

## 2. Technology choices

| Choice | Why |
|---|---|
| WebXR in the browser, not a store app | The 2D game is already a web page. A link is the whole install. There is no store review, an update is a deploy, and the same build runs on a desktop for development and for people without a headset. The cost: browser performance limits, and the app depends on the Meta Quest Browser's WebXR support. |
| three.js 0.187.0 (pinned) | It owns the WebGL and WebXR plumbing (session, reference space, controller poses, stereo rendering, foveation) so the app only has to write game code. Only the core `three` package is used, with no add-ons and no model loaders. |
| TypeScript in strict mode | The compiler options in `vr/tsconfig.json` include `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `noUnusedLocals`. Out-of-range indexes, missing keys and unused code are build errors. The Estonian string table is typed `Record<StringKey, string>`, so a missing translation does not compile. |
| esbuild | One command, no config files, fast. It bundles to a single minified IIFE script with a content hash in its name (`vr/scripts/build.mjs`). A classic script with a relative URL is what lets the build run from any path and from `file://`. |
| No runtime network | Privacy and safety by construction, and hosting anywhere. `vr/src/index.html` carries a content security policy with `default-src 'none'` and `connect-src 'none'`, so even a bug could not send anything. |
| Web Audio synthesis, no audio files | No downloads, no licensing questions, and the notes can be scheduled against the audio clock. The Downtown groove is a few oscillators and noise bursts (`vr/src/game/song.ts`). |
| Canvas 2D textures for panels | Text in VR needs sharp, wrapped, translated text. Drawing a canvas and using it as a texture reuses the browser's text engine, including Estonian letters, with no font files. |
| Vitest, IWER, Playwright | Vitest runs the pure-logic tests quickly. IWER emulates a Quest 3 with Touch controllers so the VR code paths can be driven without a headset. Playwright (installed globally, not a dependency) drives headless Chromium. |

Pinned versions are in `vr/package.json` (`three` 0.187.0, `esbuild` 0.28.2, `typescript` 7.0.2, `vitest` 5.1.2, `iwer` 2.9.2). Node 22.12 or newer is required (`engines`).

## 3. Module map

All source is under `vr/src/`. Modules that do not import three.js are plain logic and are unit tested: `xr/arc.ts`, everything in `game/` (including `places.ts`) except `battle.ts`, `battleView.ts` and `battleHud.ts`, `app/modes.ts`, `app/placement.ts`, `app/pages.ts` (it builds dialog models only), `audio/clock.ts`, `ui/panelSizes.ts`, `world/map.ts`, `world/layout.ts`, `world/walk.ts`, `world/blocks.ts`, `world/raycast.ts`, `save/*`, `i18n/*` and `core/rng.ts`.

| Folder | Responsibility | Key files |
|---|---|---|
| `src/` | Page boot: opens the save, creates the game, exposes the test hook only in debug mode. HTML shell with the content security policy and all CSS. | `main.ts`, `index.html` |
| `app/` | The game and its features. `game.ts` (about 1,070 lines) is a coordinator: it builds the features, wires their callbacks, runs the frame loop and routes every button action. `core.ts` holds what every feature shares (renderer, scene, player, input, audio, the save, the mode machine). `modes.ts` is the state machine. Each feature is a class in its own file. | see the next table |
| `world/` | Everything about the city: map generation, layout into building boxes, obstacles (including the places' props) and reserved tiles, walking collision (including getting out of a wall and finding a free spot), the placed-block grid and its ray, meshing, sky, figures with outfits, the node machine, confetti, the places' props, signs, big die and node key. `carMesh.ts` draws the parked cars (one `InstancedMesh`, at most `MAX_CARS` 6 a district) and the cockpit frame. `drift.ts` is the embers of Volcano Valley and the bubbles of Coral Deep. `map.ts` has the ten districts' generators (`genDowntown`, `genShore`, `genFrost`, `genHills`) and `layout.ts` builds a layout for whichever district is on show. | `map.ts`, `layout.ts`, `walk.ts`, `blocks.ts`, `raycast.ts`, `cityMesh.ts`, `blockMeshes.ts`, `sky.ts`, `figure.ts`, `nodeMachine.ts`, `confetti.ts`, `placeProps.ts`, `palette.ts` |
| `game/` | Rules and data that do not depend on the 3D scene: the ten districts as data (`districts.ts`), the other districts' events (`hunt.ts`), online rooms, leaderboards and visited builds as pure rules (`room.ts`, `leaderboard.ts`, `visit.ts`), the car motion model and its limits (`drive.ts`), the sit gate (`seatWatch.ts`), rivals and characters, items and the shop, looks, the story, the event, dancers, deliveries, the six places, the Block Academy, node and chain rules, battle rewards, the chart generator, judging, songs, where the dance pads go and where a battle fits. Plus the 3D battle (state, track view, score board). | `districts.ts`, `hunt.ts`, `room.ts`, `leaderboard.ts`, `visit.ts`, `drive.ts`, `seatWatch.ts`, `rivals.ts`, `items.ts`, `looks.ts`, `story.ts`, `zone.ts`, `zoneDancers.ts`, `delivery.ts`, `places.ts`, `academy.ts`, `shop.ts`, `node.ts`, `progress.ts`, `chart.ts`, `judge.ts`, `song.ts`, `padLayout.ts`, `battleSpot.ts`, `battle.ts`, `battleView.ts`, `battleHud.ts` |
| `audio/` | Web Audio synth, music scheduling, and the pausable game clock. | `audio.ts`, `clock.ts` |
| `xr/` | VR session start, Touch controllers, teleport arc maths and its visuals, comfort vignette and fade. | `session.ts`, `controllers.ts`, `arc.ts`, `teleportView.ts`, `comfort.ts` |
| `desktop/` | Keyboard, mouse look (pointer lock with a drag fallback), mouse aiming. | `controls.ts` |
| `ui/` | Canvas-texture panels with hit-testable buttons, the size and reading distance of every panel, the dialog model drawn either as a panel or as HTML, the flat start screen (with the player slots), the desktop HUD, colours. | `panel.ts`, `panelSizes.ts`, `dialog.ts`, `htmlDialog.ts`, `startScreen.ts`, `hud.ts`, `theme.ts` |
| `net/` | Online play's network and cryptography (0.8.0): the 2D `net.js` kept as an exact copy (`vendor/net.cjs`) with VR's rules on top, the 2D protocol constants and limits, every message encoded and decoded as in 2D, the socket gate and relay client, and the signing worker. | `crypto.ts`, `protocol.ts`, `messages.ts`, `client.ts`, `signer.ts`, `worker.ts`, `vendor/net.cjs` |
| `i18n/` | Every visible string in English and Estonian, outfit piece names, the generated Block Academy lesson text (519 strings per language) and the generated strings for districts two to four copied from the 2D game (`districtStrings.ts`), formatting, language detection. | `strings.ts`, `academyStrings.ts`, `districtStrings.ts`, `onlineStrings.ts`, `itemNames.ts`, `i18n.ts` |
| `save/` | Save format 7, validation, migration of 0.1.0 to 0.7.0 saves, player slots, safe storage, the two-tab check, backups. | `schema.ts`, `profiles.ts`, `store.ts` |
| `render/` | A geometry builder that merges boxes and quads into one vertex-coloured geometry, and the shared unlit materials. | `geometry.ts`, `materials.ts` |
| `core/` | The 2D game's seeded random number generator. | `rng.ts` |

The features in `vr/src/app/` (a feature may answer button actions, offer panels to the pointer, redraw texts in a new language, and reset when play ends or the player changes: the `Feature` interface in `core.ts`):

| File | Feature |
|---|---|
| `core.ts` | Shared services and the `Feature` interface |
| `modes.ts` | The state machine (section 4) |
| `saving.ts` | Debounced saving, the two-tab handling, the load warning |
| `building.ts` | The block grid of the current player, the build ray, place and break, outlines |
| `overlays.ts` | The menu and its pages (HTML dialog on desktop, world panel in VR), pause and the break reminder |
| `locomotion.ts` | Desktop walking, smooth VR walking, snap turns, teleport and its fade |
| `cast.ts` | Every Downtown character: figure, name label and talk panel; only the nearest character's panel shows |
| `battleFlow.ts` | A battle from start to result, using `Battle` |
| `nodeFeature.ts` | The node machine, its panel, accept and reject, chain rewards |
| `storyFeature.ts` | What characters say, the goal line, the Goals, Freeplay and What's new pages, the crown moment |
| `zoneFeature.ts` | DJ Zone's event: ring, dancers, countdown board |
| `deliveryFeature.ts` | Pizza deliveries: fee page, marker, box in the hand, countdown |
| `shopFeature.ts` | The wardrobe and shop panel, the mirror figure, the look creator page |
| `profilesFeature.ts` | The three players: switching, creating, deleting |
| `placesFeature.ts` | The six places: the place panel, the visit state, the hut's die, the node key, the kiosk wait, the "?" signs |
| `placePanels.ts` | The place panels as pure painters of a view (hut, chest tiles, vault locks, kiosk, board stamps, Cody) |
| `academyFeature.ts` | The Block Academy: the board, the open course, the running lesson, the GO table and plate, rewards, leaving rules |
| `academyPanels.ts` | The academy board as pure painters: the course list, story pages, the eight mini-games, the question, the answer, the note for grown-ups |
| `carsFeature.ts` | Experimental driving: the parked cars, the offer panel, getting in and out, the cockpit, the dashboard, the `drive` activity, the VR lock's second layer |
| `darkQueue.ts` | The queue of work that must happen while the view is black, and the owner of the fade while it waits (section 4) |
| `onlineFeature.ts` | Online play: the Online pages, the notice, the keypad, rooms, leaderboards, shared and visited builds, the room scoreboard, going offline; the only owner of the relay client and the signer |
| `onlinePanels.ts` | The online pages and panels as pure painters (the notice, keypad, room page with its lobby figures, room scoreboard, visit question) |
| `travelFeature.ts` | Captain Coral's guide: opening and closing the guide, the "Sailing" panel, the `guide` and `travel` activities, Coral's place in each district |
| `guidePanels.ts` | The guide panel as a pure painter: four district cards with a small map, pieces won, and Travel here, Here or Take a tour |
| `huntFeature.ts` | The other districts' events on foot: the shell hunt, the lantern run and the payment rush (the `hunt` activity), the things to collect, the goal line |
| `huds.ts` | The desktop HUD, the wrist panel, toasts, the "pick up your controllers" panel |
| `pointer.ts` | The pointer ray: panels first, then building |
| `hook.ts` | The test hook |
| `pages.ts`, `dialogs.ts`, `worldPanels.ts`, `placement.ts`, `player.ts`, `debug.ts` | Menu pages and dialogs as data, panel painters, where panels are placed, the player rig, frame statistics |

Build and test files: `vr/scripts/build.mjs`, `vr/scripts/make-parity-fixture.mjs`, `vr/test/unit/*.test.ts`, `vr/test/unit/parity.ts`, `vr/test/unit/panelCheck.ts`, `vr/test/parity2d.mjs`, `vr/test/fixtures/downtown-parity.json`, `vr/test/fixtures/save-0.1.0.json`, `vr/scripts/make-district-strings.mjs`, `vr/test/unit/world.ts` (shared helpers for the district tests), `vr/test/fixtures/save-0.2.0.json` to `save-0.4.0.json`, `vr/test/e2e/run.mjs`, `vr/test/e2e/downtown.mjs`, `places.mjs`, `academy.mjs`, `districts.mjs`, `vr/test/e2e/iwer-entry.ts`, `vr/test/e2e/panels-entry.ts`.

## 4. Frame loop and state machine

### Frame loop

`Game` (`vr/src/app/game.ts`) registers `renderer.setAnimationLoop`. In a VR session the browser calls it at the headset's rate; otherwise at the display's rate. Each call to `frame(time)`:

1. Starts the frame statistics and computes `dt` in seconds, capped at 0.1 s so a long stall cannot throw the player across the map.
2. Runs `step(time, dt)` inside a `try`. If an update throws, the error is reported once and the frame is still rendered, because a frozen image in a headset is worse than a game that skips a step.
3. Renders, records draw calls and triangles, and, if the debug readout is on, shows it.

`step`:

1. In VR: updates the rig matrix, asks three.js to update the camera from the headset, puts the player at the spawn when a respawn is due (on the first XR frame of a session at once; after switching player during a session only while the view is fully dark), then reads both controllers. On desktop: applies the mouse-look angles to the camera.
2. Reads the head position and calls `audio.update()`, which schedules upcoming music notes.
3. If the mode is not `start`, runs `updatePlay(dt)` (below).
4. If no menu is open, updates the characters (idle bob, facing the player, the nearest one's talk panel in `play` mode), the mirror figure and the confetti. Under a menu the world stands still.
5. Shows or hides the pizza box, moves the sky dome to the player's position, updates the comfort vignette and fade (and the dimming when the head is inside something solid), and updates the HUD, wrist panel, toasts and the "pick up your controllers" panel.

`updatePlay(dt)`:

1. Reads global input: in VR the B/Y button (menu) and A/X on the pointing hand (interact); on desktop the queued key and mouse actions and the look delta.
2. If no overlay (a menu page) is open: runs the battle in battle mode, or `updateCity` (movement, the node panel, DJ Zone's event, the delivery) otherwise, and counts play time. After 20 minutes (`BREAK_MINUTES`) in `play` mode it opens the break overlay and restarts the count. Time with a menu open is not counted. Time in a battle is counted, but the break waits and opens on the first frame back in `play` mode.
3. If an overlay is open: hides the build outlines. Nothing in the world advances, so the event and a delivery stop too.
4. Always: updates the pointer (panel hit-test first, then building) and the teleport arc.

### Modes, activities and overlays

The state lives in three places. `vr/src/app/modes.ts` writes the first two down: `ModeMachine` holds the mode and the activity, and `MODE_TRANSITIONS` lists every allowed mode change (a change not on the list throws).

| State | Values | Meaning |
|---|---|---|
| `mode` | `start`, `play`, `battle` | `start`: the flat start screen is showing and the world is idle. `play`: walking, building, talking. `battle`: a dance battle is running or showing its result. Allowed: `start` to `play`; `play` to `battle` or `start`; `battle` to `play` or `start`. |
| `activity` | `none`, `zone`, `hunt`, `delivery`, `place`, `key`, `lesson`, `guide`, `travel`, `drive`, `room` | A job or visit running during `play`, at most one at a time (the 2D game also refuses to start one while another runs). `place`: a place's panel is open. `key`: the node key is being carried to the vault. `hunt`: another district's event is running. `guide`: Captain Coral's guide is open. `travel`: a trip to another district is under way (nothing else starts until it has arrived). `drive`: the player is in a car (computer only in 0.6.0); nothing else starts until they get out, and a car cannot be entered during any other activity. `room`: the player is in an online dance room (0.8.0): only the room's own song can start a battle, and nothing else starts until they leave. `lesson`: the Block Academy board is open (the city keeps running; nothing is paused). Going to `start` ends it. While one runs, no story or Freeplay battle, event, delivery or place starts; the one exception is that a carried node key goes with the player into the vault (the activity changes from `key` to `place`). |
| `overlay` (in `Core`) | none, `menu`, `settings`, `language`, `break`, `paused`, `goals`, `freeplay`, `news`, `profiles`, `confirmDelete`, `creator`, `fee`, `crown`, and the online pages `online`, `onlineNotice`, `keypad`, `leaderboard`, `room`, `buildCode`, `searching`, `pickBuild`, `visitAsk` | A menu page is open. While one is open the world does not advance and game time is frozen. |

Transitions as coded:

| From | Event | To | Where |
|---|---|---|---|
| `start` | "Play on this screen" | `play` (desktop); a brand-new player starts in the look creator | `playOnScreen`, `beginPlay` |
| `start` | "Enter VR" and the session starts (a second click while it starts is ignored) | `play` (VR) | `enterVr`, `beginPlay` |
| `play` | A talk panel's button (or E, or A/X) for a rival or the boss, when no activity runs, the rival is not beaten and the boss's four pieces are owned; or a Freeplay song from the menu | `battle`, if `findBattleSpot` finds room | `StoryFeature.talk`, `BattleFlow.start` |
| `play` | The same, but no direction has room | stays `play`, "no room to dance" message | `BattleFlow.start` |
| `play` | DJ Zone's button, or a fee chosen on Pizza Pat's page, when no activity runs | activity `zone` or `delivery` | `ZoneFeature`, `DeliveryFeature` |
| `play` | A place's Visit button (Cody only while he is in town), when no activity runs, or at the vault while carrying the node key | activity `place`; closes when the player walks beyond 5.5 m, on Close, or when play ends; a carried key then resumes as activity `key` | `PlacesFeature.openPlace`, `close` |
| `play` | Professor Block's Visit button, when no activity runs | activity `lesson`; the board closes on Close, when the player walks beyond 5.5 m, or when play ends | `AcademyFeature.openBoard`, `close` |
| `play` | The node key taken (hand at the hook, A, X or E at the node with no block waiting, or the node panel's button), when no activity runs and the vault is closed today | activity `key`; ends when the key is put back, used at the vault, or play stops | `PlacesFeature.takeKey`, `putKeyBack` |
| `play` | Captain Coral's talk button (A, X or E), when no activity runs | activity `guide`; closes on Close, beyond 5.5 m (`GUIDE_LEAVE`), or when play ends | `TravelFeature.talk`, `reset` |
| `play` | A district card's Travel here or Take a tour | activity `travel`, then `none` after the swap (see "Districts and travel") | `TravelFeature` (`go`), `Game.goTo`, `Game.arrive` |
| `play` | A hunt host's start button (Lulu, Kai or Mila), when no activity runs and the player is not on a tour | activity `hunt`; ends when won, lost, or play stops | `HuntFeature` |
| `play` | The offer panel's Drive (A, X or E), when driving is switched on, no activity runs, the node is not carried and (computer only in 0.6.0) the VR lock is not on | activity `drive`; the player is seated in the dark; E (or A or X) or the menu ends it, in the dark | `CarsFeature.ask`, `enter`, `requestExit` |
| `battle` | song ends | result shown, rewards applied, save written | `BattleFlow.finish` |
| `battle` | Continue (button, A/X, E) | `play`; the crown page opens if the boss was just beaten | `BattleFlow.close`, `showCrownIfDue` |
| `play` or `battle` | menu key, B/Y, Menu button | same mode, overlay `menu` | `Overlays.open` |
| any, no overlay | headset taken off, system menu, page hidden | same mode, overlay `paused` | `Overlays.pauseForInterruption` |
| `play` | 20 minutes of play | overlay `break` | `Overlays.tickPlayTime` |
| `play` or `battle` | Switch player (menu, Players page) | `play` (a battle is ended), the old player saved first, the new one at the spawn; in VR the move waits for the fade | `switchProfile`, `updateRespawn` |
| any | Exit (menu), or the VR session ends (at any moment, also during a teleport fade or a battle) | `start`, battle and activity ended, fade and pending teleport cleared, save written | `leavePlay`, every feature's `reset` |
| desktop | pointer lock lost (for example Esc) | overlay `menu` | `Core.desktop.onLockChange` |

Sitting or standing cannot be changed while a battle is active: the settings page hides that row and says it can be changed after the battle (`inBattle` in `vr/src/app/dialogs.ts`, and a guard in `Game.action`), because the pads are placed from the head height at the start.

Inside a battle, `Battle` (`vr/src/game/battle.ts`) has its own phases: `off`, `playing`, `result`.

### What a battle frame does

`BattleFlow.update` reads the controller tips (VR), asks `Battle.touch` which pads they are inside, then `Battle.update(dt)`, which marks notes that went past as missed, moves the rival's pose, moves the arrows, updates the score board's small parts if something changed, and returns the result once when the song ends. On the result, `applyBattleResult` (`vr/src/game/progress.ts`) updates the current player: in the story a win pays 20 coins, gives the rival's outfit piece (worn at once), marks the rival beaten and sends a block to the node; a loss changes nothing but the best score; in Freeplay only the best score changes, and a grade of B or better sends a node block.

Where a battle happens: `BattleFlow.start` asks `findBattleSpot` (`vr/src/game/battleSpot.ts`) for a direction. It tries the direction the head faces first, then 30 degrees either way, and so on up to 180 degrees, looking along a strip about 1.5 m wide for room for the pads, the lanes (up to 4 m) and the rival (0.7 m beyond the lanes). It takes the first direction with at least 3 m of lanes, otherwise the one with the longest lanes of at least 2 m, otherwise it returns nothing and the game shows the "no room to dance" message. The rival who dances is borrowed from the city and put back after Continue. On desktop the view is turned to the chosen direction. In VR the player's head is not turned, so the battle can face a different way from where they look; nothing yet tells a VR player to turn round (an open item in ROADMAP.md).

### Activities

The event and a delivery only advance in `play` mode with no menu open, so a battle or a menu pauses them. A place's kiosk wait only counts down while no menu is open either.

- DJ Zone's event (`vr/src/game/zone.ts`, `zoneDancers.ts`, `vr/src/app/zoneFeature.ts`): `ZoneRun.step` advances the clock, drops the six dancers out at 6, 12.5, 19, 25.5, 32 and 38.5 s, and tracks how long the player has been more than `ZONE_MARGIN` (1 m) outside the ring; past `ZONE_GRACE` (3 s) the run is lost, and at 45 s it is won. The ring is a mesh scaled each frame; the countdown board is a panel placed once in front of the head and placed again only when `boardNeedsMove` says it is more than 70 degrees off the head direction, nearer than 1.5 m or farther than 4 m (it jumps, never animates). The dancers walk only on free ground and keep 1.2 m from the head (`DANCER_SPACE`).
- Deliveries (`vr/src/game/delivery.ts`, `vr/src/app/deliveryFeature.ts`): `pickDestination` follows the 2D rule for choosing a block corner with pavement beside it; `deliveryTime` is the 2D time, rounded after the fee multiplier, times 2 (`VR_TIME_FACTOR`); the fee is taken only after `canBegin()` says a delivery can start; arrival is within 3 m (`ARRIVE_RADIUS`). In VR the box is attached to the grip of the off hand at (0, 0.04, -0.12) with the seconds on its lid; on desktop the HUD shows them.

- The six places (`vr/src/game/places.ts`, `vr/src/app/placesFeature.ts`, `placePanels.ts`, `vr/src/world/placeProps.ts`): `places.ts` holds the rules as pure functions that change a wallet (coins, blocks, node, the player's `fun`) and return the 2D game's message key and arguments: `hutRoll`, `buryChest`, `digChest`, `openVault`, `startSlowBuy`, `finishSlowBuy`, `openLane`, `laneBuy`, `closeLane`, `pickNote`, `codyNo`, `codyYes`. `PlacesFeature` owns the one open panel (`open`), the per-visit state (the chest's mode and words shown, the entry, the board, Cody's trick, the kiosk wait), the hut's die touch, the node key and the `?` signs. `paintPlace` draws the panel from a `PlaceView`, so the layout test can paint every state in both languages. Days come from `Core.today()` (whole UTC days; the test hook can override it) through `PlacesFeature.day()`, which never goes backwards (`fun.maxDay`). A kiosk purchase is marked `fun.paid` when the coins are taken, so `refresh()` delivers its blocks after a reload or a player switch, and `close()` delivers it when the panel closes. The chest lives at the top level of the save (`save.chest`), not in a profile, so any player can dig it up; it is only buried after the player has seen the words and said they have them (`chestNoted`), and never over a chest that appeared in another tab meanwhile.
- Where a place panel stands (`vr/src/app/placement.ts`): `placePose` puts it beside a keeper on the open side like the wardrobe if the whole panel is in plain view (`panelSeen`); beside a solid prop (the hut, the vault, the board) `propPose` tries distances of 1.4, 1.2, 1.6 and 1.8 m from the eye and turns, smallest first, up to 120 degrees either way (17 turns), until the panel's centre and both side edges are on open ground with a clear sight line from the eye; if none works it uses a quarter turn to the right.


- The Block Academy (`vr/src/game/academy.ts`, `vr/src/app/academyFeature.ts`, `academyPanels.ts`, `vr/src/i18n/academyStrings.ts`): `academy.ts` holds `COURSES` (the 2D courses: prefix letter, each lesson's right answer and mini-game), the unlock rules (`courseLocked`, `lessonOpen`, `firstOpenCourse`) and `LessonRun`, a step-by-step copy of the 2D `lesNext()` with the eight mini-games' state (`next`, `pick`, `pickFee`, `pickScam`, `pickDiff`) and two VR additions (`prev`, `reread`). Rewards are applied to the player's `acad` bit masks (`LESSON_COINS` 15, once per lesson) and, when a course is complete, to `owned` and `wear` of its piece. `AcademyFeature` owns the board `Panel`, the open course, the running `LessonRun`, the table with the GO plate, and the rules for opening and leaving. It redraws the board only when what it shows changes (a key built from the page state), so an action that changes nothing uploads nothing. The board is 1.7 m by 1.5 m, laid out at 700 pixels per metre but drawn on a canvas 0.75 that size (`texScale`, `BOARD_TEX_SCALE`), so a page turn uploads about 2.8 MB instead of 5 MB. `paintList` and `paintLesson` draw it as pure painters; text sizes come from size tables per page type and `fit` picks the largest that fits.
- Where the board and the GO table stand (`vr/src/app/placement.ts`): `classroomPose` tries distances 1.75, 1.6 and 1.9 m from the eye, 0.1 m below it, and turns from the direction of Professor Block by the smallest angle that leaves a 0.06 radian gap beside his 0.45 m footprint, to his right first and then his left, in steps of 0.12 radian up to 2.4, until `panelSeen` says the whole board is in plain view with the map solids and Block's footprint counted. It is called once when the board opens and again only when `classroomNeedsMove` says the eye has moved more than 0.6 m from where it was placed. `tableSpot` puts the table 0.42 m ahead of the eye towards the board and 0.34 m below it (not below 0.6 m), on the first of four side offsets whose top is on open ground and whose plate is at least 0.25 m from every tracked hand tip; with no open spot there is no table. In VR `touchGo` presses GO when a hand tip comes within 0.12 m of the plate and the hand has been 0.22 m away since its last press; `GO_COOLDOWN` (0.3 s) lets at most one page turn from any source.
- Lesson text is generated: `vr/scripts/make-academy-strings.mjs` reads the 2D game's `L.en` and `L.et` through `vr/test/parity2d.mjs` and writes `academyStrings.ts` (the Estonian is the owner's corrected text and is never retranslated). `vr/test/unit/academy.test.ts` compares the file with a digest stored in the committed snapshot always, and with `play.html` key by key when `play.html` is present.

### Districts and travel

Where the code lives: `vr/src/game/districts.ts` (the data), `vr/src/app/travelFeature.ts` and `guidePanels.ts` (the guide), `Game.showDistrict`, `goTo`, `arrive` and `updateRespawn` in `vr/src/app/game.ts` (the swap and the fade), and `vr/src/game/hunt.ts` with `vr/src/app/huntFeature.ts` (the events).

Districts are data. `DISTRICTS` in `districts.ts` has ten entries (`down`, `shore`, `frost`, `hills`, `neon`, `cloud`, `desert`, `volcano`, `coral`, `star`; `DISTRICT_IDS`), each a `DistrictSpec`: its name, the map generator, the spawn tile and the ferry's landing tile, the sound-effect suffix, whether the ground is `slip` (Frosty Harbour only, which is a look and nothing else), `fast` (the short delivery clock of Lightning Hills and Desert Circuit) and its `mood` (`night`, `sky`, `ember`, `sea`, `space` or none), the look (building and grass colours, sky colours, fog distances: Downtown 45 to 190 m, Sunset Shore 50 to 200 m, Frosty Harbour 35 to 160 m, Lightning Hills 45 to 190 m, Neon Night 40 to 170 m, Cloud Harbour 50 to 200 m, Desert Circuit 45 to 185 m, Volcano Valley 40 to 170 m, Coral Deep 30 to 140 m, Star Station 55 to 220 m), five pieces, its rivals and boss, the event's item, its characters, its song and the story numbers. `districtOpen(done, i)` is true for Downtown and for any district whose predecessor's boss is beaten. Everything that used to assume Downtown (the layout, the cast, the story step, the save, the goal line, Freeplay) reads the spec of the district on show (`Core.district`).

One district's city exists at a time. `Game.showDistrict(index, tour)` writes the placed blocks of the district being left back to the player's save, calls `Core.setDistrict`, which builds the new layout (with the node on its tile if the player's node stands in this district and is not being carried), removes the old city mesh and disposes its geometry, builds the new merged city mesh, repaints the sky, sets the fog and the song, and then calls every feature's `district()` so each rebuilds what it keeps per district (characters, places, the guide's position, event things, signs). The measured cost was 7 to 22 ms per swap in the emulator (`Game.lastSwapMs`, shown by the hook's `memory()`), and ten round trips leave `renderer.info.memory` no larger than before (checked in `vr/test/e2e/districts.mjs`).

Travel. Captain Coral's talk button opens the guide (activity `guide`); the guide's card buttons are `guide:go:<i>`. A card for the district you are in closes the guide; a card for an open district calls `go(i, false)`; a card for a district that is not open calls `go(i, true)`, a tour. `Game.goTo` needs the `travel` activity (`modes.begin('travel')` fails if anything else is running). On desktop it swaps at once and places you at the landing. In VR:

1. `locomotion.reset()` cancels any aimed teleport and walking, then `trip = { index, tour, dark: 0 }` is set and the respawn mode `fade` begins.
2. `updateRespawn` starts the fade to black (`Comfort.fadeOut`) and shows the "Sailing" panel (`TravelFeature.showSailing`): drawn once, a toast-sized panel with depth test off, added to the rig, placed once 1.6 m ahead of the head's yaw and 0.1 m below the head, not head-locked.
3. While dark, the time is counted in `trip.dark`. At `TRAVEL_HOLD` (1.4 s) `arrive` runs: it checks `districtOpen` again (a district that is no longer open is only toured), calls `showDistrict`, sets `profile.d` (only if not a tour), ends the `travel` activity, saves, shows a toast, and calls `uploadShown`, which sends every visible texture to the GPU with `renderer.initTexture` while nothing can be seen (about 8 ms in the emulator).
4. The player is placed at the ferry's landing tile (`placeXrAtSpawn`, with `arrival = 'ferry'`), turned to `clearestYaw` (`vr/src/world/walk.ts`: of the eight compass directions the one with the longest clear line, the first on a tie; the unit test requires at least 6 m open on all three new districts), and the view fades in.

If a menu opens during the trip (the headset taken off, B pressed) the fade returns to light, `dark` restarts and the trip waits. `profileChanged` (another tab's progress, another player chosen) and `switchProfile` clear `trip` and call `TravelFeature.reset`, so a called-off trip leaves the player in their own district; `leavePlay` does the same when VR ends. The frame loop skips `locomotion.updateTeleport` and `locomotion.move` while the activity is `travel`. `Core.setDistrict` also adds the lantern run's kept-clear tiles (`huntKeptClear`) to the layout's reserved tiles in every district, so no block can hide a lantern.

Events on foot (`hunt.ts`). `HUNTS[district]` holds each event's 2D time, the time factor, the count and the piece. `huntTime = t2d * factor`: shells 50 s by 3.5, lanterns 75 s by 3, payments 60 s by 4.6. `huntSpots` chooses spots with the 2D rules (`HUNT_2D`: shells on sand tiles, payments on pavement, lanterns at eight block corners) from the free tiles `HuntFeature.freeTiles()` supplies: not the player's blocks, not solid, not in `layout.reserved`; lantern tiles also keep their four neighbouring tiles clear of blocks (`huntKeptClear`). A thing is collected within `COLLECT_RADIUS` (28 px / 16 = 1.75 m). The win pays the piece (once) and 15 coins (always) and a node block; a loss pays nothing. The things are instanced meshes with beams and posts (at most 12), lanterns stay lit once collected, shells and payments vanish.

Districts five to ten (0.7.0). They are entries in the same list, so nothing else in the loop changed shape. What is new:

- Events. `HUNTS` has six more entries (`signs`, `nodes`, `flags`, `beacons`, `words`, `fees` in `vr/src/game/hunt.ts`) with their 2D counts and times and the VR factors in DESIGN.md section 9. Two optional fields describe the new rules: `order` (beacons and backup words: only the next thing, `nextInOrder`, can be collected) and `fee` (Star Station: after `cap` 6 payments the fees must add up to `need` 38, or `stepHunt` returns the new state `low`). `radius` replaces `COLLECT_RADIUS` for Star Station only (0.8 m). `huntSpots` returns spots with a number `k` (the order, or the fee), draws fee parcels without two on one tile (the 2D rule allows it), and keeps flags on a road tile with road to its east.
- Number cards (`vr/src/app/huntFeature.ts`). Every numbered thing has a 0.5 m by 0.36 m `Panel`, made once (twelve at most), painted when a run starts, hung with its bottom edge at `CARD_BOTTOM` (2.05 m, above head height), and turned about the vertical axis towards the player each frame by `faceCards`: eased, and never faster than `CARD_MAX_SPIN` (2 rad/s). A card holds still while the head is within `FREEZE_IN` (1 m) and turns again beyond `FREEZE_OUT` (1.3 m); a head that moved more than 1.2 m or turned more than 0.35 rad in one frame was teleported or snap-turned, and the cards then face it at once. Star Station's parcels are coloured by fee (`FEE_HIGH`, `FEE_LOW`). `faceCards` is called from `HuntFeature.update`, which runs only while no menu is open, so the cards stand still under a menu. Beams start above the card, and in an ordered event only the next thing has a beam.
- Twists (`vr/src/game/rivals.ts`, `battle.ts`, `battleView.ts`). Each new rival carries a `twist` (`strobe`, `sway`, `storm`, `quake`, `bubble`, `spin`); `Battle` passes it to `BattleView.build` and adds its hint. `BattleView` gives the arrows their own material, so `updateTwist` can dim (strobe) or warm-tint (quake) them, and `update` adds the sideways sway and the spin to each arrow's pose from its distance to the pad, which is zero or a whole turn on arrival, so every arrow reaches its pad exactly as it would without a twist. The sand band and the bubbles are placed by `trackZ`, always `TWIST_CLEAR` (0.35 m) or more beyond the farthest pad (`farPad`), for every track length. All of them are disposed with the battle.
- Moods (`vr/src/world/sky.ts`, `drift.ts`). `mood` selects the sky: `buildStars` makes about 200 steady stars (one draw call) that show at night and in space, and clouds hide at night, in space and under the sea. `Drift` is one `InstancedMesh` of 160 specks (embers in Volcano Valley, see-through bubbles in Coral Deep) that rise from the ground to 6 m at 0.2 to 0.35 m/s over the whole district, shrinking in and out. It has its own clock, advanced by `Game` only while no menu, pause or break reminder is open, so it stops under any menu and resumes without a jump.
- Paging. `guidePanels.ts` draws four cards a page (`GUIDE_PAGE`) with `guide:page:prev` and `guide:page:next` buttons; `TravelFeature` opens it at the page of the district the player is in; the panel is 1.8 m by 1.95 m (`PANEL_SIZES.guide`), the small maps 1.5 px a tile. `worldPanels.ts` and `shopFeature.ts` show the wardrobe's tabs four a page (`SHOP_TAB_PAGE`, twelve tabs: ten districts, Shop, Academy; `shop:tabs:prev` and `shop:tabs:next`). `pages.ts` pages What's new (`newsPages`: three pages with driving switched on, two with it off). The piece count is `ALL_ITEMS.length`, 61.
- Strings. `scripts/make-district-strings.mjs` now also copies the six districts' 2D strings into `districtStrings.ts`; the VR-own lines (taunts, hosts, delivery and event lines, two twist hints, the guide cards `g4vr`, `g5vr`, `g7vr`, `g8vr`, `g9vr`, What's new) are in `strings.ts`, and the Estonian of those is the build agent's translation.

### Driving and the VR lock

Files: `vr/src/game/drive.ts` (pure motion model, limits and the lock constant), `vr/src/app/carsFeature.ts`, `vr/src/world/carMesh.ts`, `vr/src/app/darkQueue.ts`, `vr/src/game/seatWatch.ts`, and the fade in `vr/src/xr/comfort.ts`. Driving is off unless the player switches on `settings.drive`; the cars stand where `DIST[i].cars` of the 2D game puts them, and only while it is on.

`drive.ts` is plain logic: `stepCar` (one frame of driving), `rollOn` (rolling on at the same speed while the view fades to black), `canEaseOff`, `turnCar` (a step turn, refused when too fast, not fitting or unable to stop), `clearance` and `speedCap` (the look-ahead that stops the car `CAR.gap` short of anything), `exitSpot`, `parkingAllowed`. The numbers are in the `CAR` constant (see [DESIGN.md](DESIGN.md) section 9).

The lock. `VR_DRIVING` in `drive.ts` is a compile-time constant, `false` in 0.6.0. `CarsFeature.vrLocked` is `core.xr && !VR_DRIVING`, and the lock has two layers:

1. Entries refuse: the Drive button and the warning (`ask`), `enter`, the seating step in the dark queue (`seatPlayer` calls `cancelEntering`) and the hook's `placeCar` all return at once while locked. The offer panel then shows the note (`carVrLocked`) and no button, and the Settings row and driving page say so (`dialogs.ts`).
2. The car's own update refuses: if a player were ever in a car, `update` sets the speed to 0, clears the vignette and requests the exit; `move`, `roll` and `turn` return at once.

The headset driving code (the observed sit gate, stand-up detection, dark stops) stays in the tree and is unit tested, but cannot run while the constant is false. Its end-to-end parts are skipped with a printed line (see [TESTING.md](TESTING.md)). The rule for unlocking is in DESIGN.md (C32 and C33).

`seatWatch.ts` (VR only): `EyeFilter` drops one-frame jumps over `GLITCH` (0.3 m) for at most `GLITCH_HOLD` (0.5 s); `EyeHistory` keeps a ring of the smoothed eye height every 0.1 s for 30 s and answers the highest of the last `HIGH_WINDOW` (10 s), the lowest of the last `LOW_WINDOW` (30 s) and the median of the last `STEADY_WINDOW` (1.5 s); `pressCheck` returns `ok`, `standUp`, `standStill` or `sitFirst` for a Drive press (not crouched: within `CROUCH` 0.15 m of the highest; steady: within `STEADY` 0.05 m of the median; for a posture-seated player also `SIT_DROP` 0.25 m above their lowest); `SeatWatch` is created at the press and moves `waiting` to `seated` when the eye has been `SIT_DROP` below the press height for `SIT_HOLD` (0.5 s), then to `stood` when the eye has been `RISE` (0.15 m) above the lowest seated height for `RISE_HOLD` (0.3 s). Eye height cannot tell a chair from a squat, which is why the gate is not trusted until it has been observed on people.

The dark queue (`darkQueue.ts`) and the fade (`comfort.ts`). Work that must happen while the view is black (the car stopping and the player being moved) is added as a job with a key (the same key is not queued twice). One state machine owns the fade while anything waits:

| State | Event | Next | What happens |
|---|---|---|---|
| `idle` | `add` | `darkening` | the queue claims the fade (`claim('queue', true)`) and fades out |
| `darkening` | `add` | `darkening` | the job is queued in order |
| `darkening` | `tick`, view black | `running` | `beforeRun` (the car stops), then every job in order, each in its own try block |
| `running` | `add` | `running` | the job runs in the same pass, still black |
| `running` | all jobs done | `idle` | gives back its claim and fades in, unless a job returns `handled` (its own owner brings the light back, as a respawn does) |
| `darkening` | `cancelAll` (play ends) | `idle` | every job's `cancel` runs, the claim is given back, the view fades in |

Who may claim the fade (`FadeOwner` in `comfort.ts`): `queue` (the dark queue) and `respawn` (a respawn waiting for the dark). Each gives back only its own claim; taking it twice is one claim. While anyone owns it, `reset()` (a menu opening, a battle starting) leaves the fade alone and `fadeIn()` waits for the last owner. The watchdog: black for `WATCHDOG` (2 s) with nobody owning the fade brings the view back; an owner that holds it black for `OWNED_LIMIT` (6 s) is let go with an error in the console. `snapBlack()` goes black at once and holds `SNAP_HOLD` (0.15 s); a view that was moved in the dark stays black one more frame.

The test hook is split (`vr/src/app/debug.ts`, `hook.ts`): with `?debug=1` on any host the hook has only members that read (`readHook`); the members that change the game or clear a counter (`localHook`, for example `act`, `placeCar`, `driveSeen`, `litJumps`, `breakDue`) exist only on `localhost`, `127.0.0.1`, `[::1]` or a `file:` page (`debugLocal`).

### Online play

Files: `vr/src/net/` (network and cryptography), `vr/src/game/room.ts`, `leaderboard.ts` and `visit.ts` (pure rules), `vr/src/app/onlineFeature.ts` and `onlinePanels.ts`, `vr/src/i18n/onlineStrings.ts` (the 2D strings, generated by `scripts/make-online-strings.mjs`), and the worker build in `vr/scripts/build.mjs`. Online play is off unless the player's `settings.online` is true, which only the notice's "A grown-up said yes" sets.

The protocol is the 2D game's: Nostr kind 30078, namespace `btg1`, the 2D defaults `wss://relay.primal.net`, `wss://relay.ditto.pub` and `wss://relay.coinos.io` (`protocol.ts`). The page's content security policy (`vr/src/index.html`) is `default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src wss://relay.primal.net wss://relay.ditto.pub wss://relay.coinos.io; base-uri 'none'; form-action 'none'`; `netPolicy.test.ts` checks that its relays are the same as `RELAYS`. `?relay=` may name up to four `ws://` relays on `localhost` or `127.0.0.1`, and only on those or a `file:` page (`relaysFor`); anywhere else it is ignored, and the policy would block any other host anyway.

One gate. `SocketGate.open()` in `net/client.ts` is the only place a `WebSocket` is constructed. It throws unless `OnlineFeature.allowed()` (online play on for the player being played, and play not at the start screen) and the address is one of the relays. `RelayClient` has one connection per relay, retries after 1.5 s, 3 s and so on up to 30 s and gives up after six, pauses writing 30 s on "rate-limited", stops writing after five refusals, and keeps at most 20 messages while no relay is open (the 2D behaviour). `netPolicy.test.ts` scans every source file for other network APIs, and the e2e part `online` counts WebSocket constructions.

Messages (`net/messages.ts`) are encoded and decoded as the 2D `pubTags`, `parseMsg`, `roomSend` and `validBuild` do, field for field and in the same order; `test/onlineScenarios.mjs` runs cases through the 2D code and the VR code and `test/fixtures/online-parity.json` stores the 2D outcomes. Every message has `v` (1), `n`, `l` (five look indexes) and `p` (0). A score adds `s`; a room adds `h`, `g`, `st`, `c`, `s`, `m`, `t`, `e`, `ec`; a build adds `d`, `m` (the 2D footprint, at most 600 pairs), `k` and `vb` (VR cells, at most 2,000). Decoding returns a fresh object of range-checked numbers; nothing received is passed on as text.

Signing happens off the frame loop. `signer.ts` runs `worker.ts` (a script of the same site, `net-<hash>.js`), which signs and checks signatures (about 5 ms and 12 ms on a desktop, by the code's own comment). The secret key goes only to the worker, which is ended on Go offline, a player switch and leaving play. Without a worker (a `file:` page) signing is refused and signature checks run one a frame in the frame loop (one in eight frames in a battle), so online play cannot send there. A received event is checked as a clean copy of its seven fields before the signature check, and `crypto.ts` never calls the 2D `verifyEvent` (which trusted an `_ok` field until 2D 1.0.0-rc.14). Keys come only from `crypto.getRandomValues`; there is no fallback.

Limits on what a relay can make the app do (in `protocol.ts`, `client.ts`, `room.ts`, `leaderboard.ts` and `onlineFeature.ts`):

| What | Limit |
|---|---|
| A frame for a room or a leaderboard, or any frame that is not an event | 2,500 characters, dropped before it is parsed |
| A frame for a build search | 100,000 characters (the 2D game allows 200,000), dropped before it is parsed |
| The subscription of a frame | Read from its first characters; a frame whose head names one subscription and body another is dropped |
| Bytes a second from one relay | 2 MB in all and 300 kB for small subscriptions; the rest is dropped unread |
| Events a second from one relay | 300 |
| Events waiting to be looked at | 256 (more are dropped); at most 24 looked at a frame and 1.5 ms spent |
| Signature checks waiting | 48 (more are refused and their events dropped). Every queued event carries its relay; one check per key at a time and one waiting event per key per relay (`net/checks.ts`, `KeyedChecks`); at most 6 room, 4 leaderboard and 6 build-search checks at once; 24 room keys and 64 leaderboard keys may wait. A relay that delivers 3 bad signatures is closed (`RelayClient.strike`) and not reopened until online play is switched on again; the last relay still read is never closed this way. Residual: a hostile relay can still slow updates, withhold events and fill the waiting keys with forged fresh keys, which delays new members or rows but does not hide the host or a known member |
| An event | `content` 60,000 characters (1,000 for everything but a build), 40 tags of at most 6 items of 200 characters, `created_at` not more than 15 minutes ahead, only the seven event fields kept |
| Repeats | Dropped by id, signature and a hash of what the id is made from (a forged event that copies a real id cannot hide the real one); 4,000 remembered a subscription |
| A room | 12 other players at most; messages from keys not yet known checked 4 at a time (the host's and known members' always); never your own or an older state; a guest follows the first host it sees and a second host is warned of; a member not heard from for 40 s leaves the list; room states from the last 45 s are asked for |
| A leaderboard | 8 rows shown, 400 keys kept, at most 4 unchecked newer scores a key, 2 checks a frame; a row is shown only after its signature is good and stays until a newer one has passed its own check |
| A build search | 6 s at most, and 0.6 s after every open relay has said it sent what it had stored; at most 6 different keys; at most 4 builds offered; the code in the build must be the code asked for; always a question page first |
| Sending | A room state at most every 2.5 s when changed and every 9 s anyway |

Rooms (`game/room.ts`, `onlineFeature.ts`). Every member republishes one small state message; everyone plays the same chart locally, so network delay never changes the dancing. The host's start message makes a guest's song start only if `viewing()` (the room page is open, no battle runs, the game is not hidden or paused) and the guest is not dancing already (a guest on game 1 is never moved to game 2). The song a member sends in `play` and `done` is the song danced; the host's next choice travels only with the next start, so guests see it when the rematch starts. A game start is announced only after the battle really started, and a failed signing worker closes every connection. The leaderboard stores only checked scores, and each leaderboard and search has a fresh subscription id. The team goal needs `TEAM_MIN` (2) players who finished, pays at most 5 times a player and day, uses the song that was danced, and pays only if the player's own share is met; `Room.pays` makes a song pay only if the player has beaten it. Twists: fast arrows (430 / 270 times the speed), mirrored lanes (lane 3 minus lane, as 2D) and a steady dim to 85 percent of the arrows (`BattleView.setDim`; ignored by the strobe and quake twists). The scoreboard (`OnlineFeature.board`) is a panel in `Battle.side`, a group 1.3 m left of the battle board (which is 2 m ahead and 0.3 m above eye height), turned towards the player, and redrawn at most every 2.5 s; the room page redraws at most every 1.5 s. `Cast.hideLabels` hides every name label during a room song.

Visits. A found build opens `visitAsk` with "Go back" first and focused. `visit` goes through `Game.goTo` as a tour (nothing can be built or earned) with the cells from `visitCells`: a VR build's own cells, or one layer of four cells per block tile for a 2D build; the district's placement rules then drop cells inside buildings, on kept-clear tiles or floating. The district must be open to the player.

Test hook: `online()` returns what online play is doing (on, connections, room, leaderboard, visit; never the key) and is a read member, so with `?debug=1` on any host it exists; `act(id)`, which runs a button as a press would, is in the local part only (localhost, `127.0.0.1` or a `file:` page).

## 5. Building the 3D city from the 2D rules

The 2D game generates Downtown as a 60 by 44 grid of tiles from a seeded random number generator (`genDown` in `play.html`). The VR app does the same thing in `vr/src/world/map.ts` (`genDowntown`, seed 77, the same linear congruential generator in `vr/src/core/rng.ts`) and gets the same grid.

The other nine districts work the same way. `genShore`, `genFrost`, `genHills`, `genNeon`, `genCloud`, `genDesert`, `genVolcano`, `genCoral` and `genStar` in `vr/src/world/map.ts` are ports of the 2D generators (of the same names in `play.html`), with new tiles: `Tile.Sand` for the shore and, from 0.7.0, six solid prop tiles 25 to 30 (`Neon` posts, `Cloud` puffs, `Cactus`, `Lava` rocks, `Coral` and `Dish`, drawn in `cityMesh.ts` with the heights in `layout.ts`; the neon signs are steady, the lava glow does not pulse); `buildLayout(district, node)` in `layout.ts` turns any of them into a layout, and `MINI_COLORS` gives the guide's small maps their colours. The committed parity fixture holds the tile grids of all ten districts, and `vr/test/unit/districts.test.ts` compares the generators, the characters' places and the story numbers with it (and with `play.html` itself when that file is present).

Why not make a separate 3D city: players of both versions share a mental map (streets, the stage, Sam's corner, the start position), and the 2D rules are the specification for the nine districts that are still to come. Reusing them means a district costs a generator and a palette, not a redesign.

How a tile grid becomes a 3D scene (`vr/src/world/layout.ts`, `vr/src/world/cityMesh.ts`):

| Step | Rule |
|---|---|
| Scale | One tile is 2 m (`TILE`). X runs east, Z runs south. |
| Ground | Water, grass, road, pavement and the checkered stage become flat quads, with a small brightness variation per tile so large areas do not look flat. Dashed lines run down the road centres. |
| Buildings | Building tiles are grouped by city block and by the 2D game's colour zone (`buildingColorIndex`). Each group becomes a tower; a group at least four tiles deep is split once front to back. Height is 2 to 5 floors of 3 m (6 to 15 m), chosen by a hash of the tile position, so it is the same on every run. Heights are a VR invention: the 2D game is flat and has none, so they are not parity tested. |
| Props | Trees (4 m), two speaker stacks (2.6 m) and the node (1.4 m) mark their tile as solid, and so do the places without a keeper: the hut, the vault and the notice board (1.9 m, `PROP_HEIGHT`). Their boxes are added to the city's single merged mesh. |
| Reserved tiles | The spawn, the node, the tiles where characters stand and the six places' tiles (`layout.reserved`) never receive placed blocks. |
| Characters and places | The four dance characters, the seven other Downtown characters and the six places (hut at block corner (1, 1), chest (1, 2), vault (5, 2), kiosk (3, 4), board (4, 4), Cody (5, 4)) stand where the 2D game puts them (`corner2d` in `vr/src/game/rivals.ts` converts the 2D pixels, 32 per tile, to metres, 16 per metre; the boss stands on the plaza). The spawn is tile (30, 21) and the node two tiles east, as in the 2D game. |
| Edge | The outermost ring of tiles is water, and four large water strips extend about 290 m past the map edge, beyond the fog. |

Parity with the 2D game is tested in two ways. `vr/test/unit/map.test.ts` and `vr/test/unit/chart.test.ts` compare the whole tile grid with `genDown`, and every note of Sam's chart with `genNotes`, by extracting those functions from `play.html` as text and running them (`vr/test/parity2d.mjs`, used by `vr/test/unit/parity.ts`). `vr/test/fixtures/downtown-parity.json` is a committed snapshot of what the 2D game says about Downtown: the grid, the charts of all four dance characters, where every character stands and what they wear, the items and shop prices, the creator palettes and names, the event and delivery numbers, the coin cap, the grade cuts and the ten 2D songs. `vr/test/unit/fixture.test.ts` and `vr/test/unit/content.test.ts` compare the VR code with the snapshot, and check that the snapshot still equals `play.html` when that file is present (`node scripts/make-parity-fixture.mjs` regenerates it). So when the app is copied somewhere without `play.html`, the comparisons with the snapshot still run and a notice is printed; only the live comparisons with `play.html` are skipped. That includes the step-for-step check of the music against the 2D `schedStep` for the ten songs, which needs `play.html`. For the Block Academy, `academy2d` in `vr/test/parity2d.mjs` plays 411 scripted steps (`vr/test/academyScenarios.mjs`: lessons, mini-games, wrong and right answers, rewards, unlocks, the 2D sounds) through the 2D game's own code, the outcomes are stored in the snapshot, and `vr/test/unit/academy.test.ts` replays them through `vr/src/game/academy.ts` and compares each step; the lesson strings (519 keys per language) are compared with a digest stored in the snapshot always, and with `play.html` key by key when it is present. For the six places, `places2d()` in `vr/test/parity2d.mjs` plays the scripted visits in `vr/test/placeScenarios.mjs` (76 steps) through the 2D game's own code, the outcomes are stored in the snapshot (`placeRuns`), and `vr/test/unit/places.test.ts` replays the same steps through the VR rules and compares each one: the message, the coins, blocks and node blocks, the place state, the chest, the board and Cody's trick. The battle's timing windows, groove meter steps and win rule were checked against `play.html` by reading it; there is no automated test for those.

## 6. Rendering and performance budget

Approach: no lights, no shadows. Materials are unlit (`MeshBasicMaterial`) with colours baked into vertices, and each face has a fixed brightness (`SHADE` in `vr/src/render/geometry.ts`: top 1, south 0.94, west 0.88, east 0.78, north 0.7, bottom 0.55) so blocks still read as solid. Linear fog runs from 45 m to 190 m in Downtown and Lightning Hills, 50 m to 200 m at Sunset Shore and 35 m to 160 m in Frosty Harbour (`look` in `districts.ts`). Anti-aliasing is on. The camera's near plane is 0.1 m (`NEAR_PLANE` in `vr/src/app/player.ts`); road markings are lifted 0.03 m above the ground (`MARK_Y` in `vr/src/world/cityMesh.ts`) so they do not flicker against it. In VR, fixed foveated rendering is set to its maximum (`renderer.xr.setFoveation(1)` in `vr/src/xr/session.ts`) to make the edges cheaper; whether that looks acceptable on a real headset is unverified.

| What | How | Draw calls |
|---|---|---|
| The whole static city (ground, roads, buildings, windows, trees, speakers, sea) | Built into a single merged vertex-coloured mesh by `GeometryBuilder`; one district's mesh at a time, rebuilt (and the old geometry disposed) when the district changes | 1 |
| Sky | A gradient dome and one merged mesh of 14 blocky clouds, repositioned to the player each frame | 2 |
| Placed blocks | One `InstancedMesh` with room for 2000 instances, rebuilt only when a block is placed or broken | 1 |
| Battle arrows | One `InstancedMesh`, one instance per note; hidden ones are scaled to zero | 1 |
| Everything else | Characters (one mesh each, with the outfit pieces built into it and rebuilt only when the outfit changes), the mirror figure, DJ Zone's ring and six dancers, the delivery marker and the pizza box, the node, four pads and their arrow marks, the lane rails, outlines, controller models, the teleport arc | one each |
| Confetti | One `InstancedMesh` of 120 paper squares, visible for 10 s after the boss is beaten | 1 |
| The academy | The board is one panel (one quad, a 893 by 788 texture redrawn only when the page changes). The GO table is one merged mesh and the plate one cylinder, shown only in VR and only while a lesson runs. Visible only while the board is open. | 1 for the board, 2 for the table and plate |
| The places | The hut, vault and board props are part of the city mesh (no extra call). The six `?` signs are one `InstancedMesh` (a hidden sign is scaled to zero). The hut's big die and the two node keys (one at the node, one for the hand) are separate meshes, drawn only within 15 m. Keepers are figures, like other characters, drawn only within 40 m. | 1 for the signs, 1 for the die, up to 2 for keys, one for each visible keeper |
| Parked cars and the cockpit | The parked cars are one `InstancedMesh` and the cockpit frame one mesh with the dashboard card one panel, all only while driving is switched on (the cars) or while in a car (the cockpit and card). | 1 + 1 + 1 |
| Moods and twists | The stars are one mesh, the embers or bubbles one `InstancedMesh` (160), and each battle twist adds at most one mesh (the sand band, or an `InstancedMesh` of five bubbles) and a second arrow material. | 0 to 2 |
| The events on foot | The things to collect, their beams and their posts are instanced meshes, shown only while an event runs (at most 12 things). The "Sailing" panel is one toast-sized quad, visible only during a trip. Frosty Harbour's calm snow in a battle is one extra mesh, built only for a snow dancer and disposed with the battle. | 1 to 3 while visible |
| Panels | A flat quad with a canvas texture, drawn only when its content changes, then uploaded; hovering a button moves a highlight quad and redraws nothing. Name labels are mipmapped and hidden beyond 15 m. Panels out of use are hidden. | one each while visible |
| Battle score board | The board's background is drawn once. The score, the combo, the three feedback words and the hint are separate small textures and quads that are shown or hidden or redrawn when they change; the groove meter is plain meshes. A hit therefore uploads a small texture, not the whole board (`vr/src/game/battleHud.ts`). | a handful |

Panel sizes, resolution and the distance each is read from are in one table, `PANEL_SIZES` in `vr/src/ui/panelSizes.ts`. A layout check (`vr/test/unit/panelCheck.ts`) paints every panel in both languages and fails if text leaves its panel, overlaps, or has capital letters under 0.9 degrees tall at that distance.

Other budget-minded choices: module-level reusable vectors and arrays in the frame loop and ray code, preallocated teleport buffers, a fingerprint check so HUD and wrist strings are rebuilt only when a value changes, and the desktop pixel ratio capped at 2. These are written to avoid per-frame garbage; garbage and heap use have not been measured.

What is measured, and by which test: `vr/test/e2e/run.mjs` has a `BUDGET` constant at its top and fails if a budget is exceeded. The Downtown checks in `vr/test/e2e/downtown.mjs`, the places checks in `vr/test/e2e/places.mjs` and the academy checks in `vr/test/e2e/academy.mjs` use the same constant.

| Budget (`BUDGET` in `run.mjs`) | Limit | Measured (the 0.4.0 build run unless marked 0.5.0; from that release's test run, not re-run for this document) |
|---|---|---|
| VR draw calls (both eyes) | 60 | 32 at the start, 46 in a battle, 48 in a delivery (the heaviest), 34 in the event, 34 with a place panel open, 20 in a lesson with the table |
| VR triangles (both eyes) | 80,000 | 44,144 at the start, 43,548 in a battle, 44,832 in a delivery, 44,576 in the event, 43,992 with a place panel open, 43,120 in a lesson with the table |
| Desktop draw calls and triangles | 30 and 40,000 | 11 and 21,868 at the start; 7 and 21,314 with the academy board open (the places checks also hold a place panel within these limits) |
| 0.5.0 scenes (the same budgets) | 60 draw calls, 80,000 triangles in VR | Heaviest VR scene: a Frosty Harbour battle, 56 of 60 draw calls, about 43,000 triangles; per district from the spawn on desktop: Downtown 9 calls and about 21,800 triangles, Sunset Shore 4 and 15,700, Frosty Harbour 9 and 20,700, Lightning Hills 9 and 19,700 |
| 0.7.0 scenes in the six new districts (software rendering, both eyes; build agent's figures, not re-run for this document, not headset figures) | 60 draw calls, 80,000 triangles in VR | The highest is Coral Deep's event at 50 draw calls and 51,080 triangles; every city, battle and event scene in the six districts was within the limits |
| Our own CPU time per frame (desktop start) | 4 ms | not reported for 0.4.0 (1.40 ms in the 0.2.0 run) |
| Texture bytes uploaded per judged note in a battle | 400,000 | about 216,000 (1.94 MB in 18 uploads for 9 notes) |
| Texture bytes uploaded while the pointer sweeps over menu buttons | 0 | 0 |
| Texture bytes uploaded by one academy page turn (`academyUploadBytesPerPress`) | 2,820,000 | about 2.81 MB (one repaint of the 893 by 788 board) |

These run in headless Chromium with software rendering, so the frame time in those runs says nothing about a headset, and the limits are "generous for a Quest" by the test's own comment, not derived from device measurements. The counts vary a little from run to run (a delivery's destination changes what is in view). The built script is 1,046 KiB in 0.8.0 (981 KiB in 0.7.0, 925 KiB in 0.6.0, 891 KiB in 0.5.0 and 840 KiB in 0.4.0), plus the separate online worker file. A district swap took 7 to 22 ms and sending the new textures took about 8 ms more, both in software rendering. The only device target is 72 fps on Quest 2, which has not been measured on any device. Replacing these limits with ones set from real measurements is part of the 0.1.1 phase in [ROADMAP.md](ROADMAP.md).

## 7. Input abstraction

Two sources feed one set of game actions.

| Source | Class | What it gives |
|---|---|---|
| Touch controllers | `Controllers` (`vr/src/xr/controllers.ts`) | For each hand: a target-ray pose and a grip pose, button states with edge detection (`justPressed`), thumbstick axes, haptic pulses, and a pointer ray drawn on the pointing hand only. Buttons follow the standard WebXR gamepad layout: trigger 0, grip 1, thumbstick press 3, A or X 4, B or Y 5. Thumbstick axes are read from positions 2 and 3, or 0 and 1 if the runtime reports only two. |
| Keyboard and mouse | `DesktopControls` (`vr/src/desktop/controls.ts`) | Held-key axes for movement, a queue of one-shot actions (place, break, interact, menu, debug, accept, reject), mouse-look deltas (pointer lock, or drag to look when lock is refused) and the mouse position for aiming when the mouse is free. |

`Game` turns both into the same things: `interact()`, `Building.place()` and `break()`, `Game.action(id)` for every button on every panel or dialog, and `Battle.press(lane)`. `action` offers an id to each feature in turn until one answers it. `interact()` (A or X in VR, E, Enter or Space on desktop) presses the button on the talk panel of the nearest character: a rival's or the boss's battle, DJ Zone's event, Pizza Pat's fee page, Stylist Sky's wardrobe, a place's Visit button; after a battle it is Continue. With no character panel showing and the player at the node with no block waiting, it takes the node key or puts it back (`Game.interact`). The wardrobe and the other panels are pressed with the pointer: the controller ray and trigger in VR, the crosshair or free mouse and a click on desktop.

The pointing hand (`Controllers.pointerHand`) is the main hand if its controller is tracked, and otherwise the other controller. It aims the ray, presses panel buttons, places and breaks blocks, confirms with A or X, and receives the block haptics. With no controller there is no ray and no building, and the "pick up your controllers" panel appears. Snap turning and the teleport aim still follow the settings: in smooth mode only the main-hand stick turns.

A pointer ray comes from the pointing controller in VR and from the camera (crosshair) or the mouse on desktop (`vr/src/app/pointer.ts`). `Pointer.pickPanel` tests the ray against the panels that are interactive right now, nearest first. If it hits a panel button the click runs that button's action; otherwise the ray is used for building. So the same code serves VR and desktop.

On desktop, when the mouse is not captured, the first click asks the browser to capture it and does nothing else. If the browser has refused capture, a click works at once (it places or breaks a block).

Three touch inputs are not buttons. In VR, while the hut's panel is open, a hand (either controller tip, 0.06 m in front of the grip) within `DIE_TOUCH` (0.3 m) of the hut's big die's surface rolls it, and must move 0.45 m away before it can roll again; a hand within `KEY_GRAB` (0.25 m) of the node key's hook takes the key, and the same touch hangs it back (`PlacesFeature.update`). Both also have a button (Roll, and "Take the node key" on the node panel). The third is the academy's GO plate (`AcademyFeature.touchGo`): a hand tip within 0.12 m presses GO or Next and must move 0.22 m away before pressing again; it also has the board's Next button, and A, X, E, Enter or Space turn the page too (`Game.interact` asks `AcademyFeature.goAllowed`). While a lesson is open `Pointer` does not build.

Two details matter for dancing. On desktop a lane key calls `Battle.press` straight from the key event, so the press is judged at the moment it happened, not at the next frame. In VR the pads are checked once per frame (`Battle.touch`), so a touch is judged up to one frame late (about 14 ms at 72 Hz), well inside the 80 ms perfect window. A pad counts one touch each time a controller tip comes within 0.12 m of its centre (`TOUCH_RADIUS` in `vr/src/game/padLayout.ts`), and must move beyond 0.16 m before it can count again. The controller tip is a point 0.06 m in front of the grip (`TIP_OFFSET`).

## 8. Audio timing

`AudioEngine` (`vr/src/audio/audio.ts`) is created at startup but the browser audio context is only created from a user gesture (Enter VR or Play on this screen).

Music: the Downtown groove at 112 BPM is data (`DOWNTOWN_SONG`: bass pattern, eight bar roots, kick pattern). Sixteenth-note steps are scheduled ahead of time: every frame, all steps that fall within the next 0.3 s (`LOOKAHEAD`) are given exact start times on the audio clock, so a long frame cannot leave a gap. The schedule therefore does not depend on frame timing. If the page stalls and the schedule falls more than 0.1 s behind, it skips ahead rather than playing a burst.

Clock: game time comes from a `PausableClock` (`vr/src/audio/clock.ts`). While the audio context is running, its clock is the source; until it runs (blocked or not started), the page clock is. The source is locked for the duration of a battle so it cannot change mid-song, and switching sources never makes game time jump. Pausing freezes game time and fades the music to silence, but does not suspend the audio device, so menu clicks still sound. A pause in a battle therefore freezes the song position and the arrows together, and nothing is missed while paused; resuming continues from the same game time.

Battle timing: a battle starts on the next bar line at least 1.2 s ahead (`nextBarStart`), so it begins on the downbeat of the music. All note times are compared with "heard time": game time minus the output latency the browser reports (`outputLatency`, or `baseLatency` if that is missing). The idea is that a note counts as hit when its beat is heard, not when it is computed. Whether the reported latency is right on a Quest is unverified and is part of the device checklist.

Mixing: master gain 0.3; music gain 0.35 in the city and 1 in a battle, eased over about 0.2 s. Sound effects (hit, miss, click, block, win, coin) are short oscillator or noise bursts. The coin sound exists but nothing plays it yet.

## 9. Save format

Modules: `vr/src/save/schema.ts` (format and validation), `vr/src/save/profiles.ts` (the three slots) and `vr/src/save/store.ts` (storage). Key: `blocktown-groove-vr-v1` in `localStorage` (the key name is kept from 0.1.0). The JSON object is `{ fmt: 7, lang, cur, slots: [Profile | null, Profile | null, Profile | null], chest: Chest | null }`. It is separate from the 2D game's save.

Top level:

| Field | Type and range | Default | Notes |
|---|---|---|---|
| `fmt` | integer, 7 | 7 | Format number. Higher than 7 counts as a newer version (see below). 1 to 6 are converted. |
| `lang` | `"en"` or `"et"` | from the browser | Language of every string. Shared by all players. |
| `cur` | integer 0 to 2 | 0 | The slot played last. |
| `slots` | list of exactly 3, each a profile or `null` | `[null, null, null]` | A fresh game has no player; one is made when play begins. |
| `chest` | `{ w: [4 whole numbers 0 to 7], c: whole number }` or `null` | `null` | The buried chest: four word numbers and its coins (clamped to 21,000,000). It belongs to the device, so every player on this browser can dig it up if they know the words. A malformed chest is dropped, noted as `chest`, and the original text is backed up first. |

A profile (all fields are checked one by one):

| Field | Type and range | Default | Notes |
|---|---|---|---|
| `ni` | integer 0 to 15 | 0 | Index of the preset name (16 names; no typed names). |
| `look.skin`, `hair`, `hairc`, `shirt`, `pants` | indexes into the 2D creator's palettes (skin 6, hair style 4, hair colour 8, shirt 8, pants 6) | 0, 1, 0, slot number, 0 | The shirt of a new player follows the slot number. |
| `settings.posture` | `"standing"` or `"seated"` | `"standing"` | VR only. Settings now belong to each player. |
| `settings.move` | `"teleport"` or `"smooth"` | `"teleport"` | VR only. |
| `settings.turn` | 30 or 45 | 30 | Snap turn step in degrees. VR only. |
| `settings.vignette` | boolean | true | Darken the edges while walking smoothly. VR only. |
| `settings.hand` | `"right"` or `"left"` | `"right"` | Main hand. VR only. |
| `teamPay` (on the profile) | `{ day, n }`: `day` -1 or a whole day, `n` 0 to 5 | `{ -1, 0 }` | Team-goal payouts today (0.8.0 second round; the format stays 7): at most `TEAM_DAILY` (5) a player and day, counted on the Downtown places' day, which cannot go backwards (`teamPayLeft`, `teamPaid` in `game/room.ts`) |
| `settings.online` | boolean | false | Online play is switched on for this player (0.8.0, format 7). Missing means off. Switched off on load, and listed as `settings.online`, if the key below is not usable. |
| `sk` (on the profile, not in `settings`) | 64 lowercase hex digits for a number from 1 to the curve order minus one, or `null` | `null` | The signing key (0.8.0), made from `crypto.getRandomValues` the first time online play is switched on. Kept only here and in the signing worker, never shown or sent (only signatures are), and gone when the player is deleted. A bad key is dropped and listed as `sk`. |
| `settings.drive` | boolean | false | Experimental driving is switched on (0.6.0). Optional: it did not need a format change in 0.6.0. A wrong type resets it and lists `settings.drive`. Where the cars stand is not saved. A 0.5.0 build drops this key when it saves, which only switches driving off. |
| `coins` | whole number, 0 to 21,000,000 | 0 | Larger values are clamped to 21,000,000, not reset. |
| `blocks` | whole number, clamped to 1,000,000 | 10 | Blocks in hand. A new player gets 10 (the 2D rule). |
| `d` | integer 0 to 9 | 0 | The district the player is in (0 Downtown, 1 Sunset Shore, 2 Frosty Harbour, 3 Lightning Hills, 4 Neon Night, 5 Cloud Harbour, 6 Desert Circuit, 7 Volcano Valley, 8 Coral Deep, 9 Star Station). A district that is not open to this player (its predecessor's boss not beaten) is reset to 0 and listed as `d`. Where in the district is not saved: play starts at the district's spawn. A tour is never saved. |
| `placed` | record with one key per district (`down`, `shore`, `frost`, `hills`, `neon`, `cloud`, `desert`, `volcano`, `coral`, `star`), each a list of `[x, y, z]` cells | ten empty lists | Format 5 made it a record; format 6 adds the six new keys (a missing key is an empty list). One list per district, as the 2D game keeps its builds per district. Earlier formats had one list, which becomes `placed.down`. Each list: `x` 0 to 119, `y` 0 to 7, `z` 0 to 87, whole numbers only. Duplicates and out-of-range cells are dropped, at most 2000 are kept per list (a wrong list is listed as `placed.<id>`). Written from the live block grid of the district on show on every save, and written back before travelling. On load the game also drops cells the placement rules would refuse now (inside buildings, on reserved tiles including the spawn, or floating) and gives each one back to `blocks` (this includes a 0.4.0 block on the Downtown ferry landing, which is reserved from 0.5.0); the start screen then shows the "damaged values" notice. |
| `items.<piece>` | booleans, fifty pieces (five a district, in district order; the pieces of Sunset Shore to Lightning Hills first): `cap`, `shades`, `jacket`, `shoes`, `crown` (Downtown); `straw`, `lei`, `palm`, `sandals`, `shell` (Sunset Shore); `beanie`, `scarf`, `parka`, `skates`, `icecrown` (Frosty Harbour); `miner`, `keyneck`, `vest`, `boots`, `blockcrown` (Lightning Hills); then `glowcap`, `specs`, `lightj`, `glowkicks`, `neoncrown` (Neon Night); `aviator`, `goggles`, `flightj`, `windboots`, `skycrown` (Cloud Harbour); `rhelmet`, `dscarf`, `racesuit`, `dshoes`, `suncrown` (Desert Circuit); `lavahat`, `heatgog`, `ashcoat`, `lavaboots`, `firecrown` (Volcano Valley); `divecap`, `divemask`, `wetsuit`, `fins`, `pearlcrown` (Coral Deep); `spacehelm`, `starvisor`, `spacesuit`, `moonboots`, `starcrown` (Star Station) | false | The pieces won by dancing and by each district's event. |
| `owned.phones`, `cape`, `pack`, `party`, `visor` | booleans | false | The five shop pieces bought. |
| `owned.hoodie`, `gown`, `medal`, `sash`, `laurel`, `starcape` | booleans | false | The six academy pieces, given when a course is finished (in course order). A finished course always owns its piece: it is filled in on load if missing (it pays nothing and never takes a piece away). |
| `acad` | list of exactly 6 whole numbers, each 0 to 127 | six zeros | Block Academy progress: one number per course, one bit per lesson passed (bit 0 is lesson 1). A wrong-shaped list is reset and listed as `acad`; a course whose value is not a whole number 0 to 127 is reset (a larger whole number keeps its low 7 bits) and listed as `acad.<n>`. |
| `wear.<piece>` | boolean for each of the sixty-one pieces | true | Whether a piece is worn; it only matters once the piece is had. |
| `done.<rival>` | booleans: `r1`, `r2`, `r3`, `boss`, `s1`, `s2`, `s3`, `sboss`, `f1`, `f2`, `f3`, `fboss`, `h1`, `h2`, `h3`, `hboss`, and `e1` to `e3`, `eboss`, `k1` to `k3`, `kboss`, `d1` to `d3`, `dboss`, `w1` to `w3`, `wboss`, `u1` to `u3`, `uboss`, `x1` to `x3`, `xboss` (forty in all) | false | Rivals and bosses beaten in the story. |
| `best.<rival>` (the same forty ids) | whole numbers, clamped to 1,000,000 | 0 | Best score per rival's song. |
| `node.height` | whole number, clamped to 1,000,000 | 0 | Chain height: accepted blocks. |
| `node.pending` | integer 0 to 12 | 0 | Blocks waiting to be checked. |
| `node.rejected` | integer 0 to 1,000,000 | 0 | Rejected blocks. |
| `node.d`, `node.x`, `node.y` | district 0 to 9; `x` 1 to 58, `y` 1 to 42 | 0, tile (32, 21) (`NODE_HOME`) | Where the node stands: its district and tile. Checked on load: a position read only in part, a district not open to the player, or a tile where the node cannot stand (not open ground, or reserved) sends the node home to its first place in Downtown and lists `node.tile`. |
| `node.carry` | boolean | false | The node is being carried and stands nowhere. |
| `crownSeen.<district id>` | record of ten booleans | each true if that district's boss is beaten and the field is missing | The "district complete" page of each district has been shown. Earlier formats had one boolean, which becomes `crownSeen.down`. |
| `fun.mine` | `{ day, left, t, n }`: `day` -1 or a whole day, `left` 0 to 12, `t` 8 to 50, `n` whole number | -1, 12, 30, 0 | The hut: the day of the last roll, rolls left that day, the target and the rolls since the last find. |
| `fun.vault` | day, -1 or a whole day | -1 | The day the vault was last opened. |
| `fun.lane` | whole number from -1 to 12 | -1 | Coins in the open Lightning lane, or -1 when none is open. |
| `fun.notes` | `{ day, n }` | -1, 0 | The day and how many forged stamps were found that day. |
| `fun.cody` | day | -1 | The day Cody was last answered. |
| `fun.nos` | whole number | 0 | How many times Cody was told no (the third earns Scam Spotter). |
| `fun.tried` | integer 0 to 63 | 0 | One bit per place done at least once, in the order hut, chest, vault, kiosk, board, Cody (VR only, for the Goals page). |
| `fun.maxDay` | day | -1 | The latest day this player has seen; an earlier clock counts as this day (VR only). |
| `fun.paid` | 0 or 1 | 0 | A normal-way kiosk purchase was paid and its 5 blocks are still to come (VR only). |

Validation rules (`validateSave`, `validateProfile`, `parseSave`, `SaveStore.load`):

- A missing field gets its default and is not reported.
- A field with the wrong type or an out-of-range value is replaced by its default; the field's name is added to the issues list and the start screen shows "Some saved values were damaged and have been reset." Other fields are kept. Counts that are only too large (blocks, best scores, chain height, coins) are clamped, not reset.
- If a player slot or the chest had to be dropped or repaired, the original text is backed up first.
- Unknown extra fields are dropped the next time the game saves, because the save is rebuilt from the known fields.
- Formats 1 to 6 are converted as follows. Format 6 (0.7.0) and format 5 are read as format 7: nothing changes shape, every player has online play off and no key; they count as converted, so the original text is copied to a backup key once (`vr/test/fixtures/save-0.7.0.json` is a real 0.7.0 save). A backup of an unreadable save is a copy of its text, so it can still hold the keys of players who were deleted later. Format 5 (0.5.0 and 0.6.0) is read as format 6: nothing changes shape, the six new districts simply have no placed blocks, no pieces, no beaten rivals and no crown pages seen; it counts as converted, so its original text is copied to a backup key once and the new format is written once at start (`vr/test/fixtures/save-0.5.0.json` and `save-0.6.0.json` are real saves). Format 4 (0.4.0) is read as format 5: its one placed list becomes `placed.down`, the player is in Downtown (`d` 0), the node's tile is read with its district Downtown, and `crownSeen` becomes a record; it counts as converted, so its original text is copied to a backup key once and the new format is written once at start (`vr/test/fixtures/save-0.4.0.json` is a real 0.4.0 save). Format 3 (0.3.0) is read as format 4 with no lessons passed and the academy pieces not owned; it counts as converted, so its original text is copied to a backup key once and the new format is written once at start (`vr/test/fixtures/save-0.3.0.json` is a real 0.3.0 save). Format 2 (0.2.0) is read as format 3 with no places played and no chest. It counts as converted: its original text is copied to a backup key once and the new format is written once, at start (`vr/test/fixtures/save-0.2.0.json` is a real 0.2.0 save used by the tests).
- Format 1 (0.1.0, one player) is converted by `migrateV1` into slot one with nothing lost: settings, coins, blocks (kept as they were; 20 if missing), placed blocks, node, the Neon Cap (now `items.cap`), a win against Sam (now `done.r1`) and his best score (`best.r1`). Name and look are the defaults. The original text is first copied to a backup key and the converted save is written once, at start.
- Text that is not JSON (`json`) or is not an object with an integer `fmt` of at least 1 (`shape`) is unreadable. Before anything can replace it, it is copied to `blocktown-groove-vr-v1-backup-<milliseconds since 1970>`, a new game starts, and the start screen says the old save was kept.
- A backup of the same text is never made twice, and only the newest 3 backups are kept (`MAX_BACKUPS`).
- A save with `fmt` greater than 5 (`newer`) is left exactly as it is: no backup, no writes. The game starts with defaults, the start screen says that nothing will be saved so the newer save stays safe, and saving stays off for that page load.
- If the backup cannot be written, or storage is missing or blocked, saving is switched off for that page load (`SaveStore.blocked`, `failing`). The start screen says saving failed, and at most once every 30 s a toast repeats it if the game tries to save.
- Two tabs: the store remembers the exact text it last read or wrote. Before every write it compares that with what is stored; if another tab changed it, the write is refused (`conflict`), saving stops in this tab and a toast says the game is open in another tab. When a `storage` event arrives for the save key and this tab has nothing unsaved and no battle running, it takes the other tab's progress instead (keeping its own current player) and says so. If the other tab deleted this tab's player, or left a save this tab cannot read, this tab keeps playing and stops saving (`holdForOtherTab`), with the same warning.
- Saving is debounced by 250 ms after changes, and happens at once after a battle result and when leaving play. On `pagehide` it writes only if something is unsaved, so a tab with nothing to save never overwrites another tab's progress. Writing the JSON can fail (storage full); the failure is reported the same way, and a later successful write clears the flag.

Compatibility rule for the future: adding an optional field with a default needs no format bump. Anything that changes the meaning of an existing field needs the next `fmt` and a migration, because an older app that meets a newer `fmt` plays without saving and leaves the save untouched. The number went up to 3 because the chest holds coins, to 4 because the academy's progress and pieces are worth something (coins earned, pieces worn), to 5 because the placed blocks change shape (a record per district, which 0.4.0 would reset) and the node's district, the pieces and the crowns are worth keeping, and to 6 because 0.6.0 would read a format 5 save made by 0.7.0 and drop the new districts' progress the next time it saved (so a save played in 0.7.0 does not go back to 0.6.0, which leaves a format 6 save alone), and to 7 because 0.7.0 would drop the signing key the next time it saved and a player's published scores and builds are tied to it (so a save played in 0.8.0 does not go back to 0.7.0): an older build must leave such a save alone instead of dropping them and saving over them.

## 10. Internationalisation

All visible text lives in `vr/src/i18n/strings.ts`: an English table (`en`, declared `as const`, which defines the `StringKey` type) and an Estonian table (`et: Record<StringKey, string>`). Placeholders are `{0}`, `{1}` and so on (`format` in `vr/src/i18n/i18n.ts`). The language is taken from the save; for a new player it is the first language in `navigator.languages` that is Estonian or English, otherwise English.

Rules enforced by tests (`vr/test/unit/misc.test.ts`): both tables have the same keys, no value is empty, and each key has the same placeholders in both languages. The compiler also rejects a missing Estonian key. Strings that share a key with the 2D game must read exactly as in 2D, in both languages, unless they are listed as VR's own wording (`vr/test/unit/content.test.ts`; that comparison needs `play.html` to be present). Character names are the same in both languages. Outfit piece names are looked up through `vr/src/i18n/itemNames.ts`. The Estonian wardrobe words are "Kannad" (wearing) and "Kanna" (put on).

Changing the language redraws every panel (`refreshTexts`), the desktop HUD hints, the start screen and any open dialog. Panel text is drawn from the system font, so how Estonian letters look on the headset is unverified.

## 11. The debug and test hook

`debugAllowed` (`vr/src/app/debug.ts`) is true when the URL has `?debug=1`, when the page is a `file:` URL, or when the host is `localhost`, `127.0.0.1` or `[::1]`. Only then does `main.ts` set `window.__btg` to the object returned by `Game.hook()`.

| Member | Returns or does |
|---|---|
| `snapshot()` | Mode, activity, overlay, whether in VR, frame count, head position and yaw, the current slot, name, look and language, coins, blocks, placed count, rivals beaten, best scores, pieces won, bought and worn, node state, node flaw and message, which panels are visible (the nearest talk panel, the node, the VR dialog, the wrist, the controller hint), the current battle's rival, battle state, whether the audio clock is in use, controller connection, the pointing hand, aiming hand, teleporting, pointer lock, how dark the view is, the vignette strength, the hovered button, why saving is blocked, whether there are unsaved changes, the event's seconds, outside flag and radius, the delivery's destination, seconds and whether the box is in hand, whether the wardrobe is open, what the mirror wears, whether confetti runs, the carried-pizza text, the open place and its last message, whether the node key is carried, the day (and the latest day seen), the player's place state, whether a chest is buried (and its coins), whether Cody is in town, whether the die is tumbling, which note is forged, Cody's trick and whether the key is in the hand, the academy's open course, message, page note, whether the table is shown, the board's pose, whether each hand is armed to press GO, the running lesson (course, lesson, step, wrong, mini-game state) and the board's upload count, the player's `acad` masks, and texture upload counts |
| `battleNotes()` | Battle time and every note with its time, lane and state |
| `stats()` | Smoothed frame time, CPU time, draw calls, triangles |
| `padsInRig()` | Pad centres in the VR reference space, so an emulated controller can be moved onto them |
| `buttonInRig(panel, id)` | The centre of a button on a panel (`vrDialog`, `wrist`, `node`, `sam`, `battle`, `shop`, `talk`, `place`, `board`) in the VR reference space, so a controller can be aimed at it |
| `buttonOnScreen(panel, id)` | The same button's place on the desktop screen, so a test can click it |
| `toRig(x, y, z)` | A world point in the VR reference space, so an emulated headset or controller can be placed |
| `inView(panel)` | How far a panel is from the head and how many degrees off straight ahead |
| `warp(tx, ty, faceTx, faceTy)`, `warpTo(x, z)` | Move the player to a tile or to a point |
| `look(yaw, pitch)` | Sets the desktop look angles |
| `deliverySeconds(s)` | Shortens a running delivery's time, to test a late pizza |
| `open(overlay)` | Opens a menu page directly, for screenshots |
| `setDay(d)` | Sets the day the places count with (2D day numbers), as if the clock had moved |
| `chestWords()` | The buried chest's four words, for testing digging (never shown in the game) |
| `dieInRig()`, `keyHookInRig()` | The big die and the node key's hook in the VR reference space, so a controller can be moved onto them |
| `placePanelSeen()` | Whether the open place panel is in plain view (nothing solid under or in front of it) |
| `boardSeen()` | Whether the academy board is in plain view from the eye (map solids), and its distance |
| `goInRig()` | The GO plate in the VR reference space, so a controller can be moved onto it |
| `memory()` | What the renderer holds (`renderer.info.memory`: geometries and textures), the bytes of the canvas textures in the scene, the time of the last district swap and of the last texture upload (used by the ten-round-trip test) |
| `huntSeconds(s)` | Shortens an event's time left, to test a lost run |
| `panelAt(name)` | The world position of a panel, so a desktop test can turn to it |
| `talkText()` | What the nearest character says now |
| `keyOffer()` | Whether the node key can be taken or put back now |
| `goNear(key)` | Stands 2.2 m from a character of the district on show, on free ground and facing them, in VR or on desktop |

It is not read-only: several members change the position, the view, the menu or a timer. On the public site the hook exists only with `?debug=1`.

`?debug=1` also shows the frame readout from the start: on desktop a box in the corner (the backquote key toggles it, during play only); in VR a line on the wrist panel with frame time, draw calls and triangles, refreshed about every 30 frames. The debug key is desktop only: in VR the keyboard is not read, so in a headset the readout can only be switched on through the URL. Frame time is the smoothed gap between animation frames, so 13.9 ms is 72 Hz.

## 12. How to add a feature

The patterns the code already uses, in the order you usually need them.

1. Put rules and data in a pure module first. If it needs no three.js, write it in `game/` or `world/` and unit test it in `vr/test/unit/`. If it mirrors a 2D rule or table, take it from `play.html` into the snapshot (`node scripts/make-parity-fixture.mjs` after adding the extraction to `vr/test/parity2d.mjs`) and test against it, as `vr/test/unit/content.test.ts` does.
2. Every new visible string goes in both tables of `vr/src/i18n/strings.ts`. The tests and compiler fail if one is missing or the placeholders differ.
3. A new setting: add it to `Settings` and `defaultSettings` in `vr/src/save/schema.ts`; validate it in `readSettings`; add its row to `settingsRows` and its parser to `applySettingAction` in `vr/src/app/dialogs.ts`; add its row and parser to `vr/src/ui/startScreen.ts` and `Game.setSetting`; read it where it takes effect (settings are per player: `core.profile.settings`). Extend `vr/test/unit/save.test.ts` and `dialogs.test.ts`. An optional field with a default does not need a new `fmt`.
4. A new feature with a panel or a button: write it as a class in `vr/src/app/` that implements `Feature` (`action`, `panels`, `refresh`, `reset` as needed) and takes `Core`. Add its panel size, resolution and reading distance to `PANEL_SIZES` in `vr/src/ui/panelSizes.ts`, write a paint function in `vr/src/app/worldPanels.ts` (or a page in `pages.ts`) and add it to `checkAllPanels` in `vr/test/unit/panelCheck.ts` so the layout test covers it in both languages. Construct it in `Game`, add it to the `features` list, wire its callbacks in `Game.wire()`, and handle its button ids in its `action`. A character's button comes from `StoryFeature.talk` or an activity's `talk`. Place the panel with `nearPose`, `nodePose`, `openSidePose` (`vr/src/app/placement.ts`) or `placeInFront`; never attach a panel to the camera. If it is a timed job, add it to `Activity` in `modes.ts` and let it begin and end through `ModeMachine`.
5. A new district: add its entry to `DISTRICTS` in `vr/src/game/districts.ts` (and its id to `DISTRICT_IDS`), its generator to `map.ts`, its characters and rivals to `rivals.ts`, its pieces to `items.ts`, its event to `hunt.ts`, and its strings through `scripts/make-district-strings.mjs`; then widen the save (`placed`, `crownSeen` and the rival ids read their keys from these lists), raise `SAVE_FORMAT` if an older build would lose something, and extend `districts.test.ts`, the parity fixture and `e2e/districts.mjs`. Features that keep something per district implement `district()`.
6. A new world object: add tiles or props in `layout.ts` (mark solid tiles in `fillObstacles`), add its geometry to `cityMesh.ts` so it joins the single merged mesh, and keep the placement rules in `blocks.ts` in step (`reserved` tiles).
7. A new input: add it in `Controllers` or `DesktopControls` as an event or a state, map it in `Game`, and put it in the input tables in DESIGN.md. Anything that moves the player must obey the comfort rules in DESIGN.md.
8. Before you finish: `npm run check` in `vr/`, then `npm run e2e` if you touched anything the e2e covers, then update CHANGELOG.md (Unreleased) and these documents. Do not claim device behaviour that was not tested on a device.

`game.ts` is a coordinator and should stay one: it wires features and runs the frame loop, and the rules live in the features and in `vr/src/game/`. Keep new state out of it.
