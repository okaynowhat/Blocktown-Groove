# Architecture

How Blocktown Groove VR 0.1.0 is built, and why. Everything here describes the code as it is now; file paths are relative to the repository root. For the player-facing design see [DESIGN.md](DESIGN.md), for tests [TESTING.md](TESTING.md), for building and hosting [DEPLOY.md](DEPLOY.md).

Status in one line: the app has been run only in headless desktop Chromium and in the IWER WebXR emulator (an emulated Quest 3). It has never run on a real Meta Quest headset, so nothing below about performance on a device is verified.

## 1. Purpose and constraints

Purpose: a WebXR version of the 2D game `play.html`, for Meta Quest 2 and newer in the Meta Quest Browser with Touch controllers, with a keyboard and mouse fallback on desktop. Version 0.1.0 is a first slice: Downtown, walking, block building, one dance battle (Sideways Sam), the player's node, saving, English and Estonian.

Constraints that shaped every decision:

| Constraint | Consequence |
|---|---|
| Children play it, a grown-up sets it up | No network, no accounts, no analytics, no free text. Comfort and safety rules are requirements, not options (see DESIGN.md). |
| The 2D game is a static site on GitHub Pages | The VR app is static files too, deployed to `/vr/` of the same site and also as a zip that any static host can serve. |
| Standalone headset, weak GPU (target: 72 fps on Quest 2, unverified) | Unlit materials, merged and instanced geometry, few draw calls, panels drawn only when they change. |
| Must match the 2D game's world | The city and the battle charts are generated with the 2D game's own rules and seeds, and tested against `play.html`. |
| Small team, long-lived code | Strict TypeScript, pure logic separated from rendering, one place for every string, one place for every panel size. |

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

All source is under `vr/src/`. Modules that do not import three.js (`xr/arc.ts`, `game/judge.ts`, `game/chart.ts`, `game/node.ts`, `game/progress.ts`, `game/song.ts`, `game/padLayout.ts`, `game/battleSpot.ts`, `app/placement.ts`, `audio/clock.ts`, `ui/panelSizes.ts`, `world/map.ts`, `world/layout.ts`, `world/walk.ts`, `world/blocks.ts`, `world/raycast.ts`, `save/*`, `i18n/*`, `core/rng.ts`) are plain logic and are unit tested.

| Folder | Responsibility | Key files |
|---|---|---|
| `src/` | Page boot: opens the save, creates the game, exposes the test hook only in debug mode. HTML shell with the content security policy and all CSS. | `main.ts`, `index.html` |
| `app/` | The coordinator. Owns the scene and the frame loop, mode and overlay state, input routing, battle and node flow, saving. Also the player rig, pause-menu models, world panel drawings, where panels are placed in the world, and the debug readout. | `game.ts` (about 1,200 lines), `player.ts`, `dialogs.ts`, `worldPanels.ts`, `placement.ts`, `debug.ts` |
| `world/` | Everything about the city: map generation, layout into building boxes, obstacles and reserved tiles, walking collision (including getting out of a wall and finding a free spot), the placed-block grid and its ray, meshing, sky, figures, the node machine. | `map.ts`, `layout.ts`, `walk.ts`, `blocks.ts`, `raycast.ts`, `cityMesh.ts`, `blockMeshes.ts`, `sky.ts`, `figure.ts`, `nodeMachine.ts`, `palette.ts` |
| `game/` | Rules that do not depend on the 3D scene: chart generator, judging and grades, the song pattern, node rules and chain rewards, battle rewards, rival data, where the dance pads go and where a battle fits. Plus the 3D battle (state, track view, score board). | `chart.ts`, `judge.ts`, `song.ts`, `node.ts`, `progress.ts`, `rivals.ts`, `padLayout.ts`, `battleSpot.ts`, `battle.ts`, `battleView.ts`, `battleHud.ts` |
| `audio/` | Web Audio synth, music scheduling, and the pausable game clock. | `audio.ts`, `clock.ts` |
| `xr/` | VR session start, Touch controllers, teleport arc maths and its visuals, comfort vignette and fade. | `session.ts`, `controllers.ts`, `arc.ts`, `teleportView.ts`, `comfort.ts` |
| `desktop/` | Keyboard, mouse look (pointer lock with a drag fallback), mouse aiming. | `controls.ts` |
| `ui/` | Canvas-texture panels with hit-testable buttons, the size and reading distance of every panel, the dialog model drawn either as a panel or as HTML, the flat start screen, the desktop HUD, colours. | `panel.ts`, `panelSizes.ts`, `dialog.ts`, `htmlDialog.ts`, `startScreen.ts`, `hud.ts`, `theme.ts` |
| `i18n/` | Every visible string in English and Estonian, formatting, language detection. | `strings.ts`, `i18n.ts` |
| `save/` | Save format, validation, safe storage, and the two-tab check. | `schema.ts`, `store.ts` |
| `render/` | A geometry builder that merges boxes and quads into one vertex-coloured geometry, and the shared unlit materials. | `geometry.ts`, `materials.ts` |
| `core/` | The 2D game's seeded random number generator. | `rng.ts` |

Build and test files: `vr/scripts/build.mjs`, `vr/test/unit/*.test.ts`, `vr/test/unit/parity.ts`, `vr/test/unit/panelCheck.ts`, `vr/test/fixtures/downtown-parity.json`, `vr/test/e2e/run.mjs`, `vr/test/e2e/iwer-entry.ts`, `vr/test/e2e/panels-entry.ts`.

## 4. Frame loop and state machine

### Frame loop

`Game` (`vr/src/app/game.ts`) registers `renderer.setAnimationLoop`. In a VR session the browser calls it at the headset's rate; otherwise at the display's rate. Each call to `frame(time)`:

1. Starts the frame statistics and computes `dt` in seconds, capped at 0.1 s so a long stall cannot throw the player across the map.
2. In VR: updates the rig matrix, asks three.js to update the camera from the headset, places the player at the spawn on the first XR frame only, then reads both controllers. On desktop: applies the mouse-look angles to the camera.
3. Reads the head position and calls `audio.update()`, which schedules upcoming music notes.
4. If the mode is not `start`, runs `updatePlay(dt)` (below).
5. Updates the characters (they idle and turn to face the player; name labels are hidden beyond 30 m), moves the sky dome to the player's position, updates the comfort vignette and fade (and the dimming when the head is inside something solid), and updates the HUD or wrist panel.
6. Renders, records draw calls and triangles, and, if the debug readout is on, shows it.

`updatePlay(dt)`:

1. In VR, counts how long no controller has been tracked; after 1.5 s it shows a "pick up your controllers" panel in front of the player, and hides it when a controller returns.
2. Reads global input: in VR the B/Y button (menu) and A/X on the pointing hand (interact); on desktop the queued key and mouse actions and the look delta.
3. If no overlay (menu, settings, language, break, paused) is open: runs `updateBattle` in battle mode or `updateCity` (movement, then proximity of Sam, the other characters and the node) otherwise, and counts play time. After 20 minutes (`BREAK_MINUTES`) in `play` mode it opens the break overlay and restarts the count. Time with a menu open is not counted. Time in a battle is counted, but the break waits and opens on the first frame back in `play` mode.
4. If an overlay is open: hides the build outlines. Nothing in the world advances.
5. Always: updates the pointer (panel hit-test first, then building), the teleport arc, and the toast timer.

### Modes and overlays

There are two independent pieces of state.

| State | Values | Meaning |
|---|---|---|
| `mode` | `start`, `play`, `battle` | `start`: the flat start screen is showing and the world is idle. `play`: walking, building, talking. `battle`: a dance battle is running or showing its result. |
| `overlay` | none, `menu`, `settings`, `language`, `break`, `paused` | A dialog is open. While one is open the world does not advance and game time is frozen. |

Transitions as coded:

| From | Event | To | Where |
|---|---|---|---|
| `start` | "Play on this screen" | `play` (desktop) | `playOnScreen` |
| `start` | "Enter VR" and the session starts (a second click while it starts is ignored) | `play` (VR) | `enterVr` |
| `play` | "Start the dance battle" (button, E, A/X near Sam) and `findBattleSpot` finds room | `battle` | `startBattle` |
| `play` | the same, but no direction has room | stays `play`, "no room to dance" message | `startBattle` |
| `battle` | song ends | result shown, rewards applied, save flushed | `onBattleResult` |
| `battle` | Continue (button, A/X, E) | `play` | `endBattle` |
| `play` or `battle` | menu key, B/Y, Menu button | same mode, overlay `menu` | `openOverlay` |
| any, no overlay | headset taken off, system menu, page hidden | same mode, overlay `paused` | `pauseForInterruption` |
| `play` | 20 minutes of play | overlay `break` | `updatePlay` |
| any | Exit (menu), or the VR session ends (at any moment, also during a teleport fade or a battle) | `start`, battle ended, fade and pending teleport cleared, save flushed | `leavePlay`, `stopTeleport` |
| desktop | pointer lock lost (for example Esc) | overlay `menu` | `onLockChange` |

Sitting or standing cannot be changed while a battle is active: the settings page hides that row and says it can be changed after the battle (`inBattle` in `vr/src/app/dialogs.ts`, and a guard in `Game.action`), because the pads are placed from the head height at the start.

Inside a battle, `Battle` (`vr/src/game/battle.ts`) has its own phases: `off`, `playing`, `result`.

### What a battle frame does

`updateBattle` reads the controller tips (VR), asks `Battle.touch` which pads they are inside, then `Battle.update(dt)`, which marks notes that went past as missed, moves the rival's pose, moves the arrows, updates the score board's small parts if something changed, and returns the result once when the song ends. On the result, `applyBattleResult` (`vr/src/game/progress.ts`) updates coins, blocks, wins, best score, the Neon Cap and the node's waiting blocks.

Where a battle happens: `startBattle` asks `findBattleSpot` (`vr/src/game/battleSpot.ts`) for a direction. It tries the direction the head faces first, then 30 degrees either way, and so on up to 180 degrees, looking along a strip about 1.5 m wide for room for the pads, the lanes (up to 4 m) and the rival (0.7 m beyond the lanes). It takes the first direction with at least 3 m of lanes, otherwise the one with the longest lanes of at least 2 m, otherwise it returns nothing and the game shows the "no room to dance" message. On desktop the view is turned to that direction. In VR the player's head is not turned, so the battle can face a different way from where they look; nothing yet tells a VR player to turn round (an open item in ROADMAP.md).

## 5. Building the 3D city from the 2D rules

The 2D game generates Downtown as a 60 by 44 grid of tiles from a seeded random number generator (`genDown` in `play.html`). The VR app does the same thing in `vr/src/world/map.ts` (`genDowntown`, seed 77, the same linear congruential generator in `vr/src/core/rng.ts`) and gets the same grid.

Why not make a separate 3D city: players of both versions share a mental map (streets, the stage, Sam's corner, the start position), and the 2D rules are the specification for the nine districts that are still to come. Reusing them means a district costs a generator and a palette, not a redesign.

How a tile grid becomes a 3D scene (`vr/src/world/layout.ts`, `vr/src/world/cityMesh.ts`):

| Step | Rule |
|---|---|
| Scale | One tile is 2 m (`TILE`). X runs east, Z runs south. |
| Ground | Water, grass, road, pavement and the checkered stage become flat quads, with a small brightness variation per tile so large areas do not look flat. Dashed lines run down the road centres. |
| Buildings | Building tiles are grouped by city block and by the 2D game's colour zone (`buildingColorIndex`). Each group becomes a tower; a group at least four tiles deep is split once front to back. Height is 2 to 5 floors of 3 m (6 to 15 m), chosen by a hash of the tile position, so it is the same on every run. Heights are a VR invention: the 2D game is flat and has none, so they are not parity tested. |
| Props | Trees (4 m), two speaker stacks (2.6 m) and the node (1.4 m) mark their tile as solid. |
| Reserved tiles | The spawn, the node and the tiles where characters stand (`layout.reserved`) never receive placed blocks. |
| Characters | Sam, DJ Zone and Stylist Sky stand on the 2D game's block corners (`cornerTile`). The spawn is tile (30, 21) and the node two tiles east, as in the 2D game. |
| Edge | The outermost ring of tiles is water, and four large water strips extend about 290 m past the map edge, beyond the fog. |

Parity with the 2D game is tested in two ways. `vr/test/unit/map.test.ts` and `vr/test/unit/chart.test.ts` compare the whole tile grid with `genDown`, and every note of Sam's chart with `genNotes`, by extracting those functions from `play.html` as text and running them (`vr/test/unit/parity.ts`). `vr/test/unit/fixture.test.ts` compares the same two things with a committed snapshot of the 2D output, `vr/test/fixtures/downtown-parity.json`, and also checks that the snapshot still equals `play.html` when that file is present. So when the app is copied somewhere without `play.html`, the parity checks against the snapshot still run and a notice is printed; only the live comparison with `play.html` is skipped. The battle's timing windows, groove meter steps and win rule were checked against `play.html` by reading it; there is no automated test for those.

## 6. Rendering and performance budget

Approach: no lights, no shadows. Materials are unlit (`MeshBasicMaterial`) with colours baked into vertices, and each face has a fixed brightness (`SHADE` in `vr/src/render/geometry.ts`: top 1, south 0.94, west 0.88, east 0.78, north 0.7, bottom 0.55) so blocks still read as solid. Linear fog runs from 45 m to 190 m. Anti-aliasing is on. The camera's near plane is 0.1 m (`NEAR_PLANE` in `vr/src/app/player.ts`); road markings are lifted 0.03 m above the ground (`MARK_Y` in `vr/src/world/cityMesh.ts`) so they do not flicker against it. In VR, fixed foveated rendering is set to its maximum (`renderer.xr.setFoveation(1)` in `vr/src/xr/session.ts`) to make the edges cheaper; whether that looks acceptable on a real headset is unverified.

| What | How | Draw calls |
|---|---|---|
| The whole static city (ground, roads, buildings, windows, trees, speakers, sea) | Built once at startup into a single merged vertex-coloured mesh by `GeometryBuilder` | 1 |
| Sky | A gradient dome and one merged mesh of 14 blocky clouds, repositioned to the player each frame | 2 |
| Placed blocks | One `InstancedMesh` with room for 2000 instances, rebuilt only when a block is placed or broken | 1 |
| Battle arrows | One `InstancedMesh`, one instance per note; hidden ones are scaled to zero | 1 |
| Everything else | Characters (one mesh each), the node, four pads and their arrow marks, the lane rails, outlines, controller models, the teleport arc | one each |
| Panels | A flat quad with a canvas texture, drawn only when its content changes, then uploaded; hovering a button moves a highlight quad and redraws nothing. Name labels are mipmapped and hidden beyond 30 m. Panels out of use are hidden. | one each while visible |
| Battle score board | The board's background is drawn once. The score, the combo, the three feedback words and the hint are separate small textures and quads that are shown or hidden or redrawn when they change; the groove meter is plain meshes. A hit therefore uploads a small texture, not the whole board (`vr/src/game/battleHud.ts`). | a handful |

Panel sizes, resolution and the distance each is read from are in one table, `PANEL_SIZES` in `vr/src/ui/panelSizes.ts`. A layout check (`vr/test/unit/panelCheck.ts`) paints every panel in both languages and fails if text leaves its panel, overlaps, or has capital letters under 0.9 degrees tall at that distance.

Other budget-minded choices: module-level reusable vectors and arrays in the frame loop and ray code, preallocated teleport buffers, a fingerprint check so HUD and wrist strings are rebuilt only when a value changes, and the desktop pixel ratio capped at 2. These are written to avoid per-frame garbage; garbage and heap use have not been measured.

What is measured, and by which test: `vr/test/e2e/run.mjs` has a `BUDGET` constant at its top and fails if a budget is exceeded.

| Budget (`BUDGET` in `run.mjs`) | Limit | Measured in the run on 2026-12-14 |
|---|---|---|
| VR draw calls, at the start and in a battle (both eyes) | 60 | 26 at the start, 44 in a battle |
| VR triangles (both eyes) | 80,000 | 42,780 at the start, 42,856 in a battle |
| Desktop draw calls and triangles at the start | 30 and 40,000 | 7 and 21,194 |
| Our own CPU time per frame (desktop start) | 4 ms | 0.91 ms |
| Texture bytes uploaded per judged note in a battle | 400,000 | about 216,000 (1.94 MB in 18 uploads for 9 notes) |
| Texture bytes uploaded while the pointer sweeps over menu buttons | 0 | 0 |

These run in headless Chromium with software rendering, so the frame time (60 ms in the same run) says nothing about a headset, and the limits are "generous for a Quest" by the test's own comment, not derived from device measurements. The only device target is 72 fps on Quest 2, which has not been measured on any device. Replacing these limits with ones set from real measurements is part of the 0.1.1 phase in [ROADMAP.md](ROADMAP.md).

## 7. Input abstraction

Two sources feed one set of game actions.

| Source | Class | What it gives |
|---|---|---|
| Touch controllers | `Controllers` (`vr/src/xr/controllers.ts`) | For each hand: a target-ray pose and a grip pose, button states with edge detection (`justPressed`), thumbstick axes, haptic pulses, and a pointer ray drawn on the pointing hand only. Buttons follow the standard WebXR gamepad layout: trigger 0, grip 1, thumbstick press 3, A or X 4, B or Y 5. Thumbstick axes are read from positions 2 and 3, or 0 and 1 if the runtime reports only two. |
| Keyboard and mouse | `DesktopControls` (`vr/src/desktop/controls.ts`) | Held-key axes for movement, a queue of one-shot actions (place, break, interact, menu, debug, accept, reject), mouse-look deltas (pointer lock, or drag to look when lock is refused) and the mouse position for aiming when the mouse is free. |

`Game` turns both into the same things: `interact()`, `placeBlock()`, `breakBlock()`, `action(id)` for every button on every panel or dialog, and `Battle.press(lane)`.

The pointing hand (`Controllers.pointerHand`) is the main hand if its controller is tracked, and otherwise the other controller. It aims the ray, presses panel buttons, places and breaks blocks, confirms with A or X, and receives the block haptics. With no controller there is no ray and no building, and the "pick up your controllers" panel appears. Snap turning and the teleport aim still follow the settings: in smooth mode only the main-hand stick turns.

A pointer ray comes from the pointing controller in VR and from the camera (crosshair) or the mouse on desktop. `pickPanel` tests the ray against the panels that are interactive right now, nearest first. If it hits a panel button the click runs that button's action; otherwise the ray is used for building. So the same code serves VR and desktop.

On desktop, when the mouse is not captured, the first click asks the browser to capture it and does nothing else. If the browser has refused capture, a click works at once (it places or breaks a block).

Two details matter for dancing. On desktop a lane key calls `Battle.press` straight from the key event, so the press is judged at the moment it happened, not at the next frame. In VR the pads are checked once per frame (`Battle.touch`), so a touch is judged up to one frame late (about 14 ms at 72 Hz), well inside the 80 ms perfect window. A pad counts one touch each time a controller tip comes within 0.12 m of its centre (`TOUCH_RADIUS` in `vr/src/game/padLayout.ts`), and must move beyond 0.16 m before it can count again. The controller tip is a point 0.06 m in front of the grip (`TIP_OFFSET`).

## 8. Audio timing

`AudioEngine` (`vr/src/audio/audio.ts`) is created at startup but the browser audio context is only created from a user gesture (Enter VR or Play on this screen).

Music: the Downtown groove at 112 BPM is data (`DOWNTOWN_SONG`: bass pattern, eight bar roots, kick pattern). Sixteenth-note steps are scheduled ahead of time: every frame, all steps that fall within the next 0.3 s (`LOOKAHEAD`) are given exact start times on the audio clock, so a long frame cannot leave a gap. The schedule therefore does not depend on frame timing. If the page stalls and the schedule falls more than 0.1 s behind, it skips ahead rather than playing a burst.

Clock: game time comes from a `PausableClock` (`vr/src/audio/clock.ts`). While the audio context is running, its clock is the source; until it runs (blocked or not started), the page clock is. The source is locked for the duration of a battle so it cannot change mid-song, and switching sources never makes game time jump. Pausing freezes game time and fades the music to silence, but does not suspend the audio device, so menu clicks still sound. A pause in a battle therefore freezes the song position and the arrows together, and nothing is missed while paused; resuming continues from the same game time.

Battle timing: a battle starts on the next bar line at least 1.2 s ahead (`nextBarStart`), so it begins on the downbeat of the music. All note times are compared with "heard time": game time minus the output latency the browser reports (`outputLatency`, or `baseLatency` if that is missing). The idea is that a note counts as hit when its beat is heard, not when it is computed. Whether the reported latency is right on a Quest is unverified and is part of the device checklist.

Mixing: master gain 0.3; music gain 0.35 in the city and 1 in a battle, eased over about 0.2 s. Sound effects (hit, miss, click, block, win, coin) are short oscillator or noise bursts. The coin sound exists but nothing plays it yet.

## 9. Save format

Module: `vr/src/save/schema.ts` (format and validation) and `vr/src/save/store.ts` (storage). Key: `blocktown-groove-vr-v1` in `localStorage`. The JSON object carries `fmt: 1`. It is separate from the 2D game's save.

| Field | Type and range | Default | Notes |
|---|---|---|---|
| `fmt` | integer, 1 | 1 | Format number. Higher than 1 counts as a newer version (see below). |
| `lang` | `"en"` or `"et"` | from the browser | Language of every string. |
| `settings.posture` | `"standing"` or `"seated"` | `"standing"` | VR only. |
| `settings.move` | `"teleport"` or `"smooth"` | `"teleport"` | VR only. |
| `settings.turn` | 30 or 45 | 30 | Snap turn step in degrees. VR only. |
| `settings.vignette` | boolean | true | Darken the edges while walking smoothly. VR only. |
| `settings.hand` | `"right"` or `"left"` | `"right"` | Main hand. VR only. |
| `coins` | integer 0 to 1,000,000 | 0 | Shown; nothing spends it yet. |
| `blocks` | integer 0 to 1,000,000 | 20 | Blocks in hand. |
| `placed` | list of `[x, y, z]` cells | empty | `x` 0 to 119, `y` 0 to 7, `z` 0 to 87, whole numbers only. Duplicates and out-of-range cells are dropped, at most 2000 are kept. Written from the live block grid on every save. On load the game also drops cells the placement rules would refuse now (inside buildings, on reserved tiles including the spawn, or floating) and gives each one back to `blocks`; the start screen then shows the "damaged values" notice. |
| `items.neonCap` | boolean | false | Won from Sam. |
| `wins.r1` | integer 0 to 1,000,000 | 0 | Wins against Sideways Sam (rival id `r1`). |
| `best.r1` | integer 0 to 1,000,000 | 0 | Best score against Sam. Saved, not shown anywhere yet. |
| `node.height` | integer 0 to 1,000,000 | 0 | Chain height: accepted blocks. |
| `node.pending` | integer 0 to 12 | 0 | Blocks waiting to be checked. |
| `node.rejected` | integer 0 to 1,000,000 | 0 | Rejected blocks. |

Validation rules (`validateSave`, `parseSave`, `SaveStore.load`):

- A missing field gets its default and is not reported.
- A field with the wrong type or an out-of-range value is replaced by its default; the field's name is added to the issues list and the start screen shows "Some saved values were damaged and have been reset." Other fields are kept.
- Unknown extra fields are dropped the next time the game saves, because the save is rebuilt from the known fields.
- Text that is not JSON (`json`) or is not an object with an integer `fmt` of at least 1 (`shape`) is unreadable. Before anything can replace it, it is copied to `blocktown-groove-vr-v1-backup-<milliseconds since 1970>`, a new game starts, and the start screen says the old save was kept.
- A save with `fmt` greater than 1 (`newer`) is left exactly as it is: no backup, no writes. The game starts with defaults, the start screen says that nothing will be saved so the newer save stays safe, and saving stays off for that page load.
- If the backup cannot be written, or storage is missing or blocked, saving is switched off for that page load (`SaveStore.blocked`, `failing`). The start screen says saving failed, and at most once every 30 s a toast repeats it if the game tries to save.
- Two tabs: the store remembers the exact text it last read or wrote. Before every write it compares that with what is stored; if another tab changed it, the write is refused (`conflict`), saving stops in this tab and a toast says the game is open in another tab. When a `storage` event arrives for the save key and this tab has nothing unsaved and no battle running, it takes the other tab's progress instead (and says so); otherwise it tries to save, which hits the conflict check.
- Saving is debounced by 250 ms after changes, and happens at once after a battle result and when leaving play. On `pagehide` it writes only if something is unsaved, so a tab with nothing to save never overwrites another tab's progress. Writing the JSON can fail (storage full); the failure is reported the same way, and a later successful write clears the flag.

Compatibility rule for the future: adding an optional field with a default needs no format bump. Anything that changes the meaning of an existing field needs `fmt: 2` and a migration, because an older app that meets `fmt: 2` treats it as `newer`, plays without saving and leaves the save untouched.

## 10. Internationalisation

All visible text lives in `vr/src/i18n/strings.ts`: an English table (`en`, declared `as const`, which defines the `StringKey` type) and an Estonian table (`et: Record<StringKey, string>`). Placeholders are `{0}`, `{1}` and so on (`format` in `vr/src/i18n/i18n.ts`). The language is taken from the save; for a new player it is the first language in `navigator.languages` that is Estonian or English, otherwise English.

Rules enforced by tests (`vr/test/unit/misc.test.ts`): both tables have the same keys, no value is empty, and each key has the same placeholders in both languages. The compiler also rejects a missing Estonian key. Character names (Sideways Sam, DJ Zone, Stylist Sky) are the same in both languages.

Changing the language redraws every panel (`refreshTexts`), the desktop HUD hints, the start screen and any open dialog. Panel text is drawn from the system font, so how Estonian letters look on the headset is unverified.

## 11. The debug and test hook

`debugAllowed` (`vr/src/app/debug.ts`) is true when the URL has `?debug=1`, when the page is a `file:` URL, or when the host is `localhost`, `127.0.0.1` or `[::1]`. Only then does `main.ts` set `window.__btg` to the object returned by `Game.hook()`.

| Member | Returns or does |
|---|---|
| `snapshot()` | Mode, overlay, whether in VR, frame count, head position and yaw, coins, blocks, placed count, wins, cap, node state, node flaw and message, which panels are visible (Sam, node, VR dialog, wrist, controller hint), the node panel's pose, battle state, whether the audio clock is in use, controller connection, the pointing hand, aiming hand, teleporting, pointer lock, how dark the view is, the vignette strength, the hovered button, why saving is blocked, whether there are unsaved changes, and texture upload counts |
| `battleNotes()` | Battle time and every note with its time, lane and state |
| `stats()` | Smoothed frame time, CPU time, draw calls, triangles |
| `padsInRig()` | Pad centres in the VR reference space, so an emulated controller can be moved onto them |
| `buttonInRig(panel, id)` | The centre of a button on a panel (`vrDialog`, `wrist`, `node`, `sam`, `battle`) in the VR reference space, so a controller can be aimed at it |
| `toRig(x, y, z)` | A world point in the VR reference space, so an emulated headset or controller can be placed |
| `warp(tx, ty, faceTx, faceTy)` | Moves the player to a tile and turns to face another tile |
| `look(yaw, pitch)` | Sets the desktop look angles |

It is "read-mostly": `warp` and `look` change the player's position and view. On the public site the hook exists only with `?debug=1`.

`?debug=1` also shows the frame readout from the start: on desktop a box in the corner (the backquote key toggles it, during play only); in VR a line on the wrist panel with frame time, draw calls and triangles, refreshed about every 30 frames. The debug key is desktop only: in VR the keyboard is not read, so in a headset the readout can only be switched on through the URL. Frame time is the smoothed gap between animation frames, so 13.9 ms is 72 Hz.

## 12. How to add a feature

The patterns the code already uses, in the order you usually need them.

1. Put rules in a pure module first. If it needs no three.js, write it in `game/` or `world/` and unit test it in `vr/test/unit/`. If it mirrors a 2D rule, add a parity test that pulls the 2D function out of `play.html`, as `vr/test/unit/parity.ts` does.
2. Every new visible string goes in both tables of `vr/src/i18n/strings.ts`. The tests and compiler fail if one is missing or the placeholders differ.
3. A new setting: add it to `Settings` and `defaultSettings` in `vr/src/save/schema.ts`; validate it in `readSettings`; add its row to `settingsRows` and its parser to `applySettingAction` in `vr/src/app/dialogs.ts`; add its row and parser to `vr/src/ui/startScreen.ts`; read it where it takes effect. Extend `vr/test/unit/save.test.ts` and `dialogs.test.ts`. An optional field with a default does not need a new `fmt`.
4. A new panel or button: add its size, resolution and reading distance to `PANEL_SIZES` in `vr/src/ui/panelSizes.ts`, write a paint function in `vr/src/app/worldPanels.ts` and add it to `checkAllPanels` in `vr/test/unit/panelCheck.ts` so the layout test covers it in both languages, create a `Panel` in `Game`, add it to `buildScene`, draw it in `refreshTexts` so it follows the language, add it to `interactivePanels()` so rays can hit it, and handle the button id in `Game.action`. Place it with `nearPose`, `nodePose` (`vr/src/app/placement.ts`) or `placeInFront`; never attach a panel to the camera.
5. A new world object: add tiles or props in `layout.ts` (mark solid tiles in `fillObstacles`), add its geometry to `cityMesh.ts` so it joins the single merged mesh, and keep the placement rules in `blocks.ts` in step (`reserved` tiles).
6. A new input: add it in `Controllers` or `DesktopControls` as an event or a state, map it in `Game`, and put it in the input tables in DESIGN.md. Anything that moves the player must obey the comfort rules in DESIGN.md.
7. Before you finish: `npm run check` in `vr/`, then `npm run e2e` if you touched anything the e2e covers, then update CHANGELOG.md (Unreleased) and these documents. Do not claim device behaviour that was not tested on a device.

`game.ts` is already the largest file. When a new feature adds more than a small amount of state to `Game`, move it into its own class in `app/` or `game/` with a narrow interface, as `Battle`, `Comfort` and `Controllers` are.
