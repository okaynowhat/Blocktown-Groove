# Testing

How Blocktown Groove VR 0.1.0 is tested, what that proves, and what it cannot prove. The last section is a checklist for the first session on a real Meta Quest.

Read this first: everything automatic here runs on a desktop, in headless Chromium, and the VR part uses the IWER WebXR emulator (an emulated Quest 3 with Touch controllers). The app has never run on a real headset. A green test run says the logic and the code paths work. It says nothing about frame rate on a Quest 2, comfort, how far the pads are from a child's hands, how readable the text is, haptics, or audio delay. Those are what the device checklist is for.

## 1. The test pyramid

| Layer | Command | Count today | Runs in CI | What it proves |
|---|---|---|---|---|
| Typecheck | `npm run typecheck` | whole app and tests | yes | Strict TypeScript compiles; every Estonian string exists |
| Unit tests | `npm test` | 342 tests in 13 files | yes | Pure rules: timing, score, node and chain rewards, save and two-tab handling, map, layout, collision, building, teleport arc, pad comfort and reach, panel placement, where a battle fits, strings, dialogs, panel layout |
| Parity tests | part of `npm test` | 5 tests | yes | The 3D city's tile grid and Sam's chart equal the 2D game's, through a committed snapshot and, when `play.html` is present, live |
| End to end | `npm run e2e` | 69 checks, plus measurements | no | The built app loads and plays in a browser, desktop and emulated VR, saves and reloads, stays within draw call, triangle, CPU and texture upload budgets, and makes no outside requests |
| Device checklist | by hand | 18 steps | no | Everything that depends on a real headset |

`npm run check` runs typecheck, unit tests and build. It is what CI runs.

## 2. Typecheck

`npm run typecheck` runs `tsc -p tsconfig.json` (the app, `vr/src`) and `tsc -p test/tsconfig.json` (the app plus `vr/test/unit` and `vr/test/e2e/*.ts`). Strict options are on (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noUnusedLocals`, `noUnusedParameters`). `vr/test/e2e/run.mjs` is plain JavaScript and is not typechecked.

## 3. Unit tests

Vitest, in `vr/test/unit/`. No configuration file: defaults apply. The counts below were taken on 2026-12-14 and include these documents in the em dash scan.

| File | Tests | What it covers |
|---|---|---|
| `judge.test.ts` | 19 | Perfect and good windows (the edge of the perfect window counts as good), presses outside the window cost a little groove, only the pressed lane is hit, a note cannot be hit twice, the closest note wins, combo bonus capped at 20, misses reset the combo, the meter stays in 0 to 1, a half-full meter wins, the song ends 1.3 s after the last note, grades S, A, B, C and the empty chart |
| `node.test.ts` | 10 | The facts shown for an honest block and for each flaw, the wrong link is never the right one, accept grows the chain and pays nothing, reject of a bad block counts, a wrong call changes nothing and can be retried, nothing happens with no block waiting, the cap of waiting blocks, flaws about one in three and spread over the three rules, repeatable with the same seed |
| `save.test.ts` | 23 | Empty storage, round trip of a full save, missing fields filled without complaint, field by field reset of wrong types, bad, out-of-range and duplicate placed blocks, objects where arrays belong, huge or non-finite numbers, backup of unreadable data before anything overwrites it, a save from a newer version is never touched and never written over, no writing when the backup fails, a failed write is reported and recovers, storage that cannot be read or is missing, a stale tab cannot overwrite another tab's newer progress, and taking over the newer save and then saving again |
| `blocks.test.ts` | 12 | Adding, finding and removing blocks, cells outside the grid or with fractions, insertion order, the placement rules (water, buildings, stage, reserved tiles, the player's spot, floating blocks, stacking, the limit), and the building ray (ground, block face, buildings, reach, diagonals) |
| `layout.test.ts` | 8 | Every building tile is covered by exactly one tower of 2 to 5 floors, heights vary, trees, props and the node are solid and the spawn is clear, collision blocks water, buildings and the node but not the spawn or Sam's corner, free movement, sliding along walls, no tunnelling through thin obstacles, all four body corners checked |
| `map.test.ts` | 7 | Grid size, water all round, the same map on every run, off-map is water, landmark tiles (roads, stage, Sam's corner, spawn), which tiles can be walked on, tile and metre conversion; plus the live parity test below |
| `chart.test.ts` | 6 | The chart is deterministic, depends on the name length, sits on half beats inside the song in order, gets denser with density, is empty for zero length; plus the live parity test below |
| `fixture.test.ts` | 3 | The grid and Sam's chart equal the committed snapshot of the 2D output, and the snapshot equals `play.html` when that file is present |
| `arc.test.ts` | 4 | The teleport arc lands on open ground, is invalid where the player may not stand, stops at a wall, and gives up when pointed at the sky |
| `dialogs.test.ts` | 9 | Exit VR on VR and "Back to the start screen" on desktop, the selected options, the paused and break texts (no "headset" wording on desktop), short option labels in VR with the explanation on its own line, the posture row hidden during a battle, the language page, each setting action, unknown settings are ignored |
| `review.test.ts` | 67 | Walking under blocks (a block at head height stops you, from 2 m up it does not), getting out of a wall but not going deeper, the spawn is reserved and a free spot is found if it is blocked, saved blocks that break the rules are dropped and the rest kept in any order, pad angle (30 to 38 degrees below eye level), reach for a 140 cm child and spacing of the touch zones, panel placement (the node panel for many eye heights, distances and directions; talk panels), the pausable clock, chain rewards at 20, 40 and 60 and the milestones, and where a battle goes (facing direction, turning away from a wall, refusing when there is no room) |
| `panels.test.ts` | 77 | The layout of every VR panel in both languages (76 panels): text stays on the panel, nothing overlaps, button labels fit, capital letters are at least 0.9 degrees tall at the reading distance. This unit run estimates text width; the browser e2e repeats it with real fonts |
| `misc.test.ts` | 97 | Both string tables have the same keys, none empty, same placeholders, agreed Estonian words, formatting, language detection; rewards and goals (`progress.ts`); the song pattern; the random number generator; and a scan that fails if any source, script, HTML, Markdown, JSON or CSS file in `vr/` contains an em dash (one test per file, which is why the count changes when files are added). The scan skips `node_modules`, dot-folders and everything in `vr/.gitignore` (so `dist/` and `test-results/`), so it passes after an e2e run |

## 4. Parity tests against the 2D game

Two ways, both in `vr/test/unit/`:

- Live: `parity.ts` reads `play.html` from the repository root as text, cuts out the bodies of `RNG`, `genDown` and `genNotes` by matching braces, and runs them with `new Function`, supplying the constants they need (`MW=60`, `MH=44`, `BPM=112`).
- Snapshot: `vr/test/fixtures/downtown-parity.json` holds the 2D game's Downtown grid and Sam's chart, committed to the repository.

| Test | Proves |
|---|---|
| `map.test.ts`: "matches the 2D genDown tile for tile" (live) | All 2,640 tiles of Downtown are identical. Since the map depends on the random sequence, it also shows the random number generator is a faithful port. |
| `chart.test.ts`: "matches the 2D genNotes note for note" (live) | Sam's chart (times and lanes) is identical |
| `fixture.test.ts`: grid and chart against the snapshot | The VR code still produces what the 2D game produced when the snapshot was made, even where `play.html` is absent |
| `fixture.test.ts`: the snapshot against `play.html` | The snapshot has not drifted from the 2D game |

If `play.html` is not found (for example after the app moves to its own repository), the live tests are skipped and `parity.ts` prints a notice; the snapshot tests still run, so the parity checks do not disappear silently. Keep the snapshot up to date when the 2D rules change. Other rules said to match the 2D game (timing windows, the groove meter steps, the win rule, the flaw rate of the node, the chain milestones and the block rewards) were checked by reading `play.html` when this document was written; no test compares them.

The building heights, tower splitting and all VR-only behaviour have no 2D counterpart and are not parity tested.

## 5. End-to-end tests

`vr/test/e2e/run.mjs`, run with `npm run e2e` (which builds first). It starts a tiny static server on a random local port over `vr/dist`, launches headless Chromium with software rendering (`--use-angle=swiftshader`), and prints PASS or FAIL for each check; the process exits non-zero if any fails. The last run (2026-12-14) passed 69 of 69. It also writes screenshots to `vr/test-results/` (or `$E2E_OUT`), for people to look at; most are not asserted.

The budgets it enforces are in the `BUDGET` constant at the top of the file (limits and measured values are in [ARCHITECTURE.md](ARCHITECTURE.md) section 6). Test pages watch for console errors, and the desktop page also checks for any request to an origin other than the test server.

The VR tests drive the emulator: the test moves an emulated controller onto a button (`buttonInRig`) or a pad (`padsInRig`) and presses emulated buttons. A script inside the page plays the notes by reading them from the test hook, because a round trip from the test process takes longer than the timing window when the browser renders in software.

### Block A: desktop play, saving and a corrupt save (13 checks)

| Check | Proves |
|---|---|
| Start screen switches to Estonian; shows the version | The safety heading changes to "Enne mängimist"; the version 0.1.0 is on the page |
| Desktop play starts at the spawn | Playing on screen starts at tile (30, 21), the metres 61, 43 |
| W walks forward | Movement works and is not wildly fast (0.5 to 4 m in a second) |
| Left click places blocks | Two clicks place two blocks and the count goes from 20 to 18 |
| Esc opens the pause menu; settings are saved; Resume closes it | The menu works and a changed setting is written to `localStorage` |
| Placed blocks survive a reload; save is versioned | The two blocks are still there after a reload; the stored save has `fmt: 1` and a `placed` list |
| Corrupt save is copied to a backup key and the player is told | `{oops` in the save key produces a `...-backup-...` key holding the original text and a warning on the start screen |
| No console errors; no requests to other origins | Nothing went wrong and nothing left the page |

### Block B: a full battle and the node (8 checks)

This block stubs pointer lock (see section 7).

| Check | Proves |
|---|---|
| Without pointer lock a click builds at once | The refused-capture fallback works |
| Sam offers a battle when the player is near | His panel shows when the player is warped beside him |
| The score board uploads at most 400 kB per judged note | The battle display does not redraw the whole board on each hit (216 kB measured) |
| Battle is played to a win (+20 coins, +5 blocks, the Neon Cap) | The in-page script wins with the arrow keys; coins 20, blocks 24, one win, the cap |
| A win sends a block to the node | One block is waiting |
| A wrong call explains and allows a retry; the right call settles the block | Accepting a bad block (or rejecting a good one) shows the right explanation and changes nothing; the right call settles it, the chain grows only for a good block, no coins are paid |
| No console errors | |

### Block C: emulated VR with IWER (26 checks)

This block selects smooth walking first, so the off-hand stick walks while the main-hand stick still teleports and turns.

| Check | Proves |
|---|---|
| Enter VR is offered; frames are rendered; both controllers tracked; start at the spawn | The session starts and the head is at the spawn, 1.6 m high |
| VR at the start stays within 60 draw calls and 80,000 triangles | The budget (26 calls and 42,780 triangles measured, both eyes) |
| Pushing the stick forward shows the arc; releasing teleports | Aiming and teleport work |
| Snap turn turns by the chosen step | One flick turns 30 degrees (within 1 degree) |
| The comfort vignette darkens the edges during smooth walking | Vignette strength rises while walking |
| The other stick walks smoothly (at most 2 m/s) | Smooth walking works and is not faster than 2 m/s |
| B opens the VR menu panel | The B button opens the menu overlay as a world panel |
| Hovering menu buttons uploads no textures | Hover is a highlight quad, not a redraw (0 bytes) |
| The trigger presses Settings; the VR settings page switches to Estonian; Resume closes the menu | The ray, the trigger and the settings buttons work in the headset path, and the language is saved |
| The wrist panel is on the other hand and visible | The wrist panel is attached to the off-hand controller |
| The view dims while the head is inside solid geometry; it clears after stepping out | With the emulated headset moved into the node machine the view reaches darkness 0.92, and clears when moved back |
| Sam offers a battle in VR | His panel shows when the player is beside him |
| Headset off pauses the battle (time stands still, nothing is missed); the battle resumes from where it stopped | The emulator's `visibilityState` set to hidden opens the paused dialog and freezes battle time; Resume continues |
| A battle can be won in VR by touching the pads | Pressing A starts the battle; moving the emulated right controller onto each pad at its note time wins it (19 of 19 notes) |
| VR during a battle stays within 60 draw calls and 80,000 triangles | The budget (44 calls and 42,856 triangles measured) |
| The node panel shows in VR | The panel opens when the player is beside the machine |
| Exit VR in the menu returns to a clickable start screen | Leaving VR resets the view, ends any battle and leaves a working start screen |
| No console errors | |

Not asserted, only photographed: the menu, the wrist panel with a raised controller, the battle and its result.

### More VR and multi-tab blocks

| Block | Checks | What it proves |
|---|---|---|
| Leaving VR at awkward moments | 5 | A double click on Enter VR starts VR once with no failure message; ending the session during a teleport fade clears the fade and the pending teleport and nothing fires later on the desktop; ending it in the middle of a battle ends the battle and shows the start screen |
| One controller, then none | 9 | With the right controller off, the left one points, Y opens the menu and the left trigger presses Settings, Back, Resume and Exit VR; with no controllers the "pick up your controllers" panel appears and goes away when they return |
| Two tabs | 4 | The other tab picks up progress saved in this one; closing a tab with nothing unsaved does not write over the save; the remaining tab keeps saving |
| First click captures the mouse | 1 | Without the mouse captured, a click captures it and builds nothing |
| Panel layout with real fonts | 1 | All 76 VR panels fit their text, in both languages, with the browser's real fonts, with capital letters at least 0.9 degrees tall (the smallest measured was 0.94) |
| From a file | 1 | Opening `dist/index.html` from disk starts desktop play with no console errors |
| Measurement | 1 | The desktop start view stays within 30 draw calls, 40,000 triangles and 4 ms of our CPU time per frame (7 calls, 21,194 triangles, 0.91 ms measured) |

## 6. The IWER emulator and its limits

IWER (the Immersive Web Emulation Runtime, `iwer` 2.9.2) provides a software WebXR runtime. `vr/test/e2e/iwer-entry.ts` creates an `XRDevice` for a Meta Quest 3 and installs it with `forceInstall`, because Chromium already has a native `navigator.xr` with no headset behind it. `run.mjs` bundles that file with esbuild and injects it before the page loads. Tests drive it through `window.__iwer`: for example `controllers.right.updateAxes('thumbstick', 0, -1)`, `updateButtonValue('b-button', 1)`, setting a controller's or the headset's `position` and `quaternion`, and `updateVisibilityState('hidden')` to imitate taking the headset off.

What it can do: open an immersive session, supply head and controller poses, buttons and thumbsticks, change visibility, and render stereo frames. That exercises all the VR code paths.

What it cannot tell you:

- Real performance. Rendering is software (SwiftShader). The frame time of 60 ms in the measurement is meaningless for a headset. Draw calls and triangle counts are real; speed is not.
- Real bodies. An emulated controller is placed on a pad or a button. Nobody's arm has to reach it, so it says nothing about reach, hand size or comfort. The pad reach is checked only against assumed body sizes (a 140 cm child) in a unit test.
- Real tracking: no jitter, no latency, no loss of tracking, no controllers going to sleep.
- The Quest Browser: its permission prompts, its audio output latency, and how it really behaves when the headset is taken off or a system menu opens. The pause code is exercised only by the emulated visibility change.
- Haptics. The code calls the browser's haptic actuator; nothing checks that anything is felt.
- Hand tracking. Not supported, so not tested; the "pick up your controllers" panel is tested with no controllers.
- Quest 2. The emulated device is a Quest 3, the app's target is Quest 2 and newer.
- Foveated rendering, fog and colour on real lenses.
- How anything feels or looks to a person, including panel text size.

## 7. The headless pointer-lock quirk

Headless Chromium renders very slowly while the mouse pointer is locked, which would wreck the battle timing. The e2e tests that run a battle (block B, the two-tab block and the measurement run) therefore replace `HTMLCanvasElement.prototype.requestPointerLock` with a function that rejects, so the page behaves like a browser that refuses pointer lock (`noPointerLock` in `newPage`). That also exercises the app's fallback: with capture refused you look by dragging and a click builds. Block A runs with real pointer lock (it reports `pointer lock: true`). A real desktop browser is not affected.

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
- Readability in a headset: wrist panel, settings page, node panel angle. Layout and text angle are checked with real fonts in a browser, not through lenses.
- Pad reach and height for real people (only an assumed 140 cm body is computed).
- Haptics.
- Audio: that sound plays at all, and that it is in time on a device.
- Left-handed play (the main hand setting) end to end, seated posture, and the 45 degree turn step.
- A save when the real storage is full or blocked, in a browser (the store is unit tested with a fake).
- Memory and garbage collection.
- What happens when the battle faces away from where the VR player looks (the direction is unit tested; the player's experience is not).

## 11. Device test checklist (first session on a real Quest)

For a parent or helper, about 15 minutes. You need a Meta Quest 2 or newer with Touch controllers, a clear play space, and Wi-Fi. Nobody has done this yet, so any result is new information and every failure is useful. Stop at once if the player feels dizzy, sick or tired; the notes at the end are still valuable.

Address: https://okaynowhat.github.io/Blocktown-Groove/vr/

Before you start, write down: the headset model, the Meta Quest Browser version (in the browser's about page), whether the player is a child or an adult, and roughly how tall they are. Do the steps in order; the time next to each is a guide and adds up to about 15 minutes.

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

- [ ] Press B. Read the menu. Open Settings and read every row and every button, including the line of explanation. Walk to Sideways Sam and read his panel.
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

### Report

Send back: the headset model, the Browser version, the player's age group and height, then for each step PASS or FAIL with one or two sentences. Say plainly if anyone felt unwell and at which step. Photos or short recordings of the wrist panel, the settings page and the battle are especially useful. Not covered by this checklist: the 20 minute break reminder, two tabs open at once, and long sessions.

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
