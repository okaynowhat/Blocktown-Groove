# Blocktown Groove VR

Version 0.1.0 (alpha). A 3D WebXR version of [Blocktown Groove](../README.md) for Meta Quest headsets
(Quest 2, 3, 3S and Pro) in the Meta Quest Browser, with a keyboard and mouse fallback on any desktop browser.

You arrive in Downtown, the same blocky city as the 2D game (built from the same map rules), walk up to
Sideways Sam and beat him in a dance battle, then check the block your win sends to your own node.
You can also place and break blocks anywhere on open ground.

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
- a full dance battle won with the arrow keys, then the node accepting and rejecting blocks;
- an emulated VR session with the IWER emulator: controllers, teleport, snap turn, smooth walking and its
  vignette, the menu, settings and language pages pressed with the controller ray, the wrist panel, the
  view dimming with the head inside a wall, a battle won by touching the pads, pausing when the headset
  is taken off, leaving VR normally, during a teleport fade and mid-battle, playing with only the left
  controller, and the "pick up your controllers" message with hands only;
- every VR panel laid out with real fonts in both languages (text fits, nothing overlaps, letters at
  least 0.9 degrees tall at the reading distance);
- budgets, as named constants at the top of `test/e2e/run.mjs`: at most 60 draw calls and 80,000
  triangles in VR (both eyes), 30 draw calls and 40,000 triangles on desktop, 4 ms of our own CPU time per
  frame, at most 400 kB of texture uploads per judged note in a battle, and none while hovering buttons.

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
| Talk, start a battle, continue | A or X on your main hand (or point at the button and pull the trigger). |
| Dance | Touch the coloured square with either controller when its arrow reaches it. |
| Menu | B or Y, or the Menu button on your wrist panel. |
| Wrist panel | Look at the inside of your other wrist: coins, blocks, chain height, goal and the Neon Cap. |

Hand tracking is not supported yet: if only hands are tracked, a panel asks the player to pick up the controllers.

### Keyboard and mouse

| Action | Control |
|---|---|
| Move | W A S D or the arrow keys |
| Look | Mouse. The first click captures the mouse (and builds nothing). If the browser does not allow that, drag to look. |
| Place / break a block | Left click / right click (once the mouse is captured, or straight away if the browser refuses to capture it) |
| Talk, start a battle, continue | E (or Enter or Space) |
| Dance | Arrow keys (or W A S D) |
| Accept / reject the block at your node | 1 / 2 (or click the buttons) |
| Menu (pause) | Esc or P, or the Menu button |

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
- The safety notice says: Meta Quest is for ages 10 and up; players aged 10 to 12 need an account set up
  by a parent.

## Blocks and rewards

You start with 20 building blocks. Breaking a placed block gives it back. Each battle won against Sam
pays 20 coins and 5 blocks (the 2D game pays 5 blocks for a delivery) and sends a block to your node.
Checking blocks at the node pays nothing, but at chain heights 20, 40 and 60 you get 10 blocks, as in
the 2D game. Blocks cannot be placed on the spawn, the node or where characters stand.

## Layout

```
src/
  main.ts               boot: load the save, start the game, expose the test hook in debug mode
  app/                  game coordinator (game.ts), player rig, menus as dialog models, debug readout
  world/                map generation (map.ts, same rules as the 2D game), city layout, collision,
                        placed-block grid and ray, meshing (one merged mesh for the city), sky, figures, node
  game/                 chart generator, judging and grades, song pattern, node rules, progress, battle (3D)
  audio/                Web Audio synth and the game clock
  xr/                   session start, controllers, teleport arc maths and visuals, comfort vignette and fade
  desktop/              keyboard and mouse
  ui/                   canvas-texture panels, dialogs, start screen, desktop HUD
  i18n/                 every visible string in English and Estonian
  save/                 save format, validation and safe storage
test/unit/              vitest tests for the pure logic and panel layouts (parity with ../play.html when present)
test/fixtures/          a snapshot of the 2D Downtown grid and Sam's chart, so parity is checked without play.html
test/e2e/               headless Chromium checks (run.mjs) and the IWER emulator entry
scripts/build.mjs       esbuild build and dev server
```

## Save data

`localStorage` key `blocktown-groove-vr-v1`, JSON with `fmt: 1`. Every field is type checked on load; a
field with a bad value goes back to its default and the player is told. Placed blocks that the building
rules would not allow (inside buildings, on reserved tiles, floating) are dropped and returned to the
block supply.

- Data that is not readable JSON is first copied to `blocktown-groove-vr-v1-backup-<time>`; if even the
  copy fails, the game does not save at all and says so.
- A save from a newer version of the game (`fmt` above 1) is never touched: the game runs without saving
  and tells the player.
- The game remembers the exact save it last read or wrote. If another tab has saved since, it does not
  write over it: a tab with nothing unsaved takes over the newer progress, and a tab with unsaved changes
  stops saving and tells the player the game is open in another tab. Closing a tab only writes when
  something is unsaved.

## Status

This is an alpha. What has and has not been checked:

- **Not yet run on a real headset.** Everything VR was tested only in headless Chromium with the IWER
  WebXR emulator (an emulated Quest 3). Real-device behaviour still needs checking: frame rate on Quest 2,
  reach and height of the dance pads, how readable the panels are, haptics, the wrist panel angle, the
  seated offset, audio latency, and what happens when the headset is taken off.
- Performance was measured only in software rendering (SwiftShader), which says little about a Quest.
  At the start position: 7 draw calls and about 21,200 triangles on desktop; in emulated VR (both eyes)
  26 draw calls and about 42,800 triangles, and 44 draw calls during a battle.
- One district (Downtown) and one rival (Sideways Sam). DJ Zone and Stylist Sky stand in the city with a
  "coming soon" line. Driving, shops, quests, other rivals and online play from the 2D game are not here.
- Only placed blocks can be broken; the city's buildings cannot.
- Hand tracking is not supported: the game needs Touch controllers in VR (it says so when only hands are tracked).
- The save is separate from the 2D game's save; progress is not shared.
