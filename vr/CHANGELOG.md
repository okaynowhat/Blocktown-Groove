# Changelog

All notable changes to Blocktown Groove VR are recorded here. This app has its own version, kept in `VERSION`, `package.json` and the newest heading below, and its own tags (`vr-v<version>`). It is independent of the 2D game's version in the repository root. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

- Put play controls directly below the safety guidance. Keep the edition's separate save visible before entry.
- Add a local travel file on the start screen. Preview a copy and put it into an empty profile only. Online settings, keys and high scores stay on the original device.
- Use the selected rival's district audio for guest battles, then return to the local district track.
- Carry the network module of the 2D game 4.0.1 (`src/net/vendor/net.cjs`): cheap tests before any signature check, limits per relay, and a relay that floods or keeps sending messages that do not fit what was asked for is dropped. This edition still shows five-digit codes without check digits or stamps and sends no deletion request.
- Keep the heard battle time still while paused. On a real sound device the latency estimate keeps changing, which moved a paused battle by about 10 ms.

## [0.9.0] - 2026-12-18

"Hand tracking, accessibility and performance": more ways to set the game up for the player, an experimental way to play with bare hands, and fewer draw calls. Like the releases before it, it has not been run on a real headset; everything VR was tested only in headless Chromium and the IWER emulator, with software rendering (see Known limits).

### Added

Settings in four pages (Menu, Settings, or the wrist panel's Menu; "More settings (1 of 4)" turns the pages)
- The first page, Comfort, is unchanged. The others are Calm, Seeing and hearing, and Body and hands. Every new setting is per player and off or at its old value by default.
- Calm mode: one switch for calm battles (the visual effects only: no dimming, sway, sand band, tint, bubbles, spin or snow gust, and a room's dimming off, with the same chart so the same score; faster or mirrored arrows and Lightning Hills' speed-up stay, because they are part of the game; the hints list exactly the twists that are on), a calm world (no drifting embers or bubbles), teleport and the comfort vignette. Each part can also be set alone, and turning calm mode off again clears only its calm parts (teleport and the vignette stay).
- Text size 100, 120 or 140 percent: every panel grows with its text. The panel layout check now runs at every size in both languages, and the pointer still finds the buttons.
- High-contrast arrows: white in every lane. Each lane's arrow already points its own way (left, down, up, right), so colour is never needed to tell the lanes apart.
- Captions for sounds (off by default): a short calm line for the sounds that carry news: "Sound: well done", "Sound: not this time", "Sound: coins", "Sound: a block", and "Sound: it starts" for an event or a song. They show for 2.5 seconds, never flash, and never cover the arrows: on a screen at the bottom middle, in VR on a small panel below the eye, and in a battle right of the score board. Hits and misses in a battle have no caption, because the battle's own words say them.
- Volume in four steps (a quarter to full).
- One-handed play: everything on the main hand's controller. Its stick turns in steps and teleports (or walks forward and back with smooth walking); pressing the stick shows or hides a floating wrist panel in front of you; the trigger points and presses, the grip breaks blocks, A or X talks; a carried pizza box, node or key rides in that hand. In VR one-handed mode a double arrow counts with one touch on either of its pads, with the same judgement (this is checked by unit tests only, not in the browser run).
- Lift when sitting: 30, 45 (as before) or 60 cm. The reach of the dance pads, the die, the key hook, the GO plate and the academy table is unit-checked at all three lifts. It cannot be changed in a battle.
- Lower detail, for slower headsets: the fog and far plane at 70 percent, people only within 25 m, name labels only within 10 m, no drifting specks, and from the next headset session a smaller frame (0.8). In VR, after 10 seconds of frames slower than 16 ms in play (never in a battle or a menu), the game suggests it once a session and never switches it on by itself. The hint is off on `localhost` and `file://` pages, where the tests run slowly in software rendering.
- What's new has a first page for 0.9.0 and then 0.8.0's.

Hand tracking (experimental, off by default; Settings, Body and hands; an optional session feature)
- With it on, a tracked hand stands in for a missing controller. Pinch (thumb and index finger, with a gap between closing and opening so it does not chatter, and a short hold so a passing finger does not press) is the trigger on that hand's ray. The other hand's pinch aims a teleport and letting go makes it, in the dark as always; losing the hand cancels the aim. Turning a palm up towards your eyes shows the wrist panel, with Menu and a "Pinch places / Pinch breaks" switch. The index fingertip touches the dance pads, the die and the GO plate. Carried things ride on the palm.
- If both hands are lost for one second the game pauses, except in the middle of a teleport or with a menu open.
- Hands are never used while the setting is off, and with it off the "pick up your controllers" panel also says where the setting is. The game follows the wrist joint with its own palm group, because three.js never updates a tracked hand's grip.
- There is no smooth walking or turning by hand: with hands, teleport and turn your body.
- It was tried only with the emulator's tracked hands, never on a headset.

Performance
- The four dance pads and their four arrows are now two instanced meshes instead of eight, so every battle is 12 draw calls lighter in VR (Downtown 46 to 34, Sunset Shore 50 to 38, Frosty Harbour 54 to 42, Lightning Hills 46 to 32, Neon Night and Cloud Harbour 44 to 32, Desert Circuit, Volcano Valley and Coral Deep 46 to 34, Star Station 44 to 32, a full room's song 58 to 46). Spawn views are unchanged. An empty placed-blocks mesh is no longer drawn, and some per-frame garbage was removed (the frame loop leaves about 7 kB a frame in play and 6.5 kB in a battle, on a screen; there is no allocation budget in VR).
- Budgets are tighter: VR 54 draw calls and 56,000 triangles, desktop 24 and 28,000, texture uploads per judged note in a battle 300 kB, our CPU time 4 ms (unchanged). These are software rendering figures, not headset figures.

### Changed

- The save format stays 7. The new per-player settings are `calmBattles`, `calmWorld`, `contrast`, `captions`, `oneHand`, `lowDetail` and `hands` (all false), `textSize` (0, 1 or 2; 0), `volume` (0 to 3; 3) and `seatLift` (30, 45 or 60; 45). A bad value resets only that one to its default. A 0.8.0 build reads settings key by key and leaves them out when it saves, which only puts them back to their defaults. A real 0.8.0 save fixture, `test/fixtures/save-0.8.0.json`, is read unchanged.
- The bundle size is 1,074 KiB (1,046 KiB in 0.8.0), plus the 14 KiB signing worker.

### Fixed during review

- The independent review found nothing critical, 2 high, 8 medium and 8 low findings, all fixed with tests. The two high ones: at 140 percent text, world panels were placed as if they were normal size, so the guide could reach below the floor and the wardrobe could fill the view; and when a tracked hand went away, the wrist panel and carried things hung frozen in mid-air.
- A second independent review confirmed 16 of the 18 fixes and found nothing critical or high. It proved two medium placement problems (at 140 percent the guide and wardrobe text looked up to 20 percent smaller for eye heights under 1.30 m, because the panels had to stand far back; and near a wall the wardrobe at 120 or 135 percent could end up behind Stylist Sky or inside the wall) and several low ones. All are fixed with tests. These last fixes were checked by tests and by a full clean test run, not by a third independent review.
- Panels at every text size: every world panel is placed through one placer. A panel is lowered first, to the rule that its top is at most 35 degrees above eye level, as far as the floor allows; its bottom edge must stay at least 0.3 m above the floor (the only hard limit); only then is it moved back (for the floor or for looking at most 80 degrees across or tall), never nearer. The placer uses the size asked for only if its text looks at least as large as at 100 percent from that eye and the pose is clear of walls, in plain view and not behind its character; otherwise it steps the size down by 0.05, to 100 percent at the least. The fixed caps are gone; number cards and the pizza lid stay at normal size. The side last used is tried first and a pose that still passes is kept; the asked size is retried only after the text size changes or the player moves 0.5 m; panels are fitted from an eye height that changes only when the eye moves more than 15 cm; panels already on show are refitted when the text size changes.
- Tracked hands: a palm is shown only while its hand is tracked this frame (wrist, thumb tip and index tip posed); a missing hand's carried thing rests at the player's side; the wrist panel shows only for a live hand; the hand that is pointing never starts a pinch teleport; a pinch re-arms only after the fingers open. Tracked hands are drawn as small dots at the wrist and fingertips (the index tip larger and orange), one mesh; with hands shown a VR scene was 28 draw calls and 46,264 triangles.
- One-handed play: the floating panel is refused outside play and put away when a battle starts or a teleport is aimed; with the other hand tracked, the palm-up wrist panel still works; a one-touch double arrow credits only the other half of the pair that was really hit; a one-handed VR battle is now in the end-to-end run.
- Captions beside a battle are placed from the grown sizes, 2 degrees clear of the score board; a caption shown in VR never moves, and a repeat extends it.
- One-handed play: the floating panel is also refused over an open menu and hides when one opens; the one-handed hint shows once and has a wording for tracked hands; within 0.25 s of a one-touch pair credit, a touch on the other half's pad costs nothing. An aim is cancelled when its hand changes between controller and tracked hand, and the head is refreshed before the controllers are read.
- New, experimental: in a battle, one-handed with only the main hand tracked, holding the palm towards the face, still (under 0.15 m/s) and within 0.4 m below the eye for 1 second opens the menu and pauses; it fires once until the palm turns away. These thresholds have not been tried on a headset.
- Lower detail keeps the sky, clouds and stars (scaled inside the shorter far plane). The seat lift is locked in a battle or a drive, like posture. The hand's block mode resets on a player switch, and pad arrows are disposed.

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3), in software rendering, were used. The real frame rate on a Quest 2 (with and without lower detail) cannot be confirmed without a headset. Also unverified: the text sizes, the captions' place, whether 0.8 frame scale is acceptable, high-contrast arrows in every sky, the seated lifts for a 130 to 145 cm child, and the left-handed layout of the keypad, die and key hook.
- Hand tracking is experimental and was tried only with the emulator's hands: how reliably pinches are recognised, false presses while dancing, the palm-up angle, the fingertip on the pads, pinch teleport and the pause when hands leave view all need a real headset.
- Left out: hand gestures for smooth movement; an end-to-end check of a delivery with tracked hands; a VR allocation budget (it is measured on a screen only); the one-touch double arrow is unit-tested only. District loading is unchanged.
- Scores made with calm mode, one-handed play or hand tracking count on the leaderboards unmarked. This is deliberate: excluding players who need these settings would be wrong, and scores are self-reported anyway.
- A larger text setting is a request, not a guarantee. For small children the biggest panels gain little or nothing, and a panel can shrink back to 100 percent in a tight spot. At 140 percent with open ground the wardrobe reaches 1.0 at a 1.00 m eye, 1.2 at 1.20 m, 1.35 at 1.30 m, 1.4 at 1.45 m and 1.15 at 1.75 m; the guide 1.0, 1.05, 1.15, 1.35 and 1.4 at the same heights. The reviewer's wall case is unit-tested only.
- The emulator cannot keep a hand's input source without joint poses, so a hand that disappears is covered by unit tests with recorded data only; a frozen pose is not detected.
- Everything in the 0.8.0 limits still applies: online play has never been used with the public relays, driving in the headset is still locked, and the Estonian text of VR's own strings is a translation by the build agent that has not been read by a native speaker.

### Tests

- New unit test file `test/unit/access.test.ts` (settings pages, calm mode, arrows without colour, one-touch double arrows, captions, seated reach at every lift, the pinch and the palm), a real 0.8.0 save fixture, and a new end-to-end file `test/e2e/access.mjs`: `E2E_ONLY=access`, with `E2E_PART=desktop|vr|hands|alloc`.
- The unit tests' time limit is raised from 5 to 30 seconds (`vitest.config.mjs`): three long tests timed out on the release build machine, which stopped the first release attempt. No assertion changed.
- 3,192 unit tests and 720 end-to-end checks pass on a clean install, run on the final code; 47 more end-to-end checks for driving in a headset are skipped, with a printed line, while it is locked.

## [0.8.0] - 2026-12-17

"Online": dance rooms, leaderboards and shared builds, using the same messages as the 2D game. Online play is off by default, is switched on per player by a grown-up, and has been tried only against a test relay on the same computer. It has never been used with the real public relays and never on a real headset (see Known limits).

### Added

Online play (off by default; Menu, Online)
- Switching it on: on the Online page a notice says what is sent and that anyone can read it on public relays, and the button "A grown-up said yes" is the only way on. Nothing connects before that, and with online play off the app makes no network request at all. It is per player, so each player has their own switch.
- Going offline: Menu, then "Go offline" (two presses from the wrist) leaves any room and closes every connection at once. It also happens when another player is chosen or play ends.
- Dance rooms by a five-digit code, made on the page or joined on a keypad. A lobby shows each member standing in their own look, with six preset emotes; the host chooses the song and a twist (fast arrows, mirrored lanes, or arrows that only dim a little to 85 percent, never fade out) and a team goal; everyone dances the same chart on their own device, so network delay never changes the dancing. A calm scoreboard hangs 1.3 m to the left of the battle's own board, is redrawn at most every 2.5 seconds, and the results show medals and a rematch button. Up to 12 other players.
- Leaderboards for every song, showing the best eight; your best score is sent when you set a new best, or on the button "Send my best score".
- Build sharing and visiting by code: share the blocks of the district you are in and get a five-digit code; visit a friend's code on the keypad. A visit is look only (a tour of that district, nothing can be built or earned) and a page always comes first, showing who shared it, in their name and look, with "Go back" as the highlighted button.
- Not built, and shown as "coming later" on the Online page: reactions and the district vote. Also not built: challenge codes, requests to delete a published message, and a What's new page for this release.
- Same protocol as the 2D game (event kind 30078, namespace `btg1`) and the 2D game's default relays, `relay.primal.net`, `relay.ditto.pub` and `relay.coinos.io`. `nos.lol`, which the 2D game removed from its defaults, is not included. VR and 2D players meet in the same rooms and see the same leaderboards, both ways.

What goes out, and what can be seen (also in `docs/DESIGN.md`)
- Every message holds a version, your preset name number and five look numbers, and a zero where the 2D game keeps a companion. A score adds the score. A room adds host, game number, state, song, score, twist, team goal and emote. A build adds the district, the 2D footprint (at most 600 tiles) and the VR cells (at most 2,000).
- Never sent: voice, typed text (none exists), head or hand movement, the size of the play space, the headset or fine timing.
- Also visible to the relays and to anyone watching them: which codes and songs are looked up, when you are online, your internet address (to the relay operator), and one long-lived key per player that links their rooms, scores and builds. Codes are not secret: other people can find a room or a build. The notice and the keypad say so.

Safe against what relays send (every received message is treated as hostile; limits are in `docs/ARCHITECTURE.md`)
- Size, shape, kind, tags, every number and the time are checked first; a frame over 2,500 characters is dropped unread for rooms and leaderboards (100,000 for a build search), and each relay is limited in messages and bytes a second.
- Signatures are checked in a Web Worker, on a clean copy of the seven fields of the event, before a message changes anything on screen. A leaderboard row appears only after its signature is good. Only preset names and numbers are ever drawn.
- The only place in the app that opens a network connection is one gate, which refuses unless online play is on for the player being played and the address is one of the three relays. The page's content security policy allows connections only to those three relays.
- The secret key is made only from `crypto.getRandomValues` (if a browser has none, online play stays off), kept only in the save and the signing worker, and the worker is ended when you go offline, switch player or leave play. From a `file://` page the worker cannot start and online play is refused.

Interop with 2D
- Rooms, scores, medals and leaderboards work both ways. A VR build shown in 2D appears as a footprint of wooden blocks (height and colours are lost). A 2D build shown in VR appears as one layer, and what was broken in 2D is not shown. 2D companions are not drawn in VR.

Deviations from the 2D game, on purpose
- The team goal needs at least two players who finished.
- A room song gives a node block, a best score and team coins only on a song you have already beaten; otherwise the room plays just for fun and says so.
- The "fading arrows" twist is a steady slight dim.
- A visit to a build always asks first, naming the maker.
- The team goal pays at most 5 times a player and day (the day the Downtown places count, which cannot go backwards).
- Keys come only from the secure random source, with no weak fallback.

### Changed

- Save format 7 (from 6). Each player gains `settings.online` (off when missing) and a signing key `sk` (made the first time online play is switched on, never shown or sent, deleted with the player). A 0.6.0 or 0.7.0 save is converted with everything kept, after its original text is copied to a backup once. Please note: once a save has been played in 0.8.0 it does not go back, because 0.7.0 and older builds refuse a format 7 save as newer and leave it alone.
- Online play is switched off when a save is loaded if the key is not usable.
- During a room song the city's name labels are hidden (each is a draw call).
- The bundle size is 1,046 KiB (981 KiB in 0.7.0), plus a small separate worker file for signatures (`net-<hash>.js`).

### Fixed during review

An independent review of this release found one serious problem, six medium ones and eight small ones. All are fixed and tested.
- Serious: a guest who opened the room page in the middle of a song could have been reported as finishing the host's next game.
- Medium: an unsigned forgery could hide a leaderboard row; a build search could settle on the first relay that answered; large hostile frames were parsed before being rejected; a room of one could farm team coins; builds were visited without a confirmation; and some wording suggested codes were private.
- A second independent review of the fixes confirmed 13 of the 15 first-round fixes and found one new serious bug: after a game, a finished player's message carried the host's next song beside the old score, so with a shorter next song everyone refused it, the player dropped out of the room and the team goal could not finish. It also found leftovers. All are fixed with tests. These second-round fixes were checked by the build agent's tests and by the owner's own test run, not by a third independent review.
- Second-round fixes: the song sent while playing and when done is the song danced (the host's next choice travels only with the next start, so guests see it when the rematch starts); each queued event carries its relay, with one signature check per key at a time, at most one waiting event per key per relay, room, leaderboard and build-search checks capped at 6, 4 and 6 at once, and a relay closed after 3 bad signatures and not reopened until online play is switched on again (the last relay still being read is never dropped); the leaderboard stores only checked scores; every leaderboard and search gets a fresh subscription, and a search is not settled while a relay is still connecting; a game start is announced only after the battle really started; a failed signing worker closes every connection and shows the "cannot send from here" message; a visit chosen from the pick list keeps the searched code.

### Also in this release, outside `vr/`

- The 2D game's signature check trusted an `_ok` field arriving with a message, so a hostile relay could have skipped the check. Fixed in 2D 1.0.0-rc.14. VR was never affected: it checks a clean copy of each event itself.
- A second bypass in the 2D game: a "checked" flag inside the content of a leaderboard message was believed. Fixed in 2D 1.0.0-rc.14.
- The same room song fix as above, in 2D 1.0.0-rc.14. An older 2D host can still send the old shape; it is then refused when its score is too high for the song.

### Known limits

- **Never run on a real headset, and never used with the real public relays.** Every online test used a relay on `127.0.0.1` only. Not verified without a headset or the real relays: whether the notice, the keypad, the lobby figures and the room scoreboard are readable and within reach, how real relays behave (rate limits, dropped connections), and frame rate in a room on a Quest 2.
- The notice's first line is the unchanged 2D wording, which names companions, votes and reactions; VR sends none of those (VR's own lines below it say what VR really sends). This is a known wording limit.
- A hostile relay can still slow updates, withhold events, and fill the waiting keys (24 for a room, 64 for a leaderboard) with forged fresh keys, which delays new members or rows but does not hide the host or a known member. A stuck or hostile member can keep the team goal from completing, as in 2D.
- Team coins can still be farmed a little: a second device or a scripted member can help collect up to the 5 payouts a day.
- Not built: a "calm battles" setting to switch twists off (planned for 0.9.0), reactions, the district vote, challenge codes, and requests to delete published messages. Rooms and builds cannot be taken back once published.
- One long-lived key per player links their rooms, scores and builds; there are no per-room throwaway keys yet.
- A visited build can be one from a stranger's code. The confirmation page names the maker but cannot say who they are.
- A backup of an unreadable save can still hold the keys of players who were deleted later.
- The Estonian text of VR's own online strings is the build agent's translation, not read by a native speaker. The 2D strings come through the generator unchanged.
- Driving in the headset is still locked, and everything in the 0.7.0 limits still applies.

### Tests

- New unit test files `nostr.test.ts`, `messages.test.ts`, `netPolicy.test.ts` and `onlineStrings.test.ts`; a real 0.7.0 save fixture `test/fixtures/save-0.7.0.json`; the official BIP-340 vectors; `online-parity.json`, the outcomes of the 2D game's own online code that VR's code must agree with.
- New end-to-end file `test/e2e/online.mjs`: `E2E_ONLY=online`, with `E2E_PART=off|migrate|room|mixed|lb|drop|hostile|vr`, run against a tiny relay on 127.0.0.1 (`test/relay.mjs`). Every page's WebSocket is wrapped so no test can reach any other host. The `mixed` part runs the real 2D game and a VR player in one room.
- 3,064 unit tests pass on a clean install. The full end-to-end run on the final code passed 652 of 653 checks; the one failure was a timing fault in a new check (it expected a fresh room message within 3 seconds where the game resends every 9), the check now waits for the next message, and its part of the run then passed three times in a row. 47 more end-to-end checks for driving in a headset are skipped, with a printed line, while it is locked.

## [0.7.0] - 2026-12-17

"Districts five to ten": the last six districts of the 2D game, Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep and Star Station, so all ten districts are now in. Like the releases before it, it has not been run on a real headset; everything VR was tested only in headless Chromium and the IWER emulator, with software rendering (see Known limits).

### Added

The six new districts
- Each is built from its own 2D map, tile for tile, and keeps the 2D unlock chain: winning a district's boss opens the next one, through all ten. Each has three rivals and a boss with the 2D charts, songs and rewards, five outfit pieces (the boss gives the crown), a "district complete" page shown once, a card in Captain Coral's guide, tours while it is still locked, travel by the same calm fade, the node carried and put down there, and its own placed blocks.
- Neon Night (Flicker Finn, Glow Gwen, Laser Leo, Empress Aurora), Cloud Harbour (Genesis Gia, Halving Hank, Hodl Holly, Captain Consensus), Desert Circuit (Drift Dina, Turbo Tariq, Mirage Mira, Duke Dune), Volcano Valley (Hash Harriet, Confirm Connor, Multisig Milo, Baroness Blockheight), Coral Deep (Seed Sasha, Pool Pablo, Invoice Ivy, Admiral Entropy) and Star Station (Orbit Opal, Satellite Sid, Halley Height, Commander Cosmos).
- Each has a delivery job (noodles, airmail, melon juice, ice, seaweed snacks, space mail). Desert Circuit, like Lightning Hills, has a short 2D clock, so it gets 2.6 times the 2D time; the others get twice.
- Copycat Cody visits every district except Sunset Shore, as in 2D. Professor Block stands where the 2D game has him, now also in Cloud Harbour, Volcano Valley, Coral Deep and Star Station (not in Sunset Shore, Neon Night or Desert Circuit); the whole Block Academy is offered at every Professor Block, as in 2D, so no course moved and no save changes. Stylist Sky is in every district.
- Six new solid prop tiles in the maps: neon posts, cloud puffs, cacti, lava rocks, corals and dishes.
- A last goal line when every boss is beaten: "You rule every district! Build, deliver and dance."

Events on foot, with the 2D rule kept and the time stretched so that every run can be walked at no more than 1.5 metres a second (distance sums, not tried by a child):
- Neon Night: Sparky Sue's sign rush, 9 dark signs to switch on, 4.2 times the 2D time.
- Cloud Harbour: Relay Rae's block relay, 8 nodes, 2.5 times.
- Desert Circuit: Rally Rosa's flag rally, 10 flags, 5 times. In 2D it is done by car; here it is on foot, on a computer and in the headset.
- Volcano Valley: Confirm Cora's six confirmations, collected in order 1 to 6, 3.7 times.
- Coral Deep: Diver Dara's backup dive, 12 words in order, 2.5 times.
- Star Station: Tally Tess's block fill. Ten fee parcels lie about; take six whose fees add up to 38 or more. 7 times the 2D time (raised from 3 after the review).
- Number cards hang over the numbered things (beacons, words, fee parcels). They are 0.5 m by 0.36 m, readable from about ten metres, hang above head height (bottom edge 2.05 m up), turn towards you about the vertical only (eased, never faster than 2 radians a second), hold still while you stand within a metre of them, and the beam over a thing starts above its card. In ordered events only the next thing has a beam. Nothing sounds an alarm or turns red when time is short.
- Star Station only: a parcel is taken only by stepping onto its tile (within 0.8 m; 2D uses 1.75 m), and no two parcels share a tile, because every parcel looks alike except for its number.

Calm battle twists. The 2D twists flash, shake or cover the arrows, so VR keeps each idea in a calm form (the table with the 2D original beside each is in `docs/DESIGN.md`):
- Neon Night: the arrows dim smoothly to 70 percent and back over four beats (about once every two seconds), instead of blinking.
- Cloud Harbour: the arrows sway at most 6 cm sideways and settle well before the pads.
- Desert Circuit: a see-through sand band (30 percent) drifts along the track, always at least 0.35 m beyond the farthest pad.
- Volcano Valley: no shaking; the arrows take a warm orange tint on two beats in eight, easing in and out.
- Coral Deep: five see-through bubbles (35 percent) beyond the pads that grow in from nothing and shrink away.
- Star Station: each arrow turns once on its way and is upright for the last 15 percent.
- Each new rival shows a short hint about its twist (VR's own wording where the 2D hint speaks of flashing or shaking).

Moods of the districts. Only the sky, the fog and slow small things in the world, never in front of the eyes and never moving you: a dark sky with steady stars in Neon Night, a bright sky in Cloud Harbour, 160 warm specks rising in Volcano Valley, underwater colours and rising bubbles in Coral Deep, steady stars in Star Station (no shooting stars; low gravity is not used on foot). The embers and bubbles keep their own clock, which stops under any menu, the pause or the break reminder.

Paging, because there are now ten districts
- Captain Coral's guide shows four cards a page (three pages), with arrows at the foot, and opens at the page of the district you are in. The panel is a little larger (1.8 m by 1.95 m) and the small maps are drawn smaller (1.5 pixels a tile); no text was made smaller.
- Stylist Sky's wardrobe has twelve tabs (ten districts, Shop, Academy), four a page. What's new is in pages. The outfit piece count is out of 61.

Strings
- New VR-own lines: rival taunts, hosts, delivery lines, event lines, two twist hints, guide cards, What's new and the final goal line. The strings copied from the 2D game come through the generator unchanged. All VR-own Estonian is the build agent's own translation, not read by a native speaker.

### Changed

- Save format 6 (from 5). Nothing older changes shape: each per-district record gains the six new districts (empty, not won, not seen), and the district you are in can now be up to 9. A 0.5.0 or 0.6.0 save is converted with everything kept, after its original text is copied to a backup once. Please note: once a save has been played in 0.7.0 it does not go back to 0.6.0, which refuses a format 6 save as newer and leaves it alone.
- Driving is unchanged: still off by default, still computer only, still locked in the headset. On a computer it now works in all ten districts. Desert Circuit's flag rally is on foot.
- The bundle size is 981 KiB (925 KiB in 0.6.0).

### Fixed during review

An independent review of this release found one serious problem, two medium ones and several small ones. All are fixed and tested.
- Serious: event numbers could be read from one side only, which could have stalled the story at Star Station. The number cards now turn to face you, and Star Station's time factor was raised from 3 to 7.
- Medium: the sand band and bubbles could stand in front of the pads, mainly on a computer screen; they now stay beyond the pads. World effects (embers, bubbles) kept moving under a menu; they now stop.
- A second review of those fixes found two more medium problems and some small ones, also fixed and tested. Medium: in Coral Deep battles the bubbles appeared oversized in the seconds before the music starts; the backup-word number cards hung at head height and could turn right beside your face (all number cards now hang above head height and hold still when you are close). Small: Star Station's parcels have the 2D colours again (orange for a fee of 5 or more, brown below); cards face you at once after a teleport; embers and bubbles are placed before they are first shown.
- Small: wording lines that promised something VR does differently, hosts that hurried the player before a job was taken, and one Estonian word that differed between lines.

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3), in software rendering, were used. Not verified without a headset: whether Neon Night's dark sky and dimming arrows, the sand band, the spinning arrows, the embers and bubbles are comfortable and readable (a world bubble can pass through the head); the larger guide panel and its small maps; frame rate on a Quest 2 (target 72 fps); and whether the event time factors suit a real child.
- Software rendering figures from the build run, both eyes, against the limits of 60 draw calls and 80,000 triangles: the highest scene is Coral Deep's event at 50 draw calls and 51,080 triangles, and every city, battle and event scene in the six new districts was within the limits. These are emulator figures, not headset figures. The VR CPU check in the new end-to-end file takes the lower of two readings a second apart, a loosening made because the software renderer sometimes stalls late in a long run (draw calls and triangles are unchanged).
- Not built: a "calm battles" setting to turn the twists off. The settings page is full; it is planned for 0.9.0 with a layout that has room.
- Driving in the headset is still locked (see 0.6.0). 2D car tag, quests and seasons are still not in VR. Marshal Max and Foreman Flo still say their activities come later.
- The Estonian text of VR's own strings is a translation by the build agent and has not been read by a native speaker.
- One end-to-end check, the notice board one, failed intermittently in an earlier release; it has not recurred and its cause is not known.
- Touch controllers are required in VR; hand tracking is not supported. Only placed blocks can be broken. The save is separate from the 2D game's save. Browsers do not offer VR on `file://` pages.

### Tests

- New unit test files `twists.test.ts`, `huntCards.test.ts` and `wording.test.ts`; changed `districts`, `hunt`, `save`, `downtown` and the panel layout check; a new real 0.6.0 save fixture, `test/fixtures/save-0.6.0.json`. The parity fixture covers all ten districts and all events.
- New end-to-end file `test/e2e/districts7.mjs`: `E2E_ONLY=districts7`, with `E2E_PART=story|vr|leak|calm` and `E2E_DISTRICTS=4,7`. Ten trips across all ten districts leave the geometry and texture counts unchanged (materials are not counted). A Downtown delivery test now retakes a delivery when its random drop-off lands beside a rival.
- 2,628 unit tests and 584 end-to-end checks pass on a clean install; 47 more end-to-end checks for driving in a headset are skipped, with a printed line, while it is locked.

## [0.6.0] - 2026-12-16

"Vehicles (experimental, computer only)": the 2D game's parked cars can be driven, slowly, on a computer screen with the keyboard and mouse. Driving is off unless a player switches it on, and inside a headset it is locked in this release (see Known limits). Like the releases before it, it has not been run on a real headset; everything VR was tested only in headless Chromium and the IWER emulator.

### Added

Driving (experimental, off by default)
- A Settings switch, "Driving (experimental, computer only)" (in the headset: "Driving (computer only)"), kept per player (`settings.drive`, off for every new player and every save that never had it). A plain-words warning stands beside it ("Driving is new and still being tested. If you feel dizzy or odd, stop and take a break.", "Drive sitting down. Stop at once if you feel odd, and ask a grown-up before you switch it on."). The first drive of each session, for each player, shows the warning again, with "Not now" as the highlighted choice.
- With driving on, each district shows the parked cars of its 2D map (`DIST[i].cars`), in the 2D colours and facing as the 2D rule says. A panel beside a car offers "Drive" within the 2D distance (46 px, about 2.9 m). The panel is placed in plain view, outside the car. Cars keep where they were left for the session, as in 2D, and "Put the cars back" in the driving page returns them to their 2D places (only when out of a car). A car is not parked over a saved block, the node, a kept-clear tile or beside anyone; it goes back to its last proper place.
- On a computer: E beside a car gets in, W and S drive, A and D turn the car one step, the mouse looks round, and E gets out at any moment. A cockpit frame (dashboard, bonnet, pillars, the roof's front edge, the door tops) is drawn round the view and a dashboard card shows a line of help.
- A comfort-first motion model (`vr/src/game/drive.ts`): at most 3 m/s forward and 1 m/s backwards, full speed within 0.4 s and a stop just as quick, a stick or key dead zone of 0.15, and the car slows by itself to stop 0.3 m short of anything in its way (buildings, plants, props, blocks, people, the node and other cars), never faster than 7.5 m/s squared, never bumping or bouncing. It turns only in steps (your 30 or 45 degree setting), only at 2 m/s or slower, and only where it fits; it never rolls, pitches or bobs. The comfort vignette, if on, is full whenever the car moves or has just turned.
- Every stop the player did not ease into happens while the view is black: getting out, the menu, the break reminder (which waits until the car has stopped, or at most a minute), a recentred view, another player or another tab's progress. After 8 minutes of driving (per player, per session) the next stop suggests getting out, and if the car has not stopped 2 minutes later it stops in the dark to say so.
- A new activity `drive` in the mode machine: while in a car nothing else starts (no battle, event, delivery, travel, place, lesson, node carrying or building), and a car cannot be entered during any of those, so cars are refused during timed jobs. The node must be put down first ("Put your node down before you drive.").
- Car tag and the Desert Circuit flag rally by car are not in VR. Marshal Max and Foreman Flo still say their activities come later.

Dark work and the fade (`vr/src/app/darkQueue.ts`, `vr/src/xr/comfort.ts`)
- One small queue (idle, darkening, running) owns the fade while work waits for the dark. The fade can be claimed by the queue or by a respawn waiting for the dark; while anyone owns it, nothing else can clear it (a menu opening no longer clears a fade that work is waiting for). A watchdog brings the view back after 2 s of black that nobody owns, and lets an owner go after 6 s. A snap to black holds 0.15 s so it reads as a short fade, not a blink, and a view that is black stays black one more frame after something was moved in the dark.

The headset driving code, kept and locked
- The seat gate (`vr/src/game/seatWatch.ts`: `EyeFilter`, `EyeHistory`, `pressCheck`, `SeatWatch`): sitting is observed, never just claimed. Stand beside the car, press Drive, then sit on a chair. The press counts only from a steady standing eye (not crouched, not rising, and for a player whose setting is seated, seen getting up), then the car waits until the eye is 0.25 m lower than at the press and stays there 0.5 s. Standing up again (the eye 0.15 m above its lowest seated height for 0.3 s) takes the player out of the car in the dark. Tracking glitches of over 0.3 m in one frame are ignored for up to 0.5 s.
- This code is unit tested but cannot run while `VR_DRIVING` is false.

Locked in the headset
- `VR_DRIVING = false` (`vr/src/game/drive.ts`). In an XR session the entries refuse (the Drive button, the warning, the seating, any action) and the car's own update, move, roll and turn refuse too; if a player were ever in a car the car stands still and they are taken out. With driving switched on, parked cars appear in the headset as scenery, beside one a note says "Driving in the headset is not ready yet. You can drive on a computer." and the Settings row reads "Driving (computer only)" with the same note on the driving page. What's new has five lines about driving (an experimental option that is off).

Tools and tests
- New unit test files `drive.test.ts`, `darkQueue.test.ts`, `seatWatch.test.ts`, `vrLock.test.ts`, `carsLock.test.ts` (the real car code with a headset session: every way in refuses and the car does not move) and `hook.test.ts`; new end-to-end file `vehicles.mjs` with `E2E_ONLY=vehicles` and `E2E_PART=off|desktop|et|players|budgets|vrLock|vr|vrRandom|vrBudgets`. While VR driving is locked the three headset parts (`vr`, `vrRandom`, `vrBudgets`) are skipped, each with a printed line `skipped: VR driving locked (...)` and a final summary line (3 parts, 47 checks); `vrLock` checks the lock itself.
- The test hook is split: with `?debug=1` on any host it only reads; the members that change the game exist only on localhost, 127.0.0.1, [::1] or a file page.
- 2,390 unit tests and 455 end-to-end checks pass on a clean install; 47 more end-to-end checks for driving in a headset are skipped, with a printed line, while it is locked.

### Changed

- Save format stays 5. The only new saved value is `settings.drive` (a boolean, off when missing or wrong; a bad value switches driving off and lists `settings.drive`). A 0.5.0 build reads settings key by key and leaves it out when it saves, which only switches driving off. Where the cars stand is not saved.
- The bundle is 925 KiB (891 KiB in 0.5.0).
- The goal line says "Driving (experimental). Get out to dance, build or play." while in a car; the node panel, places and events keep their rules.
- A menu opening no longer clears a fade that dark work owns.
- "Play on screen" does nothing while a headset session is still being requested, and a headset session that starts while a car is in use on screen takes the player out first.

### Fixed

- A fade could be cleared by a menu opening while work was waiting for the dark, which could leave that work undone; the dark queue now owns the fade until the work has run, and the watchdog guarantees the view is never left black.

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3) were used.
- **Driving in the headset is locked** (`VR_DRIVING` is false). Five independent review rounds each found a way to drive while standing: the posture button pressed while standing, the seated setting while standing, the headset handed to a shorter person under the pause page, and Drive pressed in mid-jump. Eye height alone cannot prove a chair, and nothing has run on a real headset, so headset driving waits for an observed headset test with a grown-up present (the protocol is in `docs/TESTING.md`).
- Before unlocking, the test must re-check: a headset handed to someone else with no pause is not detectable (the pause path takes the player out, a handover without it is not seen); a squat or a deep bend held 0.5 s counts as sitting; a player who cannot stand could not use headset driving, because Drive must be pressed from a standing eye; a 0.25 m drop may be borderline for a 143 cm child on an ordinary chair; "Stand up, then press Drive." is an awkward refusal for up to 10 s after sitting down or after a jump (a press while the eye is still rising gets "Stand still, then press Drive."); and there is no end-to-end check of the pause exit while the lock is on.
- Computer driving is experimental and has been tried only by automatic tests: whether 3 m/s, the ramps, the cockpit and the step turns are comfortable on a screen is unchecked with people.
- Not in this version: car tag, the flag rally by car, the other six districts and their songs, companions, quests, seasons and all online play.
- Touch controllers are required in VR. Hand tracking is not supported.
- The Estonian text of VR's own strings (including the driving ones) is the author's own translation, not read by a native speaker.
- One end-to-end check, the notice board one, failed intermittently in an earlier release; it has not recurred and its cause is not known.
- Only placed blocks can be broken, not the city's buildings. The save is separate from the 2D game's save. On desktop only keyboard and mouse are supported, and browsers do not offer VR on `file://` pages.

## [0.5.0] - 2026-12-16

"Districts two to four": Sunset Shore, Frosty Harbour and Lightning Hills, reached by Captain Coral's district guide. Like the releases before it, it has not been run on a real headset; everything VR was tested only in headless Chromium and the IWER emulator (see Known limits).

### Added

Districts
- Three more districts, built from the 2D game's own map rules (`genShore`, `genFrost`, `genHills` in `vr/src/world/map.ts`), each with its own sky, fog, ground colours, spawn, Captain Coral landing, song and characters. The districts are data (`vr/src/game/districts.ts`): one list of four entries that the layout, the cast, the story, the save and the guide all read. Only one district's city mesh exists at a time; the old one is freed when you travel (ten round trips leave no geometry or texture behind in the renderer's counts).
- A district opens when the previous district's boss is beaten (the "crown"): Sunset Shore after Downtown, Frosty Harbour after the Shore, Lightning Hills after Frosty Harbour. Each district has three rivals (a piece and 20 coins each), an event (the fourth piece the first time, 15 coins every time), a boss who dances once the four pieces are owned (the crown), its own delivery job, Stylist Sky, Marshal Max and Foreman Flo where the 2D map puts them, and Captain Coral at the ferry. Professor Block is in Downtown, Frosty Harbour and Lightning Hills (the 2D Shore has none), and the goal line says where he is.
- The goal line points to the first district whose boss is not beaten yet, and says all four are ruled only when they are. A "district complete" page is shown once per district and remembered.
- Songs: each district plays its own 2D song in the city and in its battles. Freeplay has a tab per district (the songs you have beaten, played to the song of the district you are in as in 2D); a song from another district brings its rival along as a guest figure.

Travel
- Captain Coral's guide: a panel (1.7 m by 1.8 m) with one card per district (a small map, "n of 5" pieces won, and Travel here, Here or Take a tour) and a line that more districts come later. Open it by talking to Coral (A, X or E); it closes if you walk more than 5.5 m away, and it opens only when no other activity is running.
- In VR travel is a fade, not a ride: the view fades to black, stays dark for 1.4 seconds behind a calm "Sailing" panel that is drawn once and placed once in front of you (it does not follow your head), the district is swapped while it is dark, and the view fades in at Coral's landing, facing the clearest of the eight compass directions (at least 6 m open on all three new districts). On desktop the trip is immediate.
- Nothing moves you during a trip: walking and teleport are off, any teleport that was aimed is cancelled first, and no activity can start (the new `travel` activity). Taking the headset off or opening the menu brings the view back and the trip waits; leaving VR, switching player, or another browser tab changing the player calls the trip off and you stay in your own district. On arrival the unlock is checked again, and a district that is no longer open is only toured.
- The new district's textures are sent to the graphics card while the view is dark (`uploadShown`), so the first lit frame does not stall on them. Swapping a district took 7 to 22 ms in the emulator.
- Tours: a district that is not open can be looked round. There are no battles, events, deliveries or building, the node cannot be put down, and nothing is saved (your saved district stays the one you were in). Coral brings you home from a tour.

Events on foot (`vr/src/game/hunt.ts`, `vr/src/app/huntFeature.ts`)
- Sunset Shore: Lifeguard Lulu's shell hunt (10 shells on the sand, piece Wave Sandals). Frosty Harbour: Keeper Kai's lantern run (8 lanterns, Ice Skates). Lightning Hills: Miner Mila's payment rush (10 payments, Node Boots).
- The 2D times are multiplied so that every run can be walked at 1.5 m/s along streets: shells 50 s by 3.5 (175 s), lanterns 75 s by 3 (225 s), payments 60 s by 4.6 (276 s). Things to collect stand still with a faint beam above them and are collected by walking within 1.75 m (the 2D 28 pixels). Shells and payments vanish; lanterns stay lit. The things are one instanced mesh each.
- Spots are chosen as in 2D but skip your placed blocks, the node, solid tiles and the tiles kept clear (people, places, the spawn and the ferry landing); the lantern tiles are kept clear of blocks. Running out of time ends the run calmly and pays nothing.
- Deliveries in every district (ice cream at the Shore, cocoa at the Harbour, parcels in the Hills). The time is twice the 2D one on foot, and 2.6 times in Lightning Hills, whose 2D clock is shorter. All use the one box model.

Battles
- The twists of the 2D bosses and rivals: double arrows (all three districts) and, in Lightning Hills, arrows that speed up with the combo (up to 1.6 times). All four Frosty Harbour dancers have the snow twist (see Deviations).
- Chart making, pad layout, judging and scoring are unchanged from earlier versions.

The node and places
- The node can be carried: its panel has a Carry button, a small copy rides in your other hand, and A, X or E puts it down on the free tile about 2 m ahead in any open district (not on a tour). Where it stands is saved per district and tile (`node.d`, `x`, `y`, `carry`). The vault key counts only when the node stands in Downtown and is not carried.
- Places follow the 2D rule: Downtown has all six, Sunset Shore none, Frosty Harbour and Lightning Hills only Copycat Cody. DJ Zone's event is Downtown's only.
- Stylist Sky's wardrobe has a tab for each district's pieces (outfit pieces now counted out of 31), and the new pieces are drawn on the figure.

Tools and tests
- `scripts/make-district-strings.mjs` generates `src/i18n/districtStrings.ts` from `play.html`; the parity fixture covers all four districts; `test/unit/districts.test.ts`, `test/unit/hunt.test.ts` and `test/e2e/districts.mjs` are new; `E2E_ONLY=districts` runs only the 0.5.0 checks and `E2E_PART=migrate|travel|story|panels|vr|vrTour` one part of them. The build run reported 2,165 unit tests and 384 end-to-end checks (not re-run for this document); the whole end-to-end run takes about 30 minutes.

### Changed

- Save format 5: `placed` is a record of four lists (`down`, `shore`, `frost`, `hills`) instead of one list, and each player gains `d` (the district played in), `crownSeen` (one flag per district, replacing the single flag) and the node's `d`, `x`, `y` and `carry`. A format 1 to 4 save is converted with everything kept, after its original text is copied to a backup once; the old blocks become Downtown's. A 0.4.0 build reads format 5 as newer and leaves it alone.
- A node position that is not open to the player or not a free tile is sent home to its first place in Downtown and listed as the issue `node.tile`.
- The Downtown ferry landing tile is now reserved. A 0.4.0 block that stood on it is given back to your supply, and the start screen says the save was repaired.
- The guide, the goals and the wardrobe now speak of four districts and "more later"; "car" wording from the 2D texts is replaced in VR, which has no cars.
- Bundle size: 891 KiB (840 KiB in 0.4.0).

### Fixed

- None recorded for this release.

### Deviations from the 2D game

- In Lightning Hills the arrow speed-up eases in over about 0.3 seconds instead of changing at once, so a miss after a long combo does not make every arrow jump nearer.
- Frosty Harbour's snow gusts, which flash white over the arrows in 2D, are replaced by a few flakes drifting past beside the track for about 2 seconds at a time. The city's snow overlay is not ported. Ice is only a look: nothing slides you.
- The goal line names the first unwon district for the ferry and says all four are ruled only when they are; the 2D text can say all is done while a later crown is unwon.
- Professor Block is in Downtown, Frosty Harbour and Lightning Hills, as in 2D (no Professor Block in the Shore), and Copycat Cody follows the 2D rule.
- Events are long enough to walk, travel is a fade, and during events and deliveries the goal line shows the count and no seconds in VR (the desktop view shows seconds).
- Frosty Harbour's card in the guide has VR's own text, and the guide shows four districts plus "more later".

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3) were used. Frame rate on Quest 2 (target 72 fps) is unverified. The heaviest VR scene measured was a Frosty Harbour battle at 56 of the 60 draw calls the end-to-end budget allows (about 43,000 triangles), in software rendering, which says little about a Quest.
- The Estonian text of VR's own strings (the Sailing panel, the node carrying, the events' goal lines, the tour lines) is the author's own translation and has not been read by a native speaker. The strings copied from the 2D game are the 2D game's own.
- The guide panel is tall (1.8 m). Its bottom row sits about 28 degrees below eye level at the panel's farthest distance and lower when you stand close; whether that is comfortable on a headset is unchecked.
- One end-to-end check, the notice board one ("a real stamp is not the fake, and a new board comes"), failed intermittently in an earlier release; it has not recurred and its cause is still not known.
- Four districts of the 2D game's ten, without their cars. Not in this version: the other six districts and their songs, cars and driving, companions, quests, seasons and all online play.
- Touch controllers are required in VR. Hand tracking is not supported.
- Only placed blocks can be broken, not the city's buildings. The save is separate from the 2D game's save.
- On desktop only keyboard and mouse are supported, and browsers do not offer VR on `file://` pages.
- Texts are drawn with the system font. How it looks on the headset's font is unverified.

## [0.4.0] - 2026-12-15

"Block Academy": Professor Block's open-air classroom in Downtown, with all six courses of the 2D game's academy. Like the releases before it, it has not been run on a real headset; everything VR was tested only in headless Chromium and the IWER emulator (see Known limits).

### Added

The academy
- Six courses of seven lessons (42 in all) at Professor Block's spot. Each lesson is one to three story pages, an optional mini-game, a question with three answers, the explanation, and (for courses 2 to 6) a note for grown-ups behind its own button. The lessons' text is the 2D game's, copied exactly in English and Estonian (519 strings in each language).
- Eight mini-games with the 2D numbers: mining by guessing (`mine`), choosing a fee (`fee`), a Lightning payment run (`ln`), difficulty (`diff`), fingerprints of words (`hash`), dice (`dice`), the halving over four steps (`halv`) and a scam check (`scam`).
- Unlocking as in 2D: a course opens when the one before it is finished, and a lesson when the one before it is passed. A locked lesson or course says why. Professor Block teaches all six courses here, as he does in every district of the 2D game.
- Rewards as in 2D: 15 coins the first time a lesson is passed (nothing when it is replayed), and when a course is finished its piece, owned and worn at once: Orange Hoodie, Scholar Gown, Block Medal, Graduate Sash, Laurel Wreath and Star Cape, and a title from Block Scholar up to Block Grandmaster. All six pieces are drawn on the VR figure (the 2D game draws only the hoodie and the gown). The wardrobe has a new Academy tab that says how each piece is earned (nothing there is bought). A finished course's piece is filled in when a save loads if it is missing.
- The board: a world-fixed board, 1.7 m by 1.5 m, that shows one page at a time with no scrolling. It is placed once when it opens, about 1.75 m from your eye and 0.1 m below it, beside Professor Block, in plain view, and only jumps to a new place after you have walked or teleported more than 0.6 m away from where it was placed. It never follows your head.
- Text is drawn as large as the page allows: story pages 46 to 60 pixels (1.35 to 1.76 degrees tall), question and answer 42 to 52, answer options 38 to 44, notes for grown-ups 40 to 46; no body text is smaller than 36 pixels (1.06 degrees). Every button is at least 3 degrees across. The longest page has 28 words and the longest note for grown-ups 49.
- In VR a small table with a big round orange GO plate is put within reach, between you and the board, when a lesson starts and whenever the board moves. Touch the plate with a hand to turn the page; each hand must move 0.22 m away before it can press again, and the table is placed clear of the hands when there is room (if there is none, the plate is not armed until a hand has left it), so placing it never presses it. Every action also has a button on the board.
- Controls: the ray and trigger (VR) or the mouse (desktop) on the board's buttons; A, X, E, Enter or Space turn the page. At most one page turns in 0.3 seconds, however GO was pressed. VR additions to the 2D lesson: "Previous page" on story pages after the first, and "Read again" on the question page. Nothing can be built while the board is open.
- The 2D safeguard line "This is for learning how money works. It is not advice to buy anything." is on the course list and at the foot of every lesson page.
- Wrong answers are kind and unlimited: the page says to try again and stays on the question.
- The goal line, after the story is done, says to take a lesson until all 42 are passed ("Block Academy: n of 42 lessons" while the board is open), the Goals page lists it, and What's new tells about the academy (six entries).
- A new activity `lesson` in the mode machine. While the board is open no battle, event, delivery, place or node key can start, and the board will not open during one of them (Professor Block says to finish the job first). The city stays alive around you. Menus, taking the headset off, the break reminder and another tab behave as everywhere else.
- Leaving a lesson at any page (Back, walking away beyond 5.5 m, reloading, switching player, leaving VR) loses nothing and pays nothing twice: progress is written only when a question is answered right, and the lesson starts again from its first page.
- Tools: `scripts/make-academy-strings.mjs` generates the lesson text from `play.html`; 411 scripted steps replay the 2D academy's rules and sounds against `vr/src/game/academy.ts` (`vr/test/academyScenarios.mjs`, `academy2d` in `vr/test/parity2d.mjs`, `vr/test/unit/academy.test.ts`); `E2E_ONLY=academy` runs only the academy checks.

### Changed

- Save format 4: each player gains `acad` (six numbers of seven lesson bits) and the six academy pieces in `owned` and `wear`. A 0.3.0, 0.2.0 or 0.1.0 save is converted with everything kept, after its original text is copied to a backup key once. A 0.3.0 build reads a format 4 save as newer and leaves it alone.
- The board's canvas is 0.75 of its layout size (893 by 788 pixels), so a page turn uploads about 2.8 MB instead of 5 MB, and nothing is uploaded when nothing on the page changes.
- Professor Block no longer says the academy opens soon; he offers it.
- The wardrobe panel is taller (1.3 m by 1.4 m) to fit the Academy tab, and the pieces count on the wrist panel and the desktop display is out of 16 ("Outfit pieces: 3/16").
- The What's new page now lists six entries about the academy.

### Fixed

- None recorded for this release.

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3) were used. Frame rate on Quest 2 (target 72 fps), and in particular a hitch when the board turns a page (each page turn uploads about 2.8 MB), the sharpness of the board at 0.75 texture scale, the comfort of the board at 1.75 m, reaching the GO plate standing and seated and that it does not press itself, the table's height when seated, how long a real lesson takes a child, the readability of Estonian pages, and everything listed for the earlier releases (the die, the node key, panel positions beside props, the picture tiles and stamps, Cody, the pizza box and the wrist panel, the event, pad reach, haptics, audio delay, taking the headset off) are all unverified on a device.
- One end-to-end check is intermittent: the notice board check "a real stamp is not the fake, and a new board comes" failed once in five full runs on a slow test machine and passed in the others. The cause is not known; the check now reports what it saw. The fade check for switching player was fragile in the same way and now reads the peak darkness recorded by the app.
- The reading time is an estimate, not a measurement: at 100 words a minute, English is about 41 minutes for all six courses (6.4 to 7.9 minutes per course, 46 to 79 seconds per lesson) and Estonian about 35 minutes, excluding mini-games and notes for grown-ups. No child has taken a lesson in VR.
- The feature modules in `vr/src/app` (including `academyFeature.ts` and `academyPanels.ts`) are covered by the end-to-end checks but not by unit tests of their own; the rules and placement maths are unit tested.
- Digger Dee's straw hat is not modelled (like Foreman Flo's). The chest's give-up confirmation and the opened chest were checked in screenshots in English only. A panel beside the player at close range may need a head turn to see.
- In VR the battle may face a different direction from where the player is looking, and nothing yet tells them to turn round. The two-tab warning is a short message only. The mirror may stand partly in front of Stylist Sky, and on a very narrow desktop window it may fall off the screen. Letters on the name labels are 0.90 degrees tall, slightly under the usual 1 degree. The Estonian word "edu" in the delete-player warning is still to be reviewed.
- Touch controllers are required in VR. Hand tracking is not requested and not supported.
- Only the Downtown part of the game. Not in this version: the other nine districts and their songs, cars and driving, companions, the ferry, car tag and the build race (Captain Coral, Marshal Max and Foreman Flo say they come later), quests, seasons and all online play.
- Only placed blocks can be broken, not the city's buildings.
- The save is separate from the 2D game's save. Nothing is shared between them.
- On desktop only keyboard and mouse are supported (no touch or gamepad), and browsers do not offer VR on `file://` pages.
- There is no volume setting.
- Texts are drawn with the system font. How it looks on the headset's font is unverified.

## [0.3.0] - 2026-12-15

"Downtown places": the six small places of the 2D Downtown, each a hands-on game with one Bitcoin idea inside it and no lesson attached. Like 0.1.0 and 0.2.0 it has not been run on a real headset; everything VR was tested only in headless Chromium and the IWER emulator (see Known limits).

### Added

The six places (a "?" sign floats above each; walk up and press Visit, or A, X or E)
- Miner's hut (idea: mining and difficulty). Roll a big die, or press Roll: a roll at or under the target finds a block, which pays coins and sends a block to your node. You get 12 rolls a day. The target starts at 30 and stays between 8 and 50: it gets 5 harder after a find within 2 rolls and 5 easier after 6 or more rolls without one. A found block pays 8 coins, then 4, 2 and 1 as your chain reaches 20, 40 and 60 blocks (the halving). In VR, with the hut's panel open, you touch the die with a hand and it tumbles in place for 0.9 seconds; it never flies off.
- Buried chest with Digger Dee (idea: backups; whoever has the words has the coins). She buries 20 coins under four words chosen from eight, shown once as picture tiles that also carry the word. Dig by pointing at the tiles in order; nothing is typed. The chest belongs to the device, so any player on this browser who knows the words can dig it up. Giving up asks first and loses the chest for good.
- Two-key vault (idea: two of three keys). The 2D keys are you, a companion and your node. In VR your node's key hangs on a hook at the node: take it by touching it, with A or E at the node when no block waits, or with the node panel's "Take the node key" button. It rides in your other hand. At the vault turn your key and the node key, then open the vault for 5 coins, once a day. The companion's lock says it is coming later.
- Lightning kiosk with Snack Stan (idea: payment channels). The normal way costs 3 coins and a 1 coin fee and gives 5 blocks after a 3 second wait. A lane costs 12 coins and a 1 coin fee to open; each buy then takes 3 coins from the lane and gives 5 blocks at once with no fee; closing the lane returns what is left minus 1 coin. A purchase that was paid is delivered even if you leave, switch player or reload the page.
- Notice board (idea: signatures). Three notes, one with a forged stamp (one square of the nine is flipped). Pick the fake for 2 coins, up to three times a day. Stamps differ by shape (crossed squares and empty squares) as well as colour. In VR every pick brings a new board, so a wrong guess cannot be followed by trying the other notes.
- Copycat Cody (idea: scams). He comes once a day with one of three tricks. Saying no is praised and the third no earns the title Scam Spotter on the Goals page. Saying yes costs up to 10 coins, up to 5 coins, or the buried chest if he asked for the secret words. He stays calm and at his corner, and the prize trick has its own closing line.
- A "?" sign above each place (one instanced mesh that does not move or blink), a Goals line "Places tried: n of 6", and a What's new page that lists the places. The halving festival message now says what the hut pays from then on.

Panels and comfort
- Place panels are 1.4 m by 1.3 m and read from 1.95 m. Beside a solid prop (the hut, the vault, the board) the panel stands 1.2 to 1.8 m from your eye and turns up to 120 degrees to the side until all of it is in plain view, so standing right against a prop never puts the panel inside it. Panels of places with a keeper stand beside the keeper like the wardrobe.
- Every button on every VR panel is at least 3 degrees across at its reading distance, so a ray held by a child can hit it. This is checked for every panel in both languages.
- The node key rides in the off hand and the hut's die is touched with a hand; nothing new is attached to the head.

Game rules and tools
- Daily limits use whole UTC days as in the 2D game. A clock set back counts as the latest day the player has seen, so a daily limit cannot be reset that way.
- New activities `place` and `key` in the mode machine. A place panel, a battle, DJ Zone's event and a delivery cannot run at the same time. While the node key is carried, rivals, Pizza Pat and DJ Zone say "Put your node key back first".
- Each place's rules replay 76 scripted steps through the 2D game's own code and through the VR code and compare every result (`vr/test/placeScenarios.mjs`, `places2d()` in `vr/test/parity2d.mjs`, `vr/test/unit/places.test.ts`).

### Changed

- Save format 3: the top level gains `chest` (four words from 0 to 7 and the coins in it, or none) and each player gains `fun` (the hut's rolls, the vault, the lane, the board, Cody, places tried, the latest day seen and a paid purchase). A 0.2.0 save is converted with everything kept, after its original text is copied to a backup key once. A 0.1.0 save is still converted. A 0.2.0 build reads a format 3 save as newer and leaves it alone.
- Name labels are hidden beyond 15 m (were 30 m) and figures beyond 40 m, and the die and the key are only drawn within 15 m, to keep the draw calls down now that the places add their own labels and figures. The props are merged into the city's single mesh.
- A character's talk panel stays up to 5.0 m away once shown (it appears at 4.5 m), so it does not flicker at the edge. The wardrobe closes beyond 5.5 m (was 4.5 m). A place panel closes beyond 5.5 m.
- The node panel has a button for the node key when it can be taken or is being carried.
- Some wording differs from the 2D game on purpose and is recorded as an exception in the tests: "Roll the die!", the Estonian "Lightningi kiosk", the chest warning "Anyone who knows them can take the chest." and the vault key labels.
- The coordinator `game.ts` grew to about 670 lines; the places are one more feature module (`vr/src/app/placesFeature.ts`).

### Fixed

- A talk panel or the wardrobe no longer closes and reopens when the player sways at the edge of its range.

### Known limits

- **Never run on a real headset.** Only headless desktop Chromium and the IWER WebXR emulator (an emulated Quest 3) were used. Frame rate on Quest 2 (target 72 fps), the reach to the die and to the node key's hook, how the key rides in the off hand next to the wrist panel and the pizza box, panel position when standing close to the hut, the vault or the board, the readability of the picture-word tiles and the stamps, how far Cody stands from the head and how he feels, plus everything listed for 0.1.0 and 0.2.0 (pad reach for a child, wrist panel, event margin, haptics, audio delay, taking the headset off) are all unverified on a device.
- Digger Dee's straw hat (a Sunset Shore piece) is not modelled, so she wears nothing, like Foreman Flo.
- The chest's give-up confirmation and the opened chest were checked in screenshots in English only.
- A panel beside the player at close range may need a head turn to see.
- The new feature modules in `vr/src/app` are covered by the end-to-end checks but not by unit tests.
- In VR the battle may face a different direction from where the player is looking, and nothing yet tells them to turn round. The two-tab warning is a short message only. The mirror may stand partly in front of Stylist Sky, and on a very narrow desktop window it may fall off the screen. Letters on the name labels are 0.90 degrees tall, slightly under the usual 1 degree. The Estonian word "edu" in the delete-player warning is still to be reviewed.
- Touch controllers are required in VR. Hand tracking is not requested and not supported.
- Only the Downtown part of the game. Not in this version: the other nine districts and their songs, cars and driving, Block Academy, companions, the ferry, car tag and the build race (Captain Coral, Marshal Max, Professor Block and Foreman Flo say they come later), quests, seasons and all online play.
- Only placed blocks can be broken, not the city's buildings.
- The save is separate from the 2D game's save. Nothing is shared between them.
- On desktop only keyboard and mouse are supported (no touch or gamepad), and browsers do not offer VR on `file://` pages.
- There is no volume setting.
- Texts are drawn with the system font. How it looks on the headset's font is unverified.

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
