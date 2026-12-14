# Blocktown Groove VR

Version 0.2.0 (alpha), "Downtown complete". A 3D WebXR version of [Blocktown Groove](../README.md) for Meta Quest headsets
(Quest 2, 3, 3S and Pro) in the Meta Quest Browser, with a keyboard and mouse fallback on any desktop browser.

You arrive in Downtown, the same blocky city as the 2D game (built from the same map rules), and play its
whole story: beat the three dance rivals (Sideways Sam, Twirl Tina, Tiptoe Tony), win DJ Zone's Shrinking
Dance Floor, then dance against The Groovemaster for the Groove Crown. Between battles you deliver pizzas
on foot for Pizza Pat, buy and wear outfit pieces from Stylist Sky, check the blocks that arrive at your own
node, and place and break blocks anywhere on open ground. Up to three players can share one browser.

Everything is in this folder. The app is plain static files: no server code, no network requests, no
analytics and nothing loaded from other sites. Progress is saved in the browser (`localStorage`).

## Run it

Needs Node.js 22.12 or newer.

```sh
cd vr
npm ci          # install the pinned dependencies
npm run dev     # build, watch for changes and serve on http://localhost:8080/
```

On a desktop browser, open http://localhost:8080/ and choose "Play on this screen".

For a headset, WebXR needs HTTPS (or `localhost`). Two ways that work:

- Connect the headset by USB with developer mode on, run `adb reverse tcp:8080 tcp:8080`, then open
  `http://localhost:8080/` in the Meta Quest Browser.
- Build (`npm run build`) and put `dist/` on any static HTTPS host. All paths are relative, so it works
  from any folder, including a sub-path such as `/vr/`. It also runs from `dist/index.html` opened as a file
  (desktop mode; browsers do not offer VR on `file://` pages).

## Build and check

| Command | What it does |
|---|---|
| `npm run build` | Bundles `src/` with esbuild into `dist/` (`index.html` plus one hashed script). |
| `npm run dev` | Rebuilds on change and serves `dist/` on port 8080 (set `PORT` to change it). |
| `npm run typecheck` | TypeScript in strict mode, for the app and the tests. |
| `npm test` | Unit tests (vitest) for the pure logic. |
| `npm run e2e` | Builds, then runs the end-to-end checks in headless Chromium (see below). |
| `npm run check` | Typecheck, unit tests and build. This is what CI runs. |

`npm run e2e` uses the Playwright that is installed globally on the machine (it is not a project
dependency). It writes screenshots to `test-results/` (or to the folder in `E2E_OUT`). It checks:

- desktop: play, moving, building, the first click capturing the mouse, saving across a reload, the
  corrupt-save backup, two tabs open at once, and loading from a `file://` URL;
- the whole Downtown story from a fresh player to the crown (three rivals, the event, the boss), freeplay,
  the event won and lost, a delivery with each fee, buying and wearing an item, creating, switching and
  deleting players, and the migration of a real 0.1.0 save (`test/fixtures/save-0.1.0.json`);
- every new page and panel shown in English and Estonian (screenshots);
- a full dance battle won with the arrow keys, then the node accepting and rejecting blocks;
- an emulated VR session with the IWER emulator: controllers, teleport, snap turn, smooth walking and its
  vignette, the menu, settings and language pages pressed with the controller ray, the wrist panel, the
  view dimming with the head inside a wall, a battle won by touching the pads, pausing when the headset
  is taken off, leaving VR normally, during a teleport fade and mid-battle, playing with only the left
  controller, and the "pick up your controllers" message with hands only; then, in VR, battles against
  two rivals, the wardrobe used with the controller ray, a delivery with the box in the other hand, and
  the event kept up with by teleporting;
- every VR panel laid out with real fonts in both languages (text fits, nothing overlaps, letters at
  least 0.9 degrees tall at the reading distance);
- budgets, as named constants at the top of `test/e2e/run.mjs`: at most 60 draw calls and 80,000
  triangles in VR (both eyes), 30 draw calls and 40,000 triangles on desktop, 4 ms of our own CPU time per
  frame, at most 400 kB of texture uploads per judged note in a battle, and none while hovering buttons.
  The draw call and triangle budgets are also checked during the event and a delivery.

`E2E_ONLY=downtown npm run e2e` runs only the 0.2.0 checks.

Add `?debug=1` to the URL to show frame time, draw calls and triangles (on desktop the backquote key, `` ` ``,
also toggles it; there is no key for it in VR). In VR the readout appears on the wrist panel as
milliseconds per frame, draw calls and triangles. The automated-test hook (`window.__btg`) only exists
with `?debug=1`, on `localhost` or on `file://` pages.

## Controls

### Quest Touch controllers

| Action | Control |
|---|---|
| Teleport | Push a thumbstick forward, aim the arc at the ground, let go. Green ring: you can land there. |
| Smooth walking (if chosen) | Thumbstick on your other hand (not your main hand). |
| Turn | Push a thumbstick left or right (turns in steps of 30 or 45 degrees). With smooth walking, only the main hand's stick turns; the other one walks and steps sideways. |
| Point and press buttons | Main hand ray and trigger. If the main hand's controller is off, the other one points. |
| Place a block | Main hand trigger, pointing at the ground or at a block. |
| Break a block | Main hand grip button, pointing at a block. |
| Talk, start a battle, open the wardrobe, take a delivery job, start the event, continue | A or X on your main hand (or point at the button and pull the trigger). |
| Wardrobe and menu pages | Point with the main hand ray and pull the trigger. |
| Dance | Touch the coloured square with either controller when its arrow reaches it. |
| Menu | B or Y, or the Menu button on your wrist panel. |
| Wrist panel | Look at the inside of your other wrist: coins, blocks, chain height, goal and how many outfit pieces you have. |
| Pizza | During a delivery the box rides in your other hand, with the seconds left on its lid. |

Hand tracking is not supported yet: if only hands are tracked, a panel asks the player to pick up the controllers.

### Keyboard and mouse

| Action | Control |
|---|---|
| Move | W A S D or the arrow keys |
| Look | Mouse. The first click captures the mouse (and builds nothing). If the browser does not allow that, drag to look. |
| Place / break a block | Left click / right click (once the mouse is captured, or straight away if the browser refuses to capture it) |
| Talk, start a battle, open the wardrobe, take a delivery job, start the event, continue | E (or Enter or Space) |
| Wardrobe buttons | Click them (they are in the world, beside Stylist Sky) |
| Dance | Arrow keys (or W A S D) |
| Accept / reject the block at your node | 1 / 2 (or click the buttons) |
| Menu (pause) | Esc or P, or the Menu button |

The menu has Resume, Settings, Language, Goals, Freeplay, Switch player, What's new and (in VR) Exit VR.

## Comfort and safety

- The view only moves or turns when you ask it to. Teleport (the default) has a short fade; smooth
  walking has no acceleration and can darken the edges of the view while you move.
- No flashing or strobing. The horizon never tilts.
- The game pauses when the headset is taken off, when a system menu opens or when the page is hidden.
  A battle freezes exactly where it was and continues after Resume.
- If you walk into a wall or a block in your room, the view dims almost to black until you step out.
- After 20 minutes of play it suggests a break.
- Panels stay in the world (never stuck to your face), within reach and at a comfortable reading distance.
- Seated play lowers the world so you see it from standing height; the dance pads are placed relative
  to where your head is when the battle starts (about 33 to 35 degrees below eye level, within reach of a
  140 cm child), so they are in reach either way. Sitting or standing cannot be changed during a battle.
- DJ Zone's event moves the circle, never you: keep up by walking or teleporting. You count as inside up
  to 1 m past the line and may be outside for 3 seconds (the 2D game allows 1.5). Nothing darkens or
  tints the view; the board and the goal line say "Step back inside the circle!".
- Deliveries are on foot, so the time limit is twice the 2D one. A late pizza simply pays nothing, with
  no alarm.
- The safety notice says: Meta Quest is for ages 10 and up; players aged 10 to 12 need an account set up
  by a parent.

## Story and rewards

All numbers are the 2D game's and are checked against it (see `test/unit/content.test.ts`).

| Rival | Where | Win gives |
|---|---|---|
| Sideways Sam | corner (2, 2) | Neon Cap, 20 coins, a block for your node |
| Twirl Tina | corner (5, 1) | Star Shades, 20 coins, a node block |
| Tiptoe Tony | corner (1, 4) | Comet Jacket, 20 coins, a node block |
| DJ Zone's Shrinking Dance Floor | the plaza | Gold Shoes the first time, 15 coins every time, a node block |
| The Groovemaster (needs cap, shades, jacket and shoes) | the plaza | Groove Crown, 20 coins, a node block |

A beaten rival does not battle again in the story; their song is then in Freeplay (best scores and grades
per song; no coins, a node block for grade B or better). A delivery pays 10 coins and 5 blocks on time,
and a node block. The fee buys time: no fee (normal time), 2 coins (30 percent more), 5 coins (60 percent
more). The shop sells Headphones (30), Hero Cape (50), Jet Backpack (40), Party Hat (25) and Robot Visor (60);
anything you have can be switched on and off. Coins stop at 21 million.

A new player starts with 10 building blocks. Breaking a placed block gives it back. Checking blocks at the
node pays nothing, but at chain heights 20, 40 and 60 you get 10 blocks. Blocks cannot be placed on the
spawn, the node or where characters stand.

## Layout

```
src/
  main.ts               boot: load the save, start the game, expose the test hook in debug mode
  app/                  game.ts (the coordinator and frame loop), modes.ts (the state machine), core.ts
                        (shared services), one module per feature: building, locomotion, cast (characters),
                        battleFlow, nodeFeature, storyFeature, zoneFeature, deliveryFeature, shopFeature,
                        profilesFeature, overlays (menus), huds, pointer, saving; pages.ts and dialogs.ts
                        (menu pages as data), worldPanels.ts (panel painters), placement.ts (panel poses)
  world/                map generation (map.ts, same rules as the 2D game), city layout, collision,
                        placed-block grid and ray, meshing, sky, figures with outfits, node, confetti
  game/                 rivals and characters as data, story, chart generator, judging and grades, songs,
                        the event, deliveries, items and shop, looks, node rules, progress, battle (3D)
  audio/                Web Audio synth and the pausable game clock
  xr/                   session start, controllers, teleport arc maths and visuals, comfort vignette and fade
  desktop/              keyboard and mouse
  ui/                   canvas-texture panels, dialogs, start screen, desktop HUD
  i18n/                 every visible string in English and Estonian
  save/                 save format (players, validation, migration), player slots, safe storage
test/unit/              vitest tests for the pure logic, parity with ../play.html, and panel layouts
test/fixtures/          downtown-parity.json (the 2D game's Downtown data and rules) and a real 0.1.0 save
test/parity2d.mjs       reads the 2D game's data and rules out of ../play.html
test/e2e/               headless Chromium checks (run.mjs, downtown.mjs) and the IWER emulator entry
scripts/                build.mjs (esbuild build and dev server), make-parity-fixture.mjs
```

## Save data

`localStorage` key `blocktown-groove-vr-v1`, JSON with `fmt: 2`: the language, the current player and three
player slots. Each player has a preset name and look, their own settings, coins, blocks, placed blocks,
outfit pieces (won, bought and worn), beaten rivals, best scores per song and node state. Every field is
type checked on load; a field with a bad value goes back to its default and the player is told; coins
are clamped to 21 million. Placed blocks that the building rules would not allow (inside buildings, on
reserved tiles, floating) are dropped and returned to the block supply.

- Too large counts (blocks, best scores, chain height) are clamped, not reset. If a player slot had to
  be dropped or repaired, the original text is backed up first. At most three backups are kept (the
  newest), and the same text is never backed up twice.
- A 0.1.0 save (`fmt: 1`) becomes player 1 with everything kept (the Neon Cap, Sam beaten, best score,
  blocks, coins, placed blocks, settings). The original text is first copied to
  `blocktown-groove-vr-v1-backup-<time>`, then the converted save is written once.
- Data that is not readable JSON is first copied to a backup key in the same way; if even the copy fails,
  the game does not save at all and says so.
- A save from a newer version of the game (`fmt` above 2) is never touched: the game runs without saving
  and tells the player.
- The game remembers the exact save it last read or wrote. If another tab has saved since, it does not
  write over it: a tab with nothing unsaved takes over the newer progress (keeping its own current
  player), and a tab with unsaved changes stops saving and tells the player the game is open in another
  tab. Closing a tab only writes when something is unsaved.

## Status

This is an alpha. What has and has not been checked:

- **Not yet run on a real headset.** Everything VR was tested only in headless Chromium with the IWER
  WebXR emulator (an emulated Quest 3). Real-device behaviour still needs checking: frame rate on Quest 2,
  reach and height of the dance pads, how readable the panels are, haptics, the wrist panel angle, the
  pizza box in the hand, the event board, the seated offset, audio latency, and what happens when the
  headset is taken off.
- Performance was measured only in software rendering (SwiftShader), which says little about a Quest.
  At the start position: 13 draw calls and about 21,900 triangles on desktop (under 1 ms of our own CPU
  time per frame); in emulated VR (both eyes) 36 draw calls and about 44,300 triangles. The heaviest new
  scenes in VR: a delivery with the box in hand (50 draw calls, about 44,800 triangles) and the Shrinking
  Dance Floor (32 draw calls, about 44,100 triangles); a battle is 44 draw calls. The bundle is 707 KiB.
- One district (Downtown), without the 2D Downtown's six places and its cars. Captain Coral, Marshal Max,
  Professor Block and Foreman Flo stand where the 2D map puts them and say their activities come later.
  Other districts, quests and online play from the 2D game are not here either.
- Foreman Flo's straw hat (a Sunset Shore piece) is not modelled.
- Only placed blocks can be broken; the city's buildings cannot.
- Hand tracking is not supported: the game needs Touch controllers in VR (it says so when only hands are tracked).
- The save is separate from the 2D game's save; progress is not shared.
