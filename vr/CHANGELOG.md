# Changelog

All notable changes to Blocktown Groove VR are recorded here. This app has its own version, kept in `VERSION`, `package.json` and the newest heading below, and its own tags (`vr-v<version>`). It is independent of the 2D game's version in the repository root. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-14

"Downtown complete": the whole Downtown story, on foot, in VR and on a desktop screen. Like 0.1.0 it has not been run on a real headset; everything VR was tested only in headless Chromium and the IWER emulator (see Known limits).

### Added

Story
- Four characters to dance against, with the 2D game's ids, order, difficulty and rewards: three rivals, Sideways Sam (Neon Cap), Twirl Tina (Star Shades) and Tiptoe Tony (Comet Jacket), and the boss The Groovemaster (Groove Crown). Each win pays 20 coins, a block for your node and the piece, which you wear at once.
- The boss only dances when you own the cap, the shades, the jacket and the gold shoes from DJ Zone's event. A beaten rival or boss only dances again in Freeplay.
- The crown moment: after beating the boss, paper confetti drifts down slowly over the plaza and a calm "Downtown is complete" page opens. Nothing flashes and the view never moves. It is shown once for each player; if the player left before it appeared, it shows the next time they play.
- A goal line that follows the story (beat the rivals, win the event, beat the boss), a Goals page that ticks it off, and a What's new page.
- Freeplay: each beaten rival's song can be played again from the menu, with the best score and grade for each song. Freeplay pays no coins; a grade of B or better sends a block to your node.
- The other Downtown characters stand where the 2D map puts them: Captain Coral, Marshal Max, Professor Block and Foreman Flo say that their activities come later.

DJ Zone's Shrinking Dance Floor
- A bright ring on the plaza (centre 60 m by 37 m) closes from 26.875 m to 4.6875 m in 45 seconds while six dancers drop out one by one. Stay inside until the end to win the gold shoes (the first time), 15 coins and a block for your node.
- The ring moves, never the player. You count as inside up to 1 m past the line and may be outside for 3 seconds (the 2D game allows 1.5). Nothing darkens or tints the view; the board says to step back inside.
- A countdown board is placed in front of you when the event starts and stays put. It jumps to a new place in front of you (no animation) only when you have turned more than 70 degrees away, or it is nearer than 1.5 m or farther than 4 m.
- The dancers only stand on free ground and keep at least 1.2 m from your head.

Deliveries
- Pizza Pat gives deliveries on foot. Choose a fee of no coins, 2 coins or 5 coins for the normal time, 30 percent more or 60 percent more. The time is the 2D game's rule, doubled because a VR player walks and teleports more slowly.
- Reach the glowing marker within 3 m to be paid 10 coins, 5 blocks and a block for your node. A late pizza pays nothing, with no alarm. The fee is only taken if the delivery really starts.
- In VR the pizza box rides in your other hand with the seconds left on its lid; on desktop a line on the screen shows them.
- While the event or a delivery runs, no story or Freeplay battle can start.

Wardrobe and shop
- Stylist Sky's wardrobe panel has an Outfit tab (the five Downtown pieces) and a Shop tab (Headphones 30 coins, Hero Cape 50, Jet Backpack 40, Party Hat 25, Robot Visor 60). A piece you own can be put on and taken off; a shop piece is bought and worn at once.
- A mirror figure beside Sky shows your own look and outfit (you have no body in VR). Pieces are drawn on you, on the rivals and on the other characters.
- A look creator with the 2D game's palettes and its 16 preset names. Nothing is typed.

Players
- Up to three players share one browser, each with their own look, progress, blocks, settings and node. Create, switch (from the menu or the start screen) and delete (after a confirmation) players. A new player chooses their look when play begins.
- Switching player in VR moves you to the spawn behind a fade.

Songs and sound
- The 2D game's full music step function, including the melody line, written out and checked step for step against `play.html` for all ten 2D songs (when `play.html` is present). Every Downtown rival still dances to Downtown's song, as in 2D.

Other
- A menu with Goals, Freeplay, Switch player and What's new as well as Resume, Settings, Language and Exit. The world stands still under every menu page.
- Estonian wording for the wardrobe: "Kannad" and "Kanna".
- A `scripts/make-parity-fixture.mjs` script and a committed snapshot of the 2D game's Downtown data, and `E2E_ONLY=downtown` to run only the new end-to-end checks.

### Changed

- Save format 2: the language, the current player and three player slots (`fmt: 2`). A 0.1.0 save is converted into player 1 with everything kept, after its original text is copied to a backup key. The same text is never backed up twice and only the newest three backups are kept. Coins are capped at 21,000,000 and blocks, best scores and chain height at 1,000,000.
- Settings (posture, moving, turning, vignette, main hand) now belong to each player.
- A new player starts with 10 blocks (the 2D game's rule), not 20. A battle win pays 20 coins and no blocks (0.1.0 paid 5 blocks per win); a converted 0.1.0 save keeps its block count. Delivering pays 5 blocks; the node still pays 10 at chain heights 20, 40 and 60.
- Breaking a block brings down any block left touching nothing, and all of them go back to your supply.
- The wrist panel and the desktop display count outfit pieces ("Outfit pieces: 3/10") instead of showing only the Neon Cap.
- Every character now has the same kind of talk panel, placed on the open side of the character (the other side if a building is in the way) at a reading distance, tilted towards the eye.
- Every VR panel, including the new ones, is checked with real fonts in both languages: 182 panels, the smallest letters 0.90 degrees tall.
- The code behind the game is now a coordinator of about 640 lines plus one module for each feature, with an explicit state machine (`vr/src/app/modes.ts`: modes start, play and battle, activities none, zone and delivery) and the game's data in `vr/src/game/`. This changes no behaviour by itself.
- A failing update step in a frame no longer stops drawing: the error is reported once and the game keeps rendering.

### Fixed

- Two tabs: when another tab deletes the player you are playing, or leaves a save this tab cannot read, this tab keeps playing and stops saving, with a warning, instead of freezing or writing over it.
- A fee is not taken when no delivery can start.
- Starting a battle while aiming a teleport cancels the aim, so no old arc can fire when the battle ends.
- A block that was dropped when a save loaded (it would now break a building rule) is refunded once, and the cleaned list is written back.
- The "Downtown is complete" page is not lost when the player leaves before it shows.
- The block shown on the node's panel is kept when your progress changes while you look at it, and a waiting block is drawn at once if the panel is open with none showing.
- When a player is switched in VR, an open menu and a message are put in front of the player at the new spawn.

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3) were used. Frame rate on Quest 2 (target 72 fps), the reach and height of the pads (computed for an assumed 140 cm body, not measured), panel readability (letters are 0.90 degrees tall at the smallest, slightly under the usual 1 degree), the wrist panel angle, the pizza box in the hand and whether it gets in the way of the wrist panel, the lid's readability, the event board, the size of the margin and grace time, how far the dancers keep away, the wardrobe and mirror, haptics, audio delay and what the real Quest Browser does when the headset is taken off are all unverified on a device.
- In VR the battle may face a different direction from where the player is looking, and nothing yet tells them to turn round.
- The warning that the game is open in two tabs is a short message only.
- Foreman Flo's straw hat (a Sunset Shore piece) is not modelled, so she wears nothing. The mirror may stand partly in front of Stylist Sky, and on a desktop window that is very narrow the mirror beside the look creator may fall off the screen. The name labels are 0.90 degrees tall at the smallest. The Estonian word "edu" (progress, in the delete-player warning) is still to be reviewed.
- Touch controllers are required in VR. Hand tracking is not requested and not supported.
- Only the Downtown part of the game. Not in this version: the other nine districts and their songs, cars and driving, Block Academy, the six Downtown places (miner's hut, buried chest, vault, kiosk, notice board, Copycat Cody), the ferry, car tag and the build race, quests, seasons, companions and all online play.
- Only placed blocks can be broken, not the city's buildings.
- The save is separate from the 2D game's save. Nothing is shared between them.
- On desktop only keyboard and mouse are supported (no touch or gamepad), and browsers do not offer VR on `file://` pages.
- There is no volume setting.
- Texts are drawn with the system font. How it looks on the headset's font is unverified.

## [0.1.0] - 2026-12-14

First alpha: a first slice of the 2D game in 3D for Meta Quest headsets, with a keyboard and mouse fallback on desktop. It has not been run on a real headset yet (see Known limits).

### Added

World
- Downtown in 3D, generated from the 2D game's map rules and seed (60 by 44 tiles, 2 m per tile, water all round). The map is checked tile for tile against `genDown` in `play.html`, and against a committed snapshot of it.
- Buildings of 2 to 5 floors, trees, speaker stacks, the dance stage, dashed road lines, a gradient sky with blocky clouds and open water out to the horizon. The whole static city is one merged mesh.
- Walking with collision against water, buildings, trees, props, the node and placed blocks. A block at foot or head height stops walking, so nobody walks under a low overhang. The spawn tile is kept clear and the player is moved to the nearest free spot if something blocks it.
- Sideways Sam stands at his 2D corner. DJ Zone and Stylist Sky stand in the city and say that their event and shop are coming soon. Name labels are hidden when far away.

Movement and comfort
- Teleport (default): push a thumbstick forward, aim a green arc at the ground, let go. A short fade to black hides the jump. Red arc and no ring when the spot is not allowed.
- Snap turning in steps of 30 degrees (default) or 45 degrees. There is no smooth turning.
- Optional smooth walking with the thumbstick on the hand that is not the main hand: head-relative, at most 2 m per second, no acceleration. With smooth walking only the main-hand stick turns.
- Optional edge vignette while walking smoothly (on by default).
- If the player walks into a wall, a block or the node in their room, the view dims almost to black until they step out, and a move that does not go deeper is always allowed.
- Standing or seated play. Seated play raises the player by 0.45 m so the world is seen from standing height. The choice cannot be changed during a battle.
- Main hand setting (right by default) for the pointer ray, building, "talk" and the wrist panel side. If the main-hand controller is missing, the other one points and confirms. With no controller, a panel asks the player to pick them up (hand tracking is not supported).
- The game pauses when the headset is taken off, a system menu opens or the page is hidden. A battle freezes exactly where it was and continues after Resume. It suggests a break after 20 minutes of play.

Building
- Place and break 1 m blocks on open ground or against other blocks, with a white outline for where a block would go and a red outline for the block that would break. Reach is 6 m.
- A supply of 20 blocks at the start. Breaking a block gives it back, a battle win pays 5 blocks, and the node pays 10 at chain heights 20, 40 and 60. At most 2000 blocks can be placed.
- Blocks are refused on water, the stage, buildings, trees, props, the spawn, character and node tiles, inside the player, and in mid-air. The game says so.
- Saved blocks are checked against these rules when the game loads; any that would now be refused are removed and given back to the supply.
- A short haptic pulse on the pointing hand when a block is placed or broken.

Dance battle
- One battle, against Sideways Sam, with the 2D game's chart generator (19 notes), timing windows, scoring, groove meter, win rule and grades (C, B, A, S).
- In VR, four coloured pads float in an arc in front of the chest, about 33 to 35 degrees below eye level, and the arrows fly towards them along 3D lanes. Touch a pad with either controller when the arrow arrives. Pads are placed from where your head is when the battle starts, and reach is designed for a child of about 140 cm (computed, not measured).
- The battle faces a direction with room for the pads, the lanes and the rival (straight ahead if possible, otherwise turned), or says "no room to dance" and does not start.
- Light haptic pulses for good and perfect hits, a soft pad glow that fades in a quarter of a second, and feedback words on a score board that redraws only small parts.
- On desktop the same battle is played with the arrow keys or W A S D.
- A win gives 20 coins, 5 building blocks, one block for your node and, the first time, the Neon Cap that Sam wears.

Your node
- A small machine two tiles from the start. Each win sends it a block (up to 12 waiting). Check the block's reward, link and signatures against three rules, then accept or reject.
- About one block in three breaks a rule. A wrong call explains what to look at and changes nothing, so you can try again. Checking pays no coins.
- The chain height grows with every accepted block, with messages at 10, 25, 50 and 100 blocks and 10 building blocks at 20, 40 and 60, as in the 2D game. A lamp on the machine lights while a block waits.

Interface
- A flat start screen with the safety notice, language choice and comfort settings, then "Enter VR" (shown when the browser reports that VR is available) or "Play on this screen". The notice says Meta Quest is for ages 10 and up and that players aged 10 to 12 need an account set up by a parent.
- Pause menu with Resume, Settings, Language and Exit, as a world-space panel in VR (with short option labels on the settings page) and as an HTML dialog on desktop.
- A wrist panel on the off hand with coins, blocks, chain height, the current goal and the Neon Cap, plus a Menu button.
- World-space panels for Sam's invitation, the node, the battle score and results. Panels are placed in the world, below eye level and tilted towards the eye, and never stick to the head. Hovering a button does not redraw a panel. Text is at least 0.9 degrees tall at its reading distance, checked for every panel in both languages.
- Desktop heads-up display with control hints, a crosshair and a menu button. The first click captures the mouse and builds nothing; if the browser refuses capture, a click builds and dragging looks.

Languages
- English and Estonian for every visible string. The first language is chosen from the browser's preferred languages and can be changed at any time.

Sound
- The Downtown groove, synthesised live with Web Audio, and short sound effects. During a battle the audio clock is the battle clock, so arrows stay in time with the beat. Music is scheduled 0.3 s ahead.

Saving
- Progress, blocks you placed and settings are saved in the browser (`localStorage`, key `blocktown-groove-vr-v1`, format 1) a moment after every change, after each battle, and when you leave the page.
- Every saved field is checked when it loads. A field with a bad value goes back to its default and the player is told. A save that cannot be read at all is copied to a backup key first. A save written by a newer version is left untouched and the game does not save. If the backup cannot be written, the game does not save and says so.
- Two tabs: a tab never writes over another tab's newer progress. A tab with nothing unsaved takes the other tab's progress; otherwise it stops saving and says so.

Build, tests and tools
- One hashed script plus `index.html`, built with esbuild. Everything is relative, so it runs from any folder and from a `file://` page in desktop mode. No network requests, and a content security policy that forbids them.
- Strict TypeScript, 342 unit tests (including parity checks against the 2D game and a layout check of every panel), and 69 end-to-end checks in headless Chromium with the IWER emulator, with asserted budgets for draw calls, triangles, CPU time and texture uploads.
- `?debug=1` shows frame time, draw calls and triangles (on the wrist panel in VR; on desktop the backquote key also toggles it) and exposes a test hook (`window.__btg`).
- GitHub Pages serves the app at `/vr/` of the site. A release workflow tags `vr-v<version>` and attaches `blocktown-groove-vr-<version>.zip` whenever `vr/VERSION` changes.

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3) were used. Frame rate on Quest 2 (target 72 fps), the height and reach of the pads (computed for an assumed 140 cm body, not measured), panel readability (text is slightly under 1 degree tall at the smallest), the wrist panel angle, haptics, audio delay, and what the real Quest Browser does when the headset is taken off are all unverified on a device.
- In VR the battle may face a different direction from where the player is looking, and nothing yet tells them to turn round.
- The warning that the game is open in two tabs is a short message only.
- Touch controllers are required in VR. Hand tracking is not requested and not supported.
- Only the first slice of the game. One district (Downtown), one rival (Sideways Sam), one song and one chart, and the node. Not in this version: the other nine districts and 39 songs, driving, Block Academy, deliveries, district events, wardrobe and shop, companions, quests, seasons, player profiles, the Downtown places, and all online play. Coins are earned and shown but cannot be spent yet.
- Only placed blocks can be broken, not the city's buildings.
- The save is separate from the 2D game's save. Nothing is shared between them.
- On desktop only keyboard and mouse are supported (no touch or gamepad), and browsers do not offer VR on `file://` pages.
- There is no volume setting.
- Texts are drawn with the system font. How it looks on the headset's font is unverified.
