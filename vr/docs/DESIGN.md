# Design

The player-facing design of Blocktown Groove VR 0.9.0 "Hand tracking, accessibility and performance" (alpha), with the numbers the code uses. Source files are cited by repository-relative path. See [ARCHITECTURE.md](ARCHITECTURE.md) for how it is built.

Testing status, stated once and meant everywhere in this document: the app has been run only in headless desktop Chromium and in the IWER WebXR emulator (an emulated Quest 3). It has never run on a real Meta Quest headset. Every number below about reach, distance, size and comfort is a design decision made from the code, not something confirmed on a device. The first headset session is described in [TESTING.md](TESTING.md).

## 1. Who it is for

- The player: a child who plays the 2D game, using a Meta Quest 2 or newer in the Meta Quest Browser with Touch controllers. The start screen states that Meta Quest is for ages 10 and up and that players aged 10 to 12 need an account set up by a parent (text in `vr/src/i18n/strings.ts`, key `safety5`). The app does not check age.
- The grown-up: sets up the play space, chooses comfort settings with the child, and can follow the device checklist in TESTING.md.
- The developer: needs a version that runs on a desktop screen too, so there is a keyboard and mouse fallback.

The app inherits the 2D game's principles: no free text, no typed names, no adverts, no trackers, no real-money purchases (coins are earned in the game and spent only in Stylist Sky's shop and for delivery fees), no pressure mechanics, both languages for every string. It goes further on one point: with online play off, which is the default, it makes no network request at all, and its content security policy allows connections only to the three relays of the 2D game's online play (`vr/src/index.html`), which the app opens only while a grown-up has switched online play on for the player being played (see "Online play" in section 9).

## 2. Comfort rules (binding)

These are requirements. A change that breaks one is a bug, even if it makes the game feel better. "Where enforced" names the code that implements the rule. "Checked by" says what would catch a regression today; where it says "review and device checklist", no automatic test exists.

| # | Rule | Where enforced | Checked by |
|---|---|---|---|
| C1 | The view moves only because the player asked. No camera animation, shake, bob or automatic movement. The rig changes only through walking, turning and teleport input, when the session starts (placing the player at the spawn), and when a player is switched in VR (the move waits until the view is fully dark). | `vr/src/app/player.ts` (`walk`, `turnAroundHead`, `placeHeadAt`), called only from `vr/src/app/locomotion.ts` and from `placeXrAtSpawn` and `updateRespawn` in `vr/src/app/game.ts` | Review; e2e moves the player only by input, and checks that a switched player is moved to the spawn behind a fade |
| C2 | Teleport is the default way to move. | `defaultSettings` in `vr/src/save/schema.ts` (`move: 'teleport'`) | `vr/test/unit/save.test.ts` (defaults) |
| C3 | A teleport never shows the player sliding. The screen fades to black, the position changes only when it is fully dark, then it fades back in. Leaving VR, opening a menu or starting a battle clears any fade and pending teleport, so the view is never left dark. | `Comfort.fadeOut`, `fadeIn`, `dark`, `reset` in `vr/src/xr/comfort.ts`; `Locomotion.updateTeleport` and `reset` in `vr/src/app/locomotion.ts` | e2e: teleport moves the player; leaving VR during a fade clears it and no teleport fires later. The fade itself by review and device checklist |
| C4 | Smooth walking is opt-in. It is relative to where the head faces, has no acceleration and no bob, and never exceeds 2 m per second (`SMOOTH_SPEED`). Speed follows the stick position at once, with a dead zone of 0.15. | `Locomotion.xrMove` | e2e asserts the speed is at most 2 m/s |
| C5 | While walking smoothly, the edges of the view darken (a vignette). It is on by default and can be switched off. It is not used for teleporting. | `Comfort.update` with `Locomotion.smoothAmount` and the player's `settings.vignette` | e2e asserts the vignette is present during smooth walking; how it feels is for the device checklist |
| C6 | Turning is in steps (30 degrees by default, 45 optional). There is no smooth turning. A step happens once per flick: the stick must pass 0.7 and return below 0.3 before it can turn again. With smooth walking only the main-hand stick turns. | `Locomotion.snapTurn` and `xrMove`; `STICK_ON`, `STICK_OFF` | e2e asserts one step of 30 degrees |
| C7 | The horizon never tilts. The rig is only ever rotated about the vertical axis, and no roll is applied anywhere. | `turnAroundHead` in `player.ts` | Review |
| C8 | No flashing or strobing. Fades and the vignette are eased; arrows grow in over their first half metre; a pad glow fades out over a quarter of a second; feedback words stay for 0.6 s. No effect fills the view with light. | `Comfort.update`; `BattleView.update` (`dt * 4` glow decay, `grow`); `Battle.updateHud`; `Confetti` (slow fall, fixed colours) | Review and device checklist |
| C9 | The game pauses when the headset is taken off, a system menu opens or the page is hidden. Game time and the battle clock freeze, the music goes quiet, and the world does not advance. A battle resumes from the same moment and nothing is missed while paused. | `startVr` (`visibilitychange` on the session) in `vr/src/xr/session.ts`; `Overlays.pauseForInterruption`, `Overlays.open`, `AudioEngine.pause` and `PausableClock` in `vr/src/audio/` | e2e: headset off in the middle of a battle freezes battle time with no misses and it resumes. A real headset's behaviour is unverified and is in the device checklist |
| C10 | After 20 minutes of play the game suggests a break. Time with a menu open does not count. | `BREAK_MINUTES` and `Overlays.tickPlayTime` in `vr/src/app/overlays.ts` | `vr/test/unit/dialogs.test.ts` checks the dialog text, not the timer |
| C11 | Panels live in the world. They are never attached to the head. Menus and toasts are placed once in front of the player and then stay put. Panels beside characters and the node follow where the player stands, not where they look, at a reading distance, a little below eye level and tilted to face the eye, on the open side of the character. The exceptions, each limited as stated: (1) the wrist panel is attached to a hand; (2) the comfort vignette and fade are head-attached overlays that only darken; (3) the event's countdown board is placed 2.5 m in front of the head, upright and 0.15 m above eye level, and then stays put, jumping to a new place in front of the head (no animation) only when it is more than 70 degrees off the head direction, nearer than 1.5 m or farther than 4 m; (4) the pizza box is held in the off hand (attached to the controller, not the head) with the seconds on its lid; (5) the wardrobe mirror is a figure that stands beside Stylist Sky, and beside the look creator while it is open (it turns to face the player but is never attached to them); (6) the node key hangs on a hook at the node and, once taken, rides in the off hand (attached to the controller, not the head) until it is put back or used at the vault; (7) the hut's big die is a prop that a hand touches: it tumbles in place and never moves toward the player; (8) a place's panel is placed beside the place and may stand up to 120 degrees to the side of the line to the prop when the player is pressed against it, so that it is always in plain view (C23); (9) the Block Academy board is placed once when it opens, about 1.75 m from the eye and 0.1 m below it, beside Professor Block, and then stays put: it is placed again (a jump, no animation) only after the eye has moved more than 0.6 m from where the board was placed, never when the head turns; (10) the GO table, a small table with a round orange plate, is placed between the eye and the board 0.42 m ahead and 0.34 m below the eye (at least 0.6 m above the floor) when a lesson starts and whenever the board moves, and is never attached to the head or the hand; (11) the "Sailing" panel of a trip is drawn once and placed once, 1.6 m ahead of the head's direction and 0.1 m below the head, and stays there while the head turns (it is on screen only during the dark hold of a trip); (12) Captain Coral's guide is placed like a place's panel beside Coral and is never attached to the head. | `placeInFront` in `vr/src/app/core.ts`; `nearPose`, `nodePose`, `openSidePose`, `boardPose`, `boardNeedsMove` in `vr/src/app/placement.ts`; `attachWrist` in `vr/src/app/huds.ts`; `DeliveryFeature.holdBox`; `ShopFeature.placeMirror`; `PlacesFeature.holdKey`, `touchDie`; `placePose`, `propPose`; `classroomPose`, `classroomNeedsMove`, `tableSpot` in `placement.ts`, `AcademyFeature`; `TravelFeature.showSailing` and `placePose` in `vr/src/app/travelFeature.ts` | `vr/test/unit/review.test.ts` and `downtown.test.ts` (placement over many eye heights, distances and angles, the board's re-placement rule, the wardrobe within its reading distance from anywhere it opens); e2e checks the box is in the off hand, the creator is in front of the player, the key is taken at the hook and rides in the other hand, and every place panel opened from close range is in plain view, and the academy board does not move when the player looks around or takes a small step; `vr/test/unit/academyReach.test.ts` (the board in plain view with Block beside it from every standing spot, moved only after 0.6 m, bottom row above the table, the table within reach); the rest by review |
| C12 | The dance pads must be reachable without stretching, whether the player stands or sits. They are placed from the head position at the moment the battle starts, about 33 to 35 degrees below eye level, and seated play raises the player by 0.45 m so heights match standing play. Reach is computed for a body of about 140 cm. | `VR_PADS`, `CHILD`, `gripReach` in `vr/src/game/padLayout.ts`; `SEATED_OFFSET` in `player.ts` | Unit tests of the angle, the reach and the spacing; e2e reaches the pads with an emulated controller. The body sizes are assumed, not measured, so real reach is unverified |
| C13 | Nothing moves the player during a battle. There is no teleport, turn or walking while a battle runs, and sitting or standing cannot be switched. The rival is moved to the player, not the other way round. No story or Freeplay battle can start while the event or a delivery runs. | `BattleFlow.update`, `BattleFlow.canStart`; `Battle.start`; `Game.action` (posture guard) | `vr/test/unit/dialogs.test.ts` (the posture row is hidden in a battle); `downtown.test.ts` and e2e (no battle during a delivery, Freeplay disabled with a reason); otherwise review |
| C14 | Colour is never the only cue. Arrows differ in direction as well as colour; the node panel states its facts in words; feedback is written ("PERFECT", "GOOD", "MISS"); an invalid teleport target shows a red arc and no landing ring. | `LANE_ROT`, `LANE_COLORS` in `battleView.ts`; `paintNode`; `TeleportView.show` | Review |
| C15 | A safety notice is on the same screen as the Enter VR button, before play, in both languages. | `StartScreen.render` in `vr/src/ui/startScreen.ts` | e2e checks the Estonian heading; wording by review |
| C16 | If the player walks into a wall, a tree, the node or a block in their room, the view dims almost to black (92 percent) within about a quarter of a second, and they can always step out: a move that does not go deeper is allowed. A block at foot or head height stops walking, so nobody walks under an overhang with their head in it. | `Comfort.update` (`inside`), `Locomotion.headInside`; `moveWithCollision`, `penetration` in `vr/src/world/walk.ts`; `BlockGrid.blocksWalkAt` in `vr/src/world/blocks.ts` | Unit tests of collision and of walking under blocks; e2e asserts the dimming and that it clears. How it feels is for the device checklist |
| C17 | Text is large enough to read: capital letters at least 0.9 degrees tall at the distance each panel is read from (`MIN_TEXT_DEG`; the usual guidance is about 1 degree, so this is slightly under it). | `vr/src/ui/panelSizes.ts` | Unit and e2e layout checks of every panel in both languages (smallest measured: 0.94 degrees with real fonts) |
| C18 | Without a controller the player is told what to do. If only the other controller is tracked it points and confirms; with none, a panel asks the player to pick them up (hand tracking is experimental and off by default since 0.9.0; the panel also says where the setting is). | `Controllers.pointerHand`, `Huds.updateControllerHint` | e2e: one controller off, then none |
| C19 | The event moves the circle, never the player: the player keeps up by walking or teleporting. Being outside the circle only changes a line on the board and in the goal line; it never darkens or tints the view. The player counts as inside up to 1 m past the line and may be outside for 3 seconds before the run ends. The run ends with a calm message and no penalty. | `ZoneRun.step`, `ZONE_MARGIN`, `ZONE_GRACE` in `vr/src/game/zone.ts`; `ZoneFeature` | `downtown.test.ts` (margin, grace, the end ring wider than arm's reach, the start ring big enough to be inside at once); e2e (outside the circle the view is not darkened, staying out too long loses with no reward, in VR teleporting keeps up). Whether the margin and grace suit real players is for the device checklist |
| C20 | The event's dancers stand and walk only on free ground and never come nearer than 1.2 m to the player's head, also when they leave the floor; a dancer who would pass through the player turns aside. | `vr/src/game/zoneDancers.ts` (`DANCER_SPACE`) | `downtown.test.ts` (dancers). Whether 1.2 m feels right is for the device checklist |
| C21 | A delivery has no alarm and no time pressure beyond what the player chose: the time is generous (twice the 2D time; a no-fee delivery needs no more than 1.5 m/s of walking along the streets, tested for 200 random destinations), a late pizza just pays nothing, and the fee is only taken when the delivery starts. | `VR_TIME_FACTOR`, `deliveryTime`, `payFee` in `vr/src/game/delivery.ts`; `DeliveryFeature.action` | `downtown.test.ts`, e2e (fee not taken when a delivery cannot start; a late pizza pays nothing). How the time feels is for the device checklist |
| C22 | The crown moment is calm: paper squares drift down slowly over the plaza for 10 seconds in fixed colours, and a normal menu page opens. Nothing flashes and the view never moves. It is shown once for each player. | `vr/src/world/confetti.ts`; `StoryFeature.afterWin`, `showCrownIfDue` | e2e (the page opens with confetti in the world; it is shown once, also after a missed one); the look by review and device checklist |
| C23 | A place's panel is always in plain view: its centre and both side edges are on open ground and no solid thing is between it and the eye. For a prop (the hut, the vault, the board) it stands 1.2 to 1.8 m from the eye and turns up to 120 degrees to the side until that is true, so standing right against a prop puts the panel beside the player, not inside the prop. It closes beyond 5.5 m, a metre past where Visit is offered, so swaying at the edge does not flicker it. | `panelSeen`, `placePose`, `propPose` in `vr/src/app/placement.ts`; `LEAVE_RANGE` in `placesFeature.ts` | `vr/test/unit/places.test.ts` (plain view from every spot a player can stand, the closest included; no flicker at the edge); e2e (each prop's panel opened from close range is in plain view, 1.0 to 2.0 m away). Whether a panel at 120 degrees needs a head turn to read is for the device checklist |
| C24 | Every button on every VR panel is at least 3 degrees across at the distance the panel is read from (`MIN_TARGET_DEG`), so a ray held by a child can hit it. | `MIN_TARGET_DEG`, `pxDegrees` in `vr/src/ui/panelSizes.ts` | The panel layout check, for every panel in both languages (unit and in a real browser) |
| C25 | The places never rush or frighten. The only timer is the kiosk's 3 second wait, shown as a bar; a purchase that was paid is delivered even if the player leaves, switches player or reloads. The chest's coins are taken only after the player says they have the words, and it is never buried over another chest. Copycat Cody stays at his corner, is calm, and a no is praised. Daily limits count whole UTC days and the clock cannot be set back to reset them. | `PlacesFeature` (`settleWait`, `refresh`, `chestAction`, `day`); `fun.paid`, `fun.maxDay` in the save | `places.test.ts` (rules, days), e2e (the kiosk across a close, a player switch and a reload; the chest not buried over another; a clock set back) |
| C26 | Lesson pages are short and calm. One idea per page: a story page, the mini-game, the question, the answer explained, and the note for grown-ups on its own page. No page scrolls. No page is longer than 50 words (story pages 45), and the longest in the game has 28 words (the longest note for grown-ups 49). Body text is at least 36 px, 1.06 degrees at the board's reading distance (`LESSON_TEXT_DEG` 1.0, stricter than the 0.9 of C17), drawn as large as the page allows. The note for grown-ups is never forced: it sits behind its own button. The 2D safeguard line "This is for learning how money works. It is not advice to buy anything." is on the course list and at the foot of every lesson page. A wrong answer is never punished: it says to try again, stays on the question, and can be tried as often as wanted. | `vr/src/app/academyPanels.ts` (`BOARD_MIN_FONT`, the size tables, `foot`); `LESSON_TEXT_DEG` in `vr/src/ui/panelSizes.ts` | `vr/test/unit/academyReach.test.ts` (page lengths in both languages); the layout check of every page in both languages with real fonts; e2e (a wrong answer says try again for every lesson) |
| C27 | Pressing GO can never turn pages by accident. At most one page turns in 0.3 s from any source (the plate, A or X, the trigger on the board, E, Enter, Space). The GO plate is only touched with a hand tip within 0.12 m, and each hand must first move 0.22 m away before it can press again; the table is placed clear of the hands, and a hand already at the plate cannot press it until it has left. Every action also has a button on the board, so the plate is never the only way. If there is no clear place, there is no table. Leaving a lesson at any point loses nothing and pays nothing twice. | `GO_COOLDOWN`, `GO_TOUCH`, `GO_RELEASE` and `touchGo` in `vr/src/app/academyFeature.ts`; `tableSpot`, `TABLE_HAND_CLEAR` in `vr/src/app/placement.ts` | `academyReach.test.ts` (never put where a hand is, never in a wall, no table when nothing is open); e2e (two GO presses within 300 ms turn one page; starting a lesson with the hand where the table goes does not press GO; the other hand resting by the plate does not stop the main hand) |
| C28 | Travel is a fade, never a ride. Nothing carries the player between districts: the view fades to black, stays dark for 1.4 s behind one calm panel, the district changes while nothing can be seen, and the view fades back in with the player standing at the ferry's landing and facing the clearest way (the longest free line of the eight compass directions, at least 6 m open in every district). The trip never moves the viewpoint through the world and never shakes, slides or flashes. | `TRAVEL_HOLD` and `TravelFeature.showSailing` in `vr/src/app/travelFeature.ts`; `Game.goTo`, `arrive`, `updateRespawn`, `uploadShown`; `clearestYaw` in `vr/src/world/walk.ts` | `districts.test.ts` (facing the longest of eight ways, at least 6 m open); e2e (the view goes fully dark with the panel, the swap happens only while dark, the player arrives at the landing and the fade-in is lit, the textures are sent while dark). How it feels is for the device checklist |
| C29 | Nothing moves the player during a trip, and a trip never surprises them. Walking and teleport are off while the activity is `travel`, an aimed teleport is cancelled when the trip starts, and nothing else (a battle, an event, a delivery, a place) can start. A menu, the headset coming off or the system menu brings the view back at once and the trip waits; leaving VR, switching player, or another tab changing the player calls the trip off and leaves the player in their own district, in the light. The unlock is checked again on arrival. | `Game.goTo`, `locomotion.reset()`, the `travel` checks in `Game.frame`, `updateRespawn`, `profileChanged`, `switchProfile`, `leavePlay` | e2e (no teleport is aimed or made during a trip; the headset off during a trip pauses it in the light and it goes on after resuming; another tab's progress, leaving VR and a player switch call it off) |
| C30 | The new districts add no motion or flash to the player's view. Frosty Harbour's ice is a look only: nothing slides the player. Its snow gusts, a white flash over the arrows in 2D, are a few flakes (48 small cubes) drifting beside the track on beats 10 to 14 of every 16 (about two seconds), rising and falling smoothly in opacity, never over an arrow or a pad. Lightning Hills' arrows speed up with the combo up to 1.6 times as in 2D, but the speed eases in over about 0.3 s so a miss does not make every arrow jump nearer, and only the arrows move. No district has a city snow overlay. | `slip` in `vr/src/game/districts.ts` (not used to move anyone); `BattleView.buildSnow`, `update`; `ADJ_EASE`, `easeSpeed`, `adjSpeed` in `vr/src/game/chart.ts` | `chart.test.ts` and `districts.test.ts` (the easing and the speed limit); the snow is checked by review and screenshots only. Whether it is calm enough is for the device checklist |
| C31 | The events on foot are paced for walking and never punish. Each event's 2D time is multiplied (shells 3.5, lanterns 3, payments 4.6) so that every run can be walked at 1.5 m/s along streets, even round the player's own blocks and the node; things to collect stand still, with a faint beam, and are collected by walking within 1.75 m; running out of time ends the run calmly and pays nothing; nothing moves the player and nothing flashes. Deliveries in Lightning Hills get 2.6 times the 2D time (the others twice) for the same reason. A tour starts no event. | `HUNTS`, `huntTime`, `COLLECT_RADIUS`, `huntSpots` in `vr/src/game/hunt.ts`; `HuntFeature`; `VR_FAST_TIME_FACTOR` in `vr/src/game/delivery.ts` | `hunt.test.ts` (every run walkable at 1.5 m/s); e2e (each event is lost calmly and won on foot in each district). How the pace feels is for the device checklist |
| C32 | No driving in the headset until an observed headset test. While `VR_DRIVING` is false (0.6.0), a car never moves in an XR session and nothing seats the player: parked cars are scenery there, beside one a note says "Driving in the headset is not ready yet. You can drive on a computer.", and the Settings row reads "Driving (computer only)". The lock has two layers: every way in refuses, and the car's own update, move, roll and turn refuse (and take a player out of a car, if one were ever in one). Flipping the constant is allowed only after the observed test in [TESTING.md](TESTING.md) ("Before unlocking VR driving"), with a grown-up present. | `VR_DRIVING` in `vr/src/game/drive.ts`; `CarsFeature.vrLocked`, `ask`, `enter`, `seatPlayer`, `update`, `move`, `roll`, `turn`; `vr/src/app/dialogs.ts` | `vrLock.test.ts` (the constant is false; the note and the computer-only row); e2e part `vrLock` (parked cars are scenery with the note and no button; the Drive actions do nothing; the stick held 3 s moves no car and seats nobody; a computer drive followed by Enter VR leaves the player on foot) |
| C33 | Any future movement of the player by a vehicle in VR happens only seated and only after sitting has been observed, never claimed. Posture settings and eye height alone are not trusted: the player stands beside the car, presses Drive from a steady standing eye, then sits (the eye comes down 0.25 m and stays down 0.5 s). Standing up ends the drive. The designed rules are kept in the code and unit tested but locked (see "The headset rules that are designed but locked" in section 9). | `vr/src/game/seatWatch.ts`; `CarsFeature.standingPress`, `takeSeat` | `seatWatch.test.ts` (the gate, the press, the baseline, glitches, review cases); not run on any person |
| C34 | Every exit and stop that moves the view or the player happens in the dark. Getting out, the menu while moving, the break reminder, a recentred view, a player switch, another tab's progress, standing up and a stop that could not be eased all go through the dark queue: the car stops and the player is moved while the view is black, and the view stays black one frame more. A car that can ease to a stop for what is ahead does so (never faster than 7.5 m/s squared) with no fade; one that cannot rolls on at the same speed under the fade and stops a hair short. Nothing may leave the view black: a watchdog brings it back after 2 s unowned and 6 s owned. | `vr/src/app/darkQueue.ts`; `Comfort.claim`, `snapBlack`, `WATCHDOG`, `OWNED_LIMIT`, `SNAP_HOLD` in `vr/src/xr/comfort.ts`; `rollOn`, `canEaseOff` in `vr/src/game/drive.ts` | `darkQueue.test.ts`; `drive.test.ts` (eased and rolled stops for any frame time); e2e `desktop` part (the menu while moving goes black first, getting out is in the dark, with every update failing the view still comes back). The headset parts of the e2e are skipped while locked |
| C35 | The battle twists of districts five to ten never flash. Every brightness or colour change in a twist is eased in and out and changes no faster than about once a second (about 1 Hz is the ceiling; the fastest is Neon Night's dim at about 0.47 Hz), and no change is as large as the 2D one: arrows never go below 70 percent brightness, the warm tint is 40 percent at most, and the sand and bubbles are 30 and 35 percent see-through. The 2D strobe and shake are replaced, not toned down (see the twist table in section 6). | `updateTwist`, `buildSand`, `buildBubbles` in `vr/src/game/battleView.ts`; `TWIST_HINT` in `vr/src/game/battle.ts` | `twists.test.ts` (the exact bound on the fastest change, never below 70 percent, the tint never darker than 60 percent in any colour); screenshots. How calm it feels is for the device checklist |
| C36 | Twist effects are never between the eye and the pads. The sand band and the bubbles are placed from the farthest pad outwards and stay at least `TWIST_CLEAR` (0.35 m) beyond it and inside the track, whatever the track length (2 to 4 m) and in VR and on a screen; Frosty Harbour's snow stays beside the track. | `trackZ`, `farPad`, `TWIST_CLEAR` in `battleView.ts` | `twists.test.ts` (every mode and track length, within the track and beyond the pads by 0.35 m); the independent review's Medium finding about sand and bubbles in front of the pads is fixed and tested |
| C37 | Every arrow reaches its pad exactly where and how it would without a twist. Cloud Harbour's sway is at most 6 cm and gone over the last 40 percent of the track; Star Station's arrows turn once on the way and are upright for the last 15 percent. Timing and judging are unchanged (the chart and the judge never see a twist). | the `sway` and `spin` terms in `BattleView.update` | `twists.test.ts` (arrive exactly on the pad, upright; sway at most 6 cm and under 0.2 m/s sideways; upright for the whole last 15 percent) |
| C38 | World effects stop under every menu and never pop. Volcano Valley's embers and Coral Deep's bubbles run on their own clock that advances only while no menu, pause or break reminder is open, so nothing moves under an overlay and nothing jumps when play resumes; each speck grows in and shrinks away (nothing appears or vanishes at more than a speck's size); they stand in the world (nothing follows the view, nothing tints it) and rise at 0.2 to 0.35 m/s. Nothing in a new district is attached to the view, nothing moves the player, and every district is at ground level. A world bubble may pass through the head; that is for the device checklist. | `Drift` in `vr/src/world/drift.ts`; `Game.frame` (`this.drift.update(dt)` only with no overlay) | `twists.test.ts` (no particle appears or vanishes at more than a speck's size, all stand in the district, the clock stops when not updated and nothing jumps after); e2e `calm` part (embers move in play, stand still under the menu and go on from where they stopped); the independent review's Medium finding about world effects moving under menus is fixed and tested |
| C39 | The numbers of the events are readable from every side. Number cards (beacons, backup words and Star Station's fee parcels) are 0.5 m by 0.36 m, readable from about ten metres, and turn about the vertical axis only towards the player, eased and never faster than 2 radians a second, so they never spin. They hang with their bottom edge 2.05 m up, above the head of a tall adult, so no card is ever at eye height, and a card holds still while the player is within 1 m of it (it turns again beyond 1.3 m), so it never flips about beside the head. After a teleport or a snap turn the cards face the player at once. The beam over a thing starts above its card and never hides the number; in an ordered event only the next thing has a beam. In Star Station the parcels keep the 2D colours (orange for a fee of 5 or more, brown below) and the number is the exact cue, so a parcel is taken only by stepping onto its tile (within 0.8 m, not the 2D 1.75 m) and no two parcels share a tile. There is no alarm and no red when the time is low. | `faceCards`, `paintCards`, `CARD_W`, `CARD_H`, `CARD_MAX_SPIN` in `vr/src/app/huntFeature.ts`; `radius` and `feeSpots` in `vr/src/game/hunt.ts` | `huntCards.test.ts` (a player who walks round to the far side still sees the number within three seconds; a card turns a small step a frame; the beam starts above the card; the card's bottom edge at 2.05 m or higher in every numbered event; no turning inside 1 m; facing at once after a teleport; the parcel colours); `hunt.test.ts`; the independent review's High finding (numbers readable from one side only, which could stall the story at Star Station) is fixed and tested. The cards stand still under a menu |
| C40 | Network events never move the player, never flash, and never open a panel during a battle. Everything a relay sends is checked, and the only things it can change are what a panel shows (preset names and numbers) and, for a dance room, the start of the room's own song. A page opened by a network result (a found build) opens only if the player is still on the page that asked for it. If the relays drop, the song goes on and the board says "Connection lost. Your dance goes on." | `OnlineFeature` (`route`, `updateQuery`, `startSong`, `lost`); the limits in `vr/src/net/protocol.ts` | `netPolicy.test.ts` (a guest whose room page is closed never starts a song; a flood is dropped); e2e `hostile` and `drop` parts (a flood of forged events, oversized, out of range; a relay that drops mid-song). Nothing was tried against a public relay |
| C41 | The room scoreboard is calm and out of the way. It hangs 1.3 m to the left of the battle's own board (the board is 2 m ahead and 0.3 m above eye height), turned towards the player, 0.8 m by 0.8 m, read from 2.4 m, and is redrawn at most every 2.5 s and only when something changed, so it cannot flicker. The room page itself redraws at most every 1.5 s. It never covers the pads or the arrows' track. | `Battle.side`, `PANEL_SIZES.roomBoard`; `OnlineFeature.updateBoard`, `ROOM_BOARD_MS`, `ROOM_PAGE_MS` | `netPolicy.test.ts` (a room sends at most every 2.5 s when changed); e2e `vr` part (the room scoreboard and the budgets in emulated VR). Position and readability are for the device checklist |
| C42 | A room's song starts only when the player can take it. A guest's song starts from the host's message only while the room page is open, no battle is running and the game is not paused or hidden (a headset taken off with the room page open starts nothing), and never while the guest's own song is under way (a guest on game 1 is not moved to game 2). The host's button only works in play mode with no song running. The battle is then laid out where the player stands, as any battle (C13). | `OnlineFeature.viewing`, `startSong`, `roomAction`; `Room.apply` | `netPolicy.test.ts` ("H1", "H1 and L5": not viewing starts nothing, a guest on game 1 is never moved to game 2); e2e `room` part. This is the independent review's High finding, fixed and tested |
| C43 | During a room song the city's name labels are hidden. Each label is a draw call (two in a headset) and the room scoreboard is in view, so the draw-call budget is kept. | `Cast.hideLabels` (set in `Game` while a battle in a room runs) | e2e `vr` part (the budgets with a room scoreboard) |
| C44 | Captions never cover the lanes or the pads, never flash or move once shown, and last 2.5 seconds. On a screen they sit at the bottom middle apart from toasts; in VR on a small panel placed once well below the eye, and in a battle to the right of the score board, beside the lanes. A new caption replaces the old; a caption shown in VR never moves and a repeat extends it. In a battle the caption and the room scoreboard are placed from their grown sizes, 2 degrees clear of the score board. Only sounds that carry news have one (well done, not this time, coins, a block, a start); a click and the hits and misses of a battle have none, because the battle's own words already say them. | `captionFor`, `CAPTION_SECONDS`, `CaptionsFeature` in `vr/src/app/captionsFeature.ts`; `PANEL_SIZES.caption` | `access.test.ts` (which sounds are captioned); e2e `access` (a battle's start caption at the bottom right on a screen, beside the score board and right of every lane in VR) |
| C45 | Calm mode is one switch for everything calm and clears only what it set. It turns on calm battles, which remove visual effects only (the dimming, sway, sand band, tint, bubbles, spin and snow gust, and a room's dimming), with the same chart so the same score; faster or mirrored arrows and Lightning Hills' speed-up stay, because they are part of the game, and the hints list exactly the twists that are on, a calm world (no drifting embers or bubbles), teleport and the vignette. Each part can be set alone; turning calm mode off clears only the calm parts, so teleport and the vignette stay. | `calmOn`, `applySettingAction` in `vr/src/app/dialogs.ts`; `calmRival` in `vr/src/game/battle.ts`; `Game` (the mood is dropped while calm world or lower detail is on) | `access.test.ts` (calm mode is one switch for all its parts; calm battles keep the chart); e2e `access` (the twist gone and back, the drifting specks gone and back) |
| C46 | Every panel passes the layout check at every text size (100, 120 and 140 percent) in both languages, and its buttons stay pressable. Text size grows every panel with its text; no text is made smaller to fit. | `TEXT_SCALES` in `vr/src/ui/panelSizes.ts`; `Panel.setScale` | the panel layout check in `panels.test.ts` and e2e (it runs at every size in both languages); e2e `access` (text size 140 percent with the pointer still pressing buttons) |
| C47 | The four lanes are told apart by the direction of their arrow alone, never by colour alone. The high-contrast setting makes every arrow white; the arrows already point left, down, up and right, a quarter turn apart. | `CONTRAST_ARROW`, `LANE_ROT` in `vr/src/game/battleView.ts` | `access.test.ts` (arrows told apart without colour) |
| C48 | One-handed play needs no second hand anywhere. Everything is on the main controller: its stick turns in steps and teleports (or walks, with smooth walking), pressing the stick shows or hides a floating wrist panel (placed once in front of the player, not on the head), the trigger points and presses, the grip breaks blocks, A or X talks, carried things ride in that hand, and in VR a double arrow counts with one touch on either pad. Left-handed play is the mirror and is checked mirrored. A seated lift of 30, 45 or 60 cm keeps the pads, the die, the key hook, the GO plate and the academy table within reach, and cannot be changed in a battle. | `Battle.oneHand`, `pressPair` in `vr/src/game/judge.ts`; `Huds.toggleFloat`; `gripReach`, `seatedReachable` in `vr/src/game/padLayout.ts` | `access.test.ts` (one touch on a double arrow, seated reach at every lift); e2e `access` (the floating wrist panel, the main hand carrying, walking on the main stick, the left hand, the lift at 30, 45 and 60). The one-touch double arrow is unit-tested only |
| C49 | The game suggests a performance setting at most once per session, never in a battle or a menu, and never switches a setting itself. After 10 seconds of frames slower than 16 ms in play in VR it shows one toast about lower detail. It is off on localhost and file pages. | `watchSpeed`, `SLOW_FRAME_MS`, `SLOW_FOR` in `vr/src/app/game.ts` | e2e `access` (lower detail and its hint, never in a battle). The real frame rate cannot be confirmed without a headset |
| C50 | Hand tracking is off by default and experimental, with the same safety rules as a controller. It is an optional session feature and hands are never used while the setting is off. Pinch has a gap between closing (2 cm) and opening (4 cm) and must last 0.05 s, so it does not chatter; losing a hand while pinching cancels, never presses or teleports; a teleport made by the other hand's pinch still fades (C3); both hands lost for 1 s pauses the game, except in the middle of a teleport or with a menu open. No smooth walking or turning by hand. A palm is shown only while its hand is tracked this frame (wrist, thumb tip and index tip posed); a missing hand's carried thing rests at the player's side and its wrist panel is hidden; the pointing hand never starts a pinch teleport and a pinch re-arms only after the fingers open. In a battle, one-handed with only the main hand tracked, the palm held towards the face, still (under 0.15 m/s) and within 0.4 m below the eye for 1 s opens the menu and pauses, once until the palm turns away (thresholds untested on a headset). Known gap: a frozen pose is not detected, and the emulator cannot test a hand that disappears, so that is unit-tested with recorded data only. | `PinchMachine`, `PINCH_ON`, `PINCH_OFF`, `PINCH_HOLD`, `palmTowardsEye` in `vr/src/xr/pinch.ts`; `Game.watchHands`, `HANDS_LOST_PAUSE` | `access.test.ts` (a recorded pinch presses once and releases once; hovering never presses; a passing tip does not press; a lost hand cancels); e2e `access` `hands` part with the emulator's hands. Never tried on a headset |
| C51 | World panels are placed from their grown size at every text size, through one placer. A panel is lowered first (its top at most 35 degrees above eye level) as far as the floor allows; its bottom edge is at least 0.3 m above the floor, the only hard limit; then it is moved straight back, never nearer, for the floor or for looking at most 80 degrees across or tall. The size asked for is used only if its text looks at least as large as at 100 percent from that eye and the pose is clear of walls, in plain view and not behind its character; otherwise the size steps down by 0.05 to 100 percent at least. Number cards and the pizza lid stay at 1.0. The side last used is tried first, a pose that still passes is kept, the asked size is retried only after the text size changes or the player moves 0.5 m, and panels are fitted from a latched eye height that changes only when the eye moves more than 15 cm. A larger text setting is therefore a request, not a guarantee (see Known limits in the changelog). `Panel.worldBox()` is the single source of the grown size. Scores from calm mode, one-handed play and hand tracking count on leaderboards unmarked, on purpose. | `placePanel` in `vr/src/app/panelPlace.ts`; `FLOOR_CLEAR`, `MAX_TOP_DEG`, `MAX_PANEL_DEG`, `fitPose` in `vr/src/app/placement.ts`; `Panel.worldBox` in `vr/src/ui/panel.ts` | `placementScale.test.ts` (all 15 world panels for every eye from 1.00 to 1.90 m in 5 cm steps at 100, 120 and 140 percent, with walls, characters and hysteresis: the bottom edge, the top, the size, the pointer's reach, text no smaller than at 100 percent); e2e `access` (text size 140 percent with the pointer still pressing buttons; panels refitted when the text size changes). The wall case is unit-tested only |

Target that is not yet a rule: hold the headset's refresh rate (72 fps on Quest 2). Dropped frames are a comfort problem in VR. The code does not request a refresh rate, so the browser's default applies. Unverified on a device; see the 0.1.1 phase in [ROADMAP.md](ROADMAP.md).

## 3. Locomotion and settings

Defaults and the reason for each (`defaultSettings` in `vr/src/save/schema.ts`):

| Setting | Options | Default | Reason |
|---|---|---|---|
| How do you play? (`posture`) | Standing, Sitting | Standing | Standing is the baseline all heights are designed for. Sitting adds a 0.45 m lift so the world is seen from about standing height (eye height 1.6 m, `EYE_HEIGHT` in `player.ts`). The choice cannot be changed during a battle, because it would move the player against the pads. |
| Moving (`move`) | Teleport, Smooth walking | Teleport | Teleport with a fade is the most comfortable way to move for most people; smooth walking is available for those who prefer it. |
| Turning (`turn`) | 30 degrees, 45 degrees | 30 | Small steps are easier to follow. |
| Darken the edges while moving (`vignette`) | On, Off | On | Narrowing the view during smooth walking is a common comfort aid. |
| Main hand (`hand`) | Right, Left | Right | Left-handed players can swap everything that depends on a main hand. |

On desktop the first four settings do nothing. All of them can be changed on the flat start screen before entering VR, and in the pause menu inside VR. Teleport mode also keeps snap turning on both thumbsticks. Smooth mode gives the off-hand stick to walking, and keeps teleport aiming and snap turning on the main-hand stick.

VR settings page: the settings page in VR carries short option labels ("Teleport", "Smooth", "30°", "45°") with the explanation on its own line, and the dialog panel is 1.5 m by 1.2 m so the text can be larger.

Settings belong to each player (three players can share one browser), so each player keeps their own comfort choices.

Teleport details (`vr/src/xr/arc.ts`, `vr/src/app/locomotion.ts`):

- Aim: push a thumbstick forward past 0.7 (the sideways part must stay under 0.7). A parabola leaves the controller at 8 m/s under gravity 9.8, sampled every 0.04 s for at most 48 points.
- Landing: the arc ends where it reaches the floor. A green arc with a ring means you can stand there; a red arc with no ring means you cannot.
- You cannot land outside the map (nor within 2 m of its edge), on water, inside buildings, trees or props, or in placed blocks (the body is a square of half-size 0.25 m, `BODY_RADIUS`). The arc stops at walls and at placed block columns.
- Go: let the stick return above 0.3. If the arc is valid the screen fades (to black in about 0.08 s), the player moves, and it fades back in (about 0.14 s). These times come from the fade speeds in `vr/src/xr/comfort.ts`.
- Opening a menu, starting a battle or leaving play cancels aiming. The arc is not drawn and no teleport can start during a battle.

### Accessibility, performance and hand tracking (0.9.0)

The settings are in four pages (Menu, Settings; "More settings (1 of 4)" turns them): Comfort (the page of 0.8.0, unchanged), Calm, Seeing and hearing, and Body and hands. All new settings are per player and off, or at their old value, by default.

| Setting | Values | Default | What it does |
|---|---|---|---|
| Calm mode | on, off | off | One switch for calm battles, calm world, teleport and the vignette (C45) |
| Calm battles | on, off | off | No district twist, no snow gust, no speed-up, a room's dimming off |
| Calm world | on, off | off | No drifting embers or bubbles |
| Captions | on, off | off | Short lines for sounds that carry news (C44) |
| Text size | 100, 120, 140 percent | 100 | Every panel grows (C46) |
| High-contrast arrows | on, off | off | White arrows in every lane (C47) |
| Volume | 0 to 3 | 3 | A quarter, a half, three quarters or all of the full level |
| One-handed play | on, off | off | Everything on the main controller (C48) |
| Lift when sitting | 30, 45, 60 cm | 45 | How far a seated player is lifted (`SEATED_OFFSET` is the default 0.45 m) |
| Lower detail | on, off | off | Fog and far plane 70 percent, people within 25 m, name labels within 10 m, no drifting specks, and a 0.8 frame size from the next headset session |
| Hand tracking | on, off | off | Experimental (C50) |

Tracked hands, when the setting is on (the controller mapping in section 4 stays as it is):

| Action | Tracked hand |
|---|---|
| Point and press | The main hand's ray; pinch thumb and index finger |
| Teleport | Pinch with the other hand and hold to aim the arc; let go to teleport (in the dark as always) |
| Wrist panel | Turn the other palm up towards your eyes (within about 50 degrees); it holds Menu and a "Pinch places / Pinch breaks" switch |
| Dance, the die, the GO plate | The tip of the index finger |
| Carry (pizza, node, key) | Rides on the palm of the hand that would hold it |
| Lost hands | Both lost for 1 s pauses the game (a teleport under way finishes first) |

Performance. The four pads and four arrows of a battle are two instanced meshes (12 fewer VR draw calls a battle), an empty placed-blocks mesh is not drawn, and per-frame garbage was cut. The e2e budgets are now VR 54 draw calls and 56,000 triangles, desktop 24 and 28,000, 300 kB of texture uploads per judged note and 20 kB of garbage a frame on a screen. These are emulator figures: the real frame rate on a Quest 2 is unknown.

## 4. Input mapping

### Touch controllers

Main hand is the `hand` setting (right by default). A is on the right controller and X on the left; B is on the right and Y on the left (`vr/src/xr/controllers.ts`). The pointing hand is the main hand, or the other controller if the main hand's controller is not tracked; everything that says "main hand" below then happens on that controller.

Main hand:

| Control | Action |
|---|---|
| Trigger | Press the panel button the ray points at. Otherwise place a block where the ray points (ground or the face of a block). |
| Grip | Break the placed block the ray points at. |
| A (right) or X (left) | Interact: press the button on the talk panel of the nearest character or place (start a dance battle with a rival or the boss, start DJ Zone's event, open Pizza Pat's fee page, open Stylist Sky's wardrobe, Visit a place); continue from a battle result. At the node with no block waiting, take the node key, or put it back if you carry it. In a Block Academy lesson, turn the page (GO or Next). Does nothing while a menu is open or when there is no button. |
| Hand touch (either controller, no button) | While the hut's panel is open, touch the hut's big die to roll it (within 0.3 m of its surface; move 0.45 m away before the next roll). Touch the node key's hook to take the key, and touch it again to hang the key back. Both also have buttons (Roll, and "Take the node key" on the node panel). In a lesson, touch the round orange GO plate on the little table to turn the page (within 0.12 m; move the hand 0.22 m away before the next press; at most one page in 0.3 s). The plate also has a board button. |
| Thumbstick forward | Aim teleport (release to go). |
| Thumbstick left or right | Snap turn. |
| B or Y | Open the menu; if a menu is open, close it. |
| Thumbstick press | Not used. |
| Driving (experimental) | Locked in 0.6.0: A or X beside a parked car does nothing and the note on the car's panel says driving in the headset is not ready. Cars are scenery. |

Off hand:

| Control | Teleport mode | Smooth mode |
|---|---|---|
| Thumbstick forward | Aim teleport | Walk forward |
| Thumbstick left or right | Snap turn | Walk sideways (it does not turn) |
| Thumbstick back | Nothing | Walk back |
| B or Y | Open or close the menu | Open or close the menu |
| Trigger, grip, A or X, thumbstick press | Not used | Not used |

The off hand also carries the wrist panel and, during a delivery, the pizza box (the box is held 0.12 m in front of the grip and the wrist panel sits 0.1 m behind it, so they are close together; whether they get in each other's way is for the device checklist). The wrist panel's Menu button, the wardrobe and every menu page are pressed with the pointing hand's ray and trigger.

During a battle both hands are dancing hands: touching a pad with either controller tip counts. The pointer ray is hidden unless it is over a panel.

Only the pointing hand shows a ray. Haptics: a short pulse on the pointing hand when a block is placed or broken (intensity 0.3, 30 ms), and on the hand that hit a pad (0.6 for perfect, 0.35 for good, 40 ms). A miss has no haptic. If the browser does not offer haptics, nothing happens.

With no controller tracked for 1.5 s (for example only hands are tracked) a panel in front of the player says to pick up the controllers and where the experimental hand tracking setting is (it is off by default, and hands are never used while it is off).

### Desktop (keyboard and mouse)

| Control | Action |
|---|---|
| W A S D or arrow keys | Move (3 m per second); in a battle, the four lanes (left, down, up, right) |
| Mouse | Look. The mouse is captured when play starts and when you press Resume. If it is not captured, the first click captures it and builds nothing. If the browser refuses capture, hold the left button and drag (more than 6 pixels) to look, and a click works at once. |
| Left click | Place a block, or press a button the crosshair or mouse points at (the wardrobe's and the places' buttons are on panels in the world, and are clicked the same way; the hut's die is rolled with its Roll button, there is no touch) |
| Right click | Break a placed block |
| E, Enter or Space | Interact: press the button on the nearest character's or place's talk panel (battle, event, delivery, wardrobe, Visit a place); continue from a result. At the node with no block waiting, take the node key or put it back. In a Block Academy lesson, turn the page |
| Driving (experimental, if switched on), beside a parked car | E: get in. While driving: W and S or the up and down arrows drive, A and D or the left and right arrows turn the car one step (your 30 or 45 degree setting), the mouse looks, E gets out. Computer only in 0.6.0. |
| 1 and 2 (also the numeric keypad) | Accept or reject the block at your node, while its panel is showing |
| Esc or P | Open the menu; again to close it |
| Backquote (`) | Show or hide the frame readout (during play; desktop only, in VR use `?debug=1`) |
| Menu button (top right) | Open the menu (Resume, Settings, Language, Goals, Freeplay, Switch player, What's new, back to the start screen) |

Losing the mouse capture (for example by pressing Esc) opens the menu. Resume captures the mouse again.

## 5. Scale and reach

All values are in `vr/src` as constants; the file is named where each lives.

| Decision | Value | Source |
|---|---|---|
| Tile size | 2 m | `TILE`, `world/map.ts` |
| Map | 60 by 44 tiles (120 m by 88 m) | `MAP_W`, `MAP_H` |
| Placed block | 1 m cube, so 2 by 2 per tile; grid 120 by 8 by 88 cells; at most 2000 | `CELL`, `GRID_*`, `MAX_PLACED`, `world/blocks.ts` |
| Starting blocks | 10 for a new player (a converted 0.1.0 save keeps its count) | `START_BLOCKS`, `save/schema.ts` |
| Building height | 2 to 5 floors of 3 m (6 to 15 m) | `FLOOR_HEIGHT`, `world/layout.ts` |
| Tree, speaker stack, node | 4 m, 2.6 m, 1.4 m (lamp about 1.7 m) | `world/layout.ts`, `world/nodeMachine.ts` |
| Characters | About 1.5 m tall, up to 1.8 m with tall hair | `world/figure.ts` |
| Desktop eye height and field of view | 1.6 m, 70 degrees | `app/player.ts` |
| Camera near plane | 0.1 m | `NEAR_PLANE`, `app/player.ts` |
| Seated offset | 0.45 m (the player is lifted) | `SEATED_OFFSET` |
| Body for collision | Square, half-size 0.25 m | `BODY_RADIUS` |
| What stops walking | Water, buildings, trees, props, and a placed block at foot level or at head level (cell height 0 or 1) | `staticBlocked`, `BlockGrid.blocksWalkAt` |
| Walking speed | 3 m/s desktop, 2 m/s smooth VR maximum | `DESKTOP_SPEED`, `SMOOTH_SPEED`, `app/locomotion.ts` |
| Building reach | 6 m | `BUILD_REACH`, `app/building.ts` |
| Pointer ray at panels | up to 8 m | `UI_RAY`, `app/pointer.ts` |
| A character's talk panel appears (the nearest one only) | within 4.5 m | `TALK_RANGE`, `app/cast.ts` |
| The node's panel appears | within 3.2 m | `NODE_RANGE`, `app/nodeFeature.ts` |
| A talk panel already showing stays | up to 5.0 m (it appears at 4.5 m) | `TALK_KEEP`, `app/cast.ts` |
| The wardrobe panel closes when you walk away | beyond 5.5 m from Stylist Sky (`TALK_RANGE` + 1) | `LEAVE_RANGE`, `app/shopFeature.ts` |
| A place panel closes when you walk away | beyond 5.5 m from the place | `LEAVE_RANGE`, `app/placesFeature.ts` |
| The academy board closes when you walk away | beyond 5.5 m from Professor Block (his spot is the 2D block corner (2, 1)) | `ACADEMY_LEAVE`, `app/academyFeature.ts` |
| The academy board | 1.7 m by 1.5 m; centre 1.75 m from the eye (else 1.6 or 1.9) and 0.1 m below it; beside Professor Block with his 0.45 m footprint and every map solid clear of the board; placed again only after the eye moves more than 0.6 m | `PANEL_SIZES.board`, `CLASS_DISTS`, `CLASS_DROP`, `KEEPER_RADIUS`, `CLASS_MOVE`, `classroomPose` in `app/placement.ts` |
| The GO table | top 0.44 m by 0.32 m, 0.42 m ahead of the eye towards the board and 0.34 m below it (never below 0.6 m above the floor), 0.12 m or 0.26 m to the main hand's side or the other side, at least 0.25 m from every hand tip when placed, never in a solid; the plate is 0.16 m across | `TABLE_AHEAD`, `TABLE_BELOW`, `TABLE_SIDES`, `TABLE_HAND_CLEAR`, `TABLE_MIN_Y`, `tableSpot` |
| The GO plate | pressed by a hand tip within 0.12 m, re-armed 0.22 m away; one page per 0.3 s | `GO_TOUCH`, `GO_RELEASE`, `GO_COOLDOWN`, `app/academyFeature.ts` |
| Name labels | hidden beyond 15 m | `LABEL_RANGE`, `app/cast.ts` |
| Characters and keepers | not drawn beyond 40 m | `FIGURE_RANGE`, `app/cast.ts` |
| The hut's die and the node key | drawn only within 15 m | `NEAR_DRAW`, `app/placesFeature.ts` |
| The places (2D block corner, tile) | hut (1, 1) at tile 6, 6; chest (1, 2) at 6, 15; vault (5, 2) at 46, 15; kiosk (3, 4) at 26, 33; board (4, 4) at 36, 33; Cody (5, 4) at 46, 33 | `PLACES`, `game/places.ts` |
| The hut, vault and board props | solid, 1.9 m tall, on their own tiles that nobody can build on | `PROP_HEIGHT`, `world/layout.ts` |
| The hut's big die | a 0.36 m cube 0.72 m to the street side of the hut's centre and 1.04 m up (child's hand height); a hand within 0.3 m of its surface rolls it; it tumbles in place for 0.9 s | `DIE_SIZE`, `DIE_OFFSET`, `DIE_TOUCH`, `BigDie` |
| The node key's hook | at the node's centre plus (-0.85, 0.95, +0.45) m (spawn side, child's hand height); a hand within 0.25 m takes the key | `KEY_HOOK`, `KEY_GRAB` |
| The node key in the hand | off hand, 0.1 m in front of the grip and 0.03 m up | `holdKey`, `placesFeature.ts` |
| DJ Zone's ring | centre (60 m, 37 m) on the plaza, radius 26.875 m shrinking to 4.6875 m over 45 s (the 2D 430 px to 75 px, 16 px per metre) | `vr/src/game/zone.ts` |
| The event's allowance | counts as inside up to 1 m past the line; 3 s outside ends the run (2D: 1.5 s) | `ZONE_MARGIN`, `ZONE_GRACE` |
| The event's dancers | six; keep 1.2 m from your head; wander at 1.4 m/s, leave at 2 m/s | `zoneDancers.ts` |
| Delivery arrival | within 3 m of the marker (the 2D 48 px) | `ARRIVE_RADIUS`, `game/delivery.ts` |
| Pizza box | held in the off hand, 0.12 m in front of the grip and 0.04 m up; 0.3 m by 0.3 m by 0.06 m | `app/deliveryFeature.ts` |
| Mirror figure | 1.4 m east and 0.7 m south of Stylist Sky | `MIRROR_OFFSET`, `app/shopFeature.ts` |
| Spawn to Sideways Sam | about 30 m (tile 30,21 to tile 16,15) | `world/layout.ts`, `game/rivals.ts` |
| The boss | stands at the ring's centre on the plaza | `game/rivals.ts` |
| Spawn to the node | 4 m (two tiles east) | `world/layout.ts` |

The spawn tile is reserved (no block can be placed on it), and if something still blocks it the player starts at the nearest free spot (`nearestFree`).

Dance pads, in metres relative to the player's eye at the moment the battle starts; the player faces negative Z, and `y` is up (`vr/src/game/padLayout.ts`):

| | VR | Desktop |
|---|---|---|
| Pad height | 0.33 below the eye | 0.42 below the eye |
| Pad positions across (left, down, up, right) | -0.40, -0.15, 0.15, 0.40 | -0.51, -0.17, 0.17, 0.51 |
| Pad distance ahead | 0.30 for the outer two, 0.45 for the inner two | 1.6 |
| Pad size | 0.17 m square | 0.24 m square |
| Angle below eye level | 33.4 degrees (outer), 34.8 degrees (inner) | not a comfort question on a screen |
| Touch zone | A controller tip within 0.12 m of a pad's centre | not used |

In VR the pads are 0.58 m (inner) and 0.60 m (outer) from the eye in a straight line. Neighbouring pads are 0.29 to 0.30 m apart and their 0.12 m touch zones do not overlap (a unit test checks the gap). The controller tip is a point 0.06 m in front of the grip.

Reach was designed for a small player, and it is computed, not measured: the unit test (`vr/test/unit/review.test.ts`) assumes a child of about 140 cm with the eye 1.30 m high, the shoulder 0.15 m below the eye and 0.15 m to each side of it, and an arm of 0.5 m. The grip then has to travel 0.37 m (outer pads) to 0.43 m (inner pads) from the same-side shoulder, within the test's limit of 0.44 m. Whether this suits real children and adults, standing or seated, is the main thing the first headset session must check.

Arrows fly along lanes towards the pads. The lane length (`track`) is chosen by `findBattleSpot` (`vr/src/game/battleSpot.ts`) from the free space in the chosen direction: 2 to 4 m, the free distance minus the pad depth, the 0.7 m gap to the rival and a 0.3 m body. Arrows are visible for 1.6 s before they arrive (`LEAD`), so they travel at 1.25 to 2.5 m/s. The rival is placed 0.7 m beyond the far end of the lanes.

The direction is where the head faces if there is room (lanes of at least 3 m). Otherwise the game turns the battle in steps of 30 degrees either way, up to 180, and takes the direction with the longest lanes, as long as they are at least 2 m. If there is no room anywhere it shows "There is no room to dance here. Find a more open spot and try again." and does not start. On desktop the view turns to the chosen direction. In VR the player's head is not turned, so the pads and lanes may be somewhere other than where they are looking, and nothing yet tells them to turn round. This is an open item in [ROADMAP.md](ROADMAP.md).

Panels (`vr/src/ui/panelSizes.ts`, `vr/src/app/placement.ts`, the feature that owns each panel). Text size is judged in degrees: the capital letters must be at least 0.9 degrees tall at the distance the panel is read from. The layout check measured 0.90 degrees as the smallest with real fonts (the name labels); the usual guidance is about 1 degree, so this is slightly under it.

| Panel | Size (m) | Pixels per m | Read from (m) | Where it is |
|---|---|---|---|---|
| A character's talk panel (every character, including the "coming later" lines) | 1.1 by 0.62 | 700 | 1.95 | 0.9 to 1.8 m from the player (0.8 m in front of the character when that fits), 0.6 m to the side that is free of buildings, 0.2 m below eye level, turned and tilted to face the eye |
| Name labels (also the mirror's) | 0.9 by 0.18 | 500 | 4 | 2.0 m above each character, turned towards the player, mipmapped, hidden beyond 30 m |
| Node | 1.3 by 1.25 | 800 | 1.6 | 1.2 to 1.6 m from the player, 0.1 m below eye level, tilted to face the eye; when the player stands close to the machine it swings to the player's right so the machine does not block it |
| Captain Coral's guide | 1.8 by 1.95 | 700 | 1.95 | Beside Coral like a place's panel (`placePose`: the open side first, up to 1.95 m from the eye); closes when the player is more than 5.5 m from Coral. Four cards a page (ten districts are three pages, turned with arrows at the foot), opening at the page of the district you are in; the small maps are 1.5 pixels a tile and no text was made smaller to fit. Its bottom row is lower than the 1.7 m by 1.8 m panel's of 0.5.0 (a device check item) |
| "Sailing" panel (during a trip only) | 1.4 by 0.42 (the toast size) | 700 | 1.6 | Placed once when the fade starts, 1.6 m ahead of the head's direction and 0.1 m below the head, then stays put while the head turns; hidden after the arrival |
| Wardrobe and shop (a tab for each of the ten districts, Shop and Academy: twelve tabs, four a page with arrows) | 1.3 by 1.4 | 800 | 1.95 | Beside Stylist Sky like a talk panel but on the other side (0.7 m), switching to the free side if a building is in the way |
| The academy board | 1.7 by 1.5 | 700 (texture at 0.75: 893 by 788 pixels) | 1.95 | World-fixed beside Professor Block, about 1.75 m from the eye, 0.1 m below it; placed once and again only after a 0.6 m move (C11); the GO table in front of the player between the eye and the board |
| A place's panel | 1.4 by 1.3 | 800 | 1.95 | Beside a keeper like the wardrobe when the whole panel is in plain view; otherwise, and always beside a solid prop, 1.2 to 1.8 m from the eye and turned up to 120 degrees to the side until it is in plain view (C23) |
| Menu pages (VR) | 1.5 by 1.2 | 800 | 1.6 | 1.6 m ahead, 0.15 m below the eyes, placed when opened. The online pages (the Online page, the keypad, the leaderboard, the room, a build's code, the visit question) are menu pages; the notice for grown-ups is drawn at 32 pixels (1.0 degree at its reading distance, above the 0.9 minimum) so all of it and both buttons fit with nothing to scroll |
| Room scoreboard (during a room's song) | 0.8 by 0.8 | 700 (texture at 0.75) | 2.4 | 1.3 m left of the battle's board, turned towards the player; see C41 |
| Toast and "pick up your controllers" | 1.4 by 0.42 | 700 | 1.7 | 1.7 m ahead and 0.45 m below the eyes (the controllers panel 1.6 m ahead and 0.1 m below) |
| Battle score board and result | 1.5 by 0.8 | 700 | 2.0 | 2 m ahead of the player, 0.3 m above eye height, tilted back 0.15 rad |
| Event countdown board | 1.0 by 0.4 | 500 | 2.5 | 2.5 m ahead of the head, upright, 0.15 m above eye level; placed again only by the rule in C11 |
| Pizza lid | 0.26 by 0.13 | 600 | 0.5 | On top of the box in the off hand |
| Wrist | 0.24 by 0.2 | 2600 | 0.45 | On the off-hand grip, offset (0, 0.06, 0.1) in grip space (towards the wrist, since the controller tip is at negative Z), tilted 1.0 rad towards the eyes |

Whether the wrist panel's text is readable at the distance people hold their wrist is an open question and the likeliest readability problem; so is the small lid on the pizza box, read from half a metre while carrying it. The VR menu pages have short option labels, a larger panel and a layout that was checked with real fonts in both languages in the browser, but they have not been seen in a headset. All distances and angles above are design decisions, not device measurements.

## 6. The dance battle

### In VR

1. Walk up to a dance character: Sideways Sam, Twirl Tina, Tiptoe Tony or The Groovemaster. Within 4.5 m the nearest character's talk panel appears. For a character you can battle it has a "Start the dance battle" button; for one you have beaten it says you already out-danced them (they dance again only in Freeplay); the boss says to come back with the cap, shades, jacket and gold shoes until you own all four. While the event or a delivery runs there is no button.
2. Press the button with the ray and trigger, or press A or X. If there is no room anywhere around you, a message says so and nothing starts. Otherwise the battle starts where you stand, in the direction the game chose (see section 5): four pads appear in an arc in front of your chest, a little below eye level, the rival appears at the end of the lanes, a score board hangs in front. The music rises to full volume.
3. The battle starts on the next bar line of the music, at least 1.2 s after you press the button. A line tells you what to do until just before the first note.
4. Arrows fly along four lanes (pink left, blue down, green up, yellow right; each arrow also points the way). Touch the matching pad with either controller as the arrow reaches it. The rival dances a move on every note (slide, squat, jump or spin), as in the 2D game.
5. When the song ends (1.3 s after the last note) you see the result: win or lose, score, grade, rewards, and a Continue button.

### The four dance characters

All four dance to Downtown's song (as in the 2D game). Numbers are from the 2D game and are checked against it (`vr/test/unit/content.test.ts`). The charts are generated by the 2D game's rule and are the same every time.

| Character | Where they stand (corner of the city blocks) | Difficulty, density, length | Notes in the chart | Win gives |
|---|---|---|---|---|
| Sideways Sam | block corner (2, 2) | 1, 0.5, 24 | 19 | Neon Cap |
| Twirl Tina | block corner (5, 1) | 1.25, 0.62, 28 | 27 | Star Shades |
| Tiptoe Tony | block corner (1, 4) | 1.5, 0.72, 32 | 41 | Comet Jacket |
| The Groovemaster (boss) | the plaza, at the ring's centre | 1.8, 0.85, 40 | 51 | Groove Crown |

Each story win also pays 20 coins and sends one block to the node. The piece is worn at once. The rivals can be beaten in any order; the boss needs the cap, the shades, the jacket and the gold shoes (the shoes come from DJ Zone's event). An unbeaten rival is shown wearing the piece you can win from them.

### Rules (same as the 2D game's story mode)

I compared these with the 2D game's code in `play.html` by reading it; the chart generator and the story and reward numbers are also covered by the parity tests (section 4 of TESTING.md).

| Rule | Value | Source |
|---|---|---|
| Tempo | 112 BPM; notes sit on half beats | `vr/src/game/chart.ts` |
| Perfect | Within 0.08 s of the note (strictly less) | `PERFECT_WINDOW`, `vr/src/game/judge.ts` |
| Good | Within 0.18 s | `HIT_WINDOW` |
| Miss | A note not hit by 0.25 s after its time | `MISS_AFTER` |
| Score | 100 for perfect, 60 for good, plus 2 per combo step, combo capped at 20 | `pressLane`, `comboBonus` |
| Groove meter | Starts at half. Perfect adds 0.045, good 0.032, a miss takes 0.03 times the rival's difficulty, a touch with no note to hit takes 0.008. Stays between 0 and 1. | `judge.ts` |
| Win | The meter is at least half when the song ends | `isWin` |
| Grade | Share of the best possible score: S at 92 percent, A at 78, B at 60, otherwise C | `gradeOf` |
| Reward for a story win | 20 coins, one block sent to the node, and the rival's piece the first time. No building blocks. | `vr/src/game/progress.ts` |
| Story loss | No reward. The best score is still kept. | `applyBattleResult` |
| Freeplay | Only for a beaten rival's song, started from the menu. No coins and no piece; the best score is kept (the result says when it is new); a grade of B or better sends a block to the node. | `applyBattleResult`, `freeplayPage` |

Touching a pad when no note is near costs a little meter, so swinging arms at the pads is discouraged but not punished hard. Opening the menu, taking the headset off or a system menu freezes the battle where it is, and it continues from the same moment.

### VR compared with 2D

| | 2D game | VR |
|---|---|---|
| Input | Keys, pad buttons or a click on the beat | A controller touching a physical pad. Either hand. |
| Layout | Arrows travel along a flat screen | Arrows fly in 3D lanes towards pads at chest height. Lane length adapts to free space. |
| Rival | A drawn figure on screen | A blocky figure placed at the end of the lanes who dances a move on every note |
| Timing | Judged when the key is pressed | Judged once per frame when a tip enters a pad's touch zone, against the time the player hears (audio latency removed) |
| Feedback | On screen | Words on the score board (small separate textures, so a hit does not redraw the whole board), a soft pad glow, a sound, and a haptic pulse for perfect and good |
| Comfort | n/a | No motion for the player; nothing flashes; pads follow the player's head position, not their gaze; sitting or standing cannot be changed mid-battle |

On desktop the same battle is played with the arrow keys or W A S D: pads sit 1.6 m ahead and the arrows fly towards them. The result panel can be pressed with the crosshair or mouse, or continued with E, Enter or Space.

### The story

The goal line (on the wrist panel in VR, in the corner on desktop) and the Goals page follow the 2D game's objective order: beat the three rivals, win DJ Zone's event for the gold shoes, beat The Groovemaster, then (when a block waits) check the block at your node, and otherwise build, deliver and dance as you like. After the boss is beaten, confetti falls over the plaza for 10 seconds and, when the result board is closed, a calm page says "Downtown is complete!" (C22). It is shown once for each player, and again at the next play if the player left before it appeared.

## 7. The node

The node is a small machine two tiles east of the start. It is the VR version of the 2D game's "my node" idea: a block arrives, and you check it against three rules before it joins your chain (`vr/src/game/node.ts`).

- A block arrives at the node after every story win, after DJ Zone's event, after a delivery, and after a Freeplay song at grade B or better. Up to 12 can wait.
- When you come within 3.2 m, its panel opens. It shows the chain height, the blocks waiting, and the block's three facts: the reward, which block it links to, and whether every payment is signed. The rules are on the panel: the reward is 50, the block links to the one before, and every payment is signed.
- About one block in three (a roll under 0.34) breaks one rule, chosen evenly: a reward of 500, a link to the wrong block (3 back, or 5 ahead when the chain is shorter than 3), or an unsigned payment.
- Accept a good block, or reject a bad one, and the block is settled. Accept a bad block or reject a good one and the panel explains what to look at again and nothing changes, so there is no way to lose.
- Checking pays no coins, on purpose: the panel says it keeps everyone honest. The chain height only grows for accepted blocks. Rejected blocks are counted but not shown yet.
- Chain milestones from the 2D game: a message appears when the chain reaches 10, 25, 50 and 100 blocks, and at 20, 40 and 60 the player also gets 10 building blocks ("Your chain grew by 20 blocks! Here are 10 building blocks to celebrate."). Both are toasts (`chainReward` in `vr/src/game/node.ts`).
- A lamp on top of the machine lights while a block waits. The goal on the wrist panel or desktop HUD says "Check the block at your node".

The node can be carried to another district. Its panel has a Carry button (not on a tour, and not while its key is away at the vault); the machine then disappears from where it stood and a small copy rides in the off hand. Pressing A or X in VR, or E on desktop, puts it down on the free tile about 2 m (one tile) ahead of you, or the nearest free tile within two tiles of that: open ground with nothing on it, not where someone stands, not your own tile. If there is no room a calm line says so. While it is carried it checks nothing and blocks keep waiting. Where it stands is saved by district and tile; a bad saved spot (a district not open, or a tile that is not free) sends it home to its first place in Downtown. A block waiting at a node in another district is named on the goal line with that district. The vault's key counts only while the node stands in Downtown and is not carried (as in 2D).

Which flaw a waiting block has is not saved; it is rolled again when you come to the node. A block you are looking at is kept when your progress changes; if the panel is open with no block on it while one waits, it is drawn at once.

## 8. Building

Point at the ground or a block and press the trigger to place a 1 m block; point at a block and press the grip to break it. A white outline shows where a block would go, a red outline shows the block that would break.

- A new player starts with 10 blocks (the 2D game's rule). Breaking a block gives it back. A delivery pays 5 blocks, and the node pays 10 at chain heights 20, 40 and 60. Battle wins pay no blocks.
- Blocks go on open ground (grass, road, pavement) and stack up to 8 high. A block above the ground must touch another block.
- When you break a block, any block left touching nothing comes down with it, and all of them go back to your supply.
- Refused: outside the grid, the 2000-block limit, an occupied cell, water, the stage, buildings, trees, props, tiles reserved for characters, the node and the spawn, inside the player's footprint (at the two lowest levels), and in mid-air. The refusal is shown as "You cannot build there." or "Out of blocks! Break one to get it back."
- Only blocks you placed can be broken. The city is fixed.
- A block at foot level or at head level (cell height 0 or 1) stops walking; blocks from 2 m up do not, so you can walk under a high bridge but not under a low overhang. Teleport arcs stop at block columns.
- Saved blocks are checked against these rules when the game loads. Any that would now be refused are removed and handed back to your supply, and the start screen says some saved values were reset.
- Each player has their own blocks and their own placed blocks; the city shows the current player's.

## 9. DJ Zone's event, deliveries, the wardrobe, the six places, the Block Academy and the players

### DJ Zone's Shrinking Dance Floor

Talk to DJ Zone (he stands at block corner (3, 2)) and press his button. A bright ring on the plaza closes in over 45 seconds, from 26.875 m to 4.6875 m radius around the point (60 m, 37 m). Six dancers (Bop, Zig, Mimi, Rex, Lulu and Dash) wander inside it and drop out one by one at 6, 12.5, 19, 25.5, 32 and 38.5 seconds, each announced by a message. Stay inside until the end.

- Winning gives the gold shoes the first time (worn at once), 15 coins every time, and a block for your node.
- Leaving the floor for more than the grace time loses the run with no reward, and a message says to talk to DJ Zone to try again.
- The numbers are the 2D game's, except the comfort changes in the next table.
- The countdown board and the goal line show the seconds left on a screen; in VR the goal line does not show seconds (the board does), so the wrist panel is not redrawn every second.
- The ring only moves; you keep up by walking or teleporting. In VR teleport is slower than the 2D walk, so you count as inside up to 1 m past the line.

### Deliveries

Talk to Pizza Pat and press his button for the fee page, then choose a fee. A destination is picked by the 2D rule: a block corner at least 500 2D pixels (31 m) from Pat, with pavement beside it. A glowing marker and a tall beam stand there.

| Fee | Time | Time in VR |
|---|---|---|
| No fee | the 2D time | twice the 2D time |
| 2 coins | 30 percent more | twice that |
| 5 coins | 60 percent more | twice that |

The 2D time is the walking distance in pixels divided by 45, at least 25 seconds, rounded after the fee multiplier (`deliveryTime`). For example a no-fee delivery of 25 s in 2D is 50 s here. Reach the marker within 3 m before the time runs out to be paid 10 coins and 5 blocks and to send a block to the node. A late pizza just says it went cold and pays nothing; there is no alarm. The fee is only taken if the delivery starts (not when it cannot, for example during the event, or when you cannot pay). In VR the box rides in the off hand with the seconds on its lid; on desktop a line on the screen says what you carry. The delivery pauses under a menu and during a battle (no battle can start during one).

### Stylist Sky's wardrobe and shop

Talk to Stylist Sky and press her button to open a wardrobe panel beside her.

- A tab for each district shows its five pieces (Downtown's are Neon Cap, Star Shades, Comet Jacket, Gold Shoes and Groove Crown). Four tabs show at a time, with arrows to the next page; the wardrobe opens at the tab of the district you are in. A piece you have can be taken off and put on again for free; one you have not won says "Locked".
- Shop tab: Headphones 30 coins, Hero Cape 50, Jet Backpack 40, Party Hat 25, Robot Visor 60 (the 2D prices). A shop piece is bought if you can pay and worn at once; one you own can be switched on and off.
- Academy tab: the six pieces a finished Block Academy course gives (Orange Hoodie, Scholar Gown, Block Medal, Graduate Sash, Laurel Wreath, Star Cape). One you have can be put on and taken off; one you have not earned says which course gives it and "Learn it". Nothing there can be bought.
- A "Look" button opens the look creator: name, skin, hair style, hair colour, shirt and trousers, each stepped with arrows through the 2D game's palettes and 16 preset names. Nothing is typed. A mirror figure shows the player's own look and outfit (the player has no body in VR). While the creator is open the mirror stands beside the menu panel in VR, and to the right of the dialog on desktop; afterwards it goes back beside Sky.
- A brand-new player opens the creator when play begins.
- The shop's messages ("Bought", "Not enough coins") appear on the wardrobe panel itself in VR, because a toast would cover it, and as a toast on desktop.

### The six places

Six small places stand in Downtown, each with one Bitcoin idea inside it and no lesson attached. A "?" sign floats above each (one instanced mesh; it does not move or blink). Walk within 4.5 m and the nearest place's talk panel shows its name with a "Visit" button (press it, or A, X or E). The place's own panel then opens; Close, walking beyond 5.5 m, taking off the headset or leaving play closes it, and nothing paid for is lost. While a place panel is open no battle, event or delivery can start, and none of them can open a place. The rules are the 2D game's, replayed step by step against the 2D code (76 scripted steps, see TESTING.md); the table at the end of this section lists where VR differs.

| Place | Where (2D block corner) | Idea | What you do |
|---|---|---|---|
| Miner's hut | (1, 1) | Mining, difficulty and the halving | 12 rolls a day. A roll is a number from 1 to 100; at or under the target finds a block, which pays coins and sends a block to your node. The target starts at 30 and stays between 8 and 50: it gets 5 harder after a find within 2 rolls, and 5 easier after a find that took 6 or more rolls. A find pays 8 coins, 4 from chain height 20, 2 from 40 and 1 from 60; the halving festival message says what the hut pays from then on. In VR you touch the big die with a controller (or press Roll); on desktop you press Roll. The die tumbles in place for 0.9 s and the panel shows the number on a bar with the target. |
| Buried chest (Digger Dee) | (1, 2) | Backups: whoever has the words has the coins | Digger Dee buries 20 coins under four words chosen from eight (each word is a picture tile that also says the word, so colour is never the only cue). She shows the four words once; when you press "I have them" the coins go in. To dig, point at the tiles in the same order (nothing is typed) and press Dig. Wrong words leave the chest shut. The chest belongs to the device: any player on this browser who knows the words can dig it up, and the panel warns "Anyone who knows them can take the chest." Giving up asks "are you sure" and loses the chest for good. |
| Two-key vault | (5, 2) | Two of three keys | The 2D keys are you, a companion and your node standing in Downtown. In VR your node's key hangs on a hook at the node. Take it by touching it, with A or E at the node when no block waits, or with "Take the node key" on the node panel; it rides in your other hand (the HUD says "Carrying your node key" on desktop), and the goal line says "Bring your node key to the vault". At the vault turn your key and the node key, then open: 5 coins, once a day. The companion's lock says it is coming later. If the vault is already empty today the key goes back to the node. While you carry the key, rivals, Pizza Pat and DJ Zone say "Put your node key back first". |
| Lightning kiosk (Snack Stan) | (3, 4) | Payment channels | The normal way costs 3 coins and a 1 coin fee and gives 5 blocks after a 3 second wait (a bar fills). A lane costs 12 coins and a 1 coin fee to open; each buy then takes 3 coins from the lane and gives 5 blocks at once with no fee and no wait; closing the lane gives back what is left minus 1 coin. A purchase that was paid is delivered even if you close the panel, switch player or reload the page. |
| Notice board | (4, 4) | Signatures | Three notes, each with a stamp of nine squares; one stamp is forged (one square flipped compared with the real stamp shown beside them). Pick the fake: 2 coins, up to three times a day; after that, only praise. Stamps differ by shape (a crossed filled square or an empty outlined square), not only by colour. |
| Copycat Cody | (5, 4) | Scams | He comes once a day, until answered, with one of three tricks: one doubles money (costs up to 10 coins if you say yes), one asks for the chest's secret words (costs the chest), one offers a prize if you pay first (costs up to 5 coins). Saying no is praised; the third no earns the title Scam Spotter, shown on the Goals page. He stays at his corner and is calm. The prize trick's line says "Only 10 seconds left!", as in 2D, but there is no real timer. |

Comfort decisions for the places:

- Nothing moves toward the player. The die tumbles where it is. Keys and the box are held by the hand, not the head (C11).
- Panels are always in plain view and may stand up to 120 degrees to the side when the player is pressed against a prop (C23); every button is at least 3 degrees across (C24).
- The die sits 1.04 m up and 0.72 m to the street side of the hut, and the key hook 0.95 m up on the node's spawn side, at a 140 cm child's hand height; unit tests check that an arm of 0.5 m reaches them from the nearest spot to stand. This is computed, not measured on people.
- Goals show "Places tried: n of 6"; a place counts once you have really done something there: a roll, burying or digging up the chest, opening the vault, a kiosk purchase that is delivered, finding the fake stamp, or telling Cody no (saying yes to him does not count; neither does opening or closing a lane).
- Daily limits (hut rolls, vault, board, Cody) count whole UTC days as in the 2D game. A clock set back counts as the latest day the player has seen, so a limit cannot be reset that way (`fun.maxDay`).
- A "?" sign, label and figure far away are not drawn (labels beyond 15 m, figures beyond 40 m, the die and key beyond 15 m), to keep the draw calls low.

### The Block Academy

Professor Block (at the 2D block corner (2, 1)) runs an open-air classroom. Press his Visit button (or A, X or E) and a board opens beside him. In the 2D game he stands in every district and teaches all courses, so teaching all six in Downtown matches 2D.

- Six courses of seven lessons, 42 in all. A lesson is one to three story pages, an optional mini-game, a question with three answers, the answer explained, and, for courses 2 to 6 only (the 2D game gives course 1 none), a note for grown-ups behind its own button. The text is the 2D game's, copied exactly in both languages (`scripts/make-academy-strings.mjs` generates `vr/src/i18n/academyStrings.ts`, 519 strings in each language, compared key by key in the tests).
- Eight mini-games with the 2D numbers: `mine` (guess under a target, two rounds, targets 22 and 8), `fee` (choose a fee of 2, 5 or 10 sats and see where it lands in a queue of blocks), `ln` (open a channel, five payments, close it), `diff` (difficulty: block times of 7 and 14 and a goal of 10), `hash` (four words and their fingerprints), `dice` (six rolls), `halv` (the halving over four steps from 50 coins) and `scam` (four messages, three of them tricks).
- Unlocking as in 2D: course 1 is open; the next course opens when the one before is finished; a lesson opens when the one before it is passed. A locked lesson or course is drawn dimmed but can still be pressed, and then says why (as the 2D toast does).
- Rewards as in 2D: 15 coins the first time a lesson is passed and nothing when it is replayed; finishing a course gives its piece, owned and worn at once, and a title (Block Scholar, then Block Master, Block Captain, Block Legend, Block Guardian, up to Block Grandmaster). All six pieces are drawn on the VR figure, on the player's mirror and on the wrist panel's count (out of 16). If a save shows a finished course whose piece is missing, the piece is filled in when the save loads (it pays nothing and never takes a piece away).
- One idea per page, no scrolling (C26). The course list shows six numbered tabs (a tick when finished), the seven lessons as buttons (a tick when done, dimmed when locked) and the safeguard line. A lesson page shows the course and lesson number, the title, a Back button, the page, and a Next button (in VR with a line saying to touch the plate or press the button).
- The board is world-fixed and placed once beside Professor Block (C11); while it is open the city stays alive around the player, no one can build, and nothing else can start: no battle, event, delivery, place or node key, and the board does not open during one (Professor Block says to finish the job first). Menus, taking the headset off and the break reminder behave as everywhere else. Walking beyond 5.5 m, Back, reloading, switching player or leaving VR closes a lesson; it starts again from its first page later. Progress is written only when a question is answered right.
- The table and GO plate are VR only (C27). On desktop the page turns with E, Enter or Space or the Next button.
- The goal line, once the story is done, says "Take a lesson at the Block Academy" until all 42 are passed; the Goals page shows "Block Academy: n of 42 lessons".

Reading load (an estimate, not a measurement). Assumption: a child of 10 to 11 reads 100 words a minute. Counted: the lesson title, the story pages, the question, the three answers and the explanation; not counted: mini-game text, the notes for grown-ups and any time spent playing. Words counted by script from `vr/src/i18n/academyStrings.ts`:

| | English | Estonian |
|---|---|---|
| Words in all 42 lessons | 4,118 | 3,515 |
| Pages (story, mini-game, question, answer) | 218 | 218 |
| All six courses | about 41 minutes | about 35 minutes |
| One course | 6.4 to 7.9 minutes | 5.4 to 7.0 minutes |
| One lesson | 46 to 79 seconds | 36 to 68 seconds |
| Longest page without a note | 28 words | 28 words |

Playing the mini-games, answering and turning pages take extra time on top. Nobody has taken a lesson in VR yet; the first real-headset session (0.1.1) should time one lesson with a child and compare it with these numbers.

### Where the academy differs from the 2D game

| What | 2D game | VR | Why |
|---|---|---|---|
| Page turn | A Next button or a key | Next on the board, A, X, E, Enter or Space, and in VR a touch on the round orange GO plate on a small table | A hands-on way to move on without aiming a ray at a button each time |
| Going back | Only forward | "Previous page" on story pages after the first and "Read again" on the question page | A child who is told "have another look" can do it (nothing is stored or paid by reading again) |
| Pace guard | A 250 ms guard against key repeat | At most one page in 0.3 s from any source | One press never turns two pages |
| Pieces drawn | Only the hoodie and the gown | All six pieces are drawn on the figure | The wardrobe's Academy tab should show what was earned |
| Missing piece | n/a | Filled in on load for a finished course | A save where progress and pieces disagree is repaired, never worse |
| Where | Professor Block in every district | Only in Downtown (there is only one district) | Scope |
| Board | A flat screen | A world-fixed board beside Professor Block, 1.7 m by 1.5 m, placed once | C11, C23, no panel follows the head |
| Notes for grown-ups | Courses 2 to 6 | The same, on their own page behind a button | Never forced |
| Wrong answers | Try again | Try again, with the same kind wording, unlimited | Kept as in 2D |

### Districts, the guide and travel

All ten of the 2D game's districts are in (`vr/src/game/districts.ts`). A district opens when the previous district's boss is beaten (the 2D chain): Sunset Shore after Downtown, then in order Frosty Harbour, Lightning Hills, Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep and Star Station.

| District | Rivals | Event (host, piece) | Boss (crown) | Delivery | Twist | Professor Block | Places |
|---|---|---|---|---|---|---|---|
| Downtown | Sideways Sam, Twirl Tina, Tiptoe Tony | DJ Zone's Shrinking Dance Floor (Gold Shoes) | The Groovemaster | Pizza Pat | none | yes | all six |
| Sunset Shore | Wavy Wes, Limbo Lena, Sunny Sol | Lifeguard Lulu's shell hunt (Wave Sandals) | Queen Tide | Gelato Gia | double arrows | no | none |
| Frosty Harbour | Glide Greta, Shiver Shaun, Blizzard Bea | Keeper Kai's lantern run (Ice Skates) | Baron Frost | Cocoa Coco | double arrows, calm snow | yes | Copycat Cody |
| Lightning Hills | Nonce Nora, Mempool Mo, Fee Fiona | Miner Mila's payment rush (Node Boots) | Dame Difficulty | Zap Zoe | double arrows, arrows speed up | yes | Copycat Cody |
| Neon Night | Flicker Finn, Glow Gwen, Laser Leo | Sparky Sue's sign rush (Glow Kicks) | Empress Aurora (Neon Crown) | Noodle Nia | double arrows, arrows dim and brighten | no | Copycat Cody |
| Cloud Harbour | Genesis Gia, Halving Hank, Hodl Holly | Relay Rae's block relay (Wind Boots) | Captain Consensus (Sky Crown) | Airmail Abe | double arrows, swaying arrows | yes | Copycat Cody |
| Desert Circuit | Drift Dina, Turbo Tariq, Mirage Mira | Rally Rosa's flag rally, on foot (Driving Shoes) | Duke Dune (Sun Crown) | Melon Mel (short clock) | double arrows, a see-through sand band | no | Copycat Cody |
| Volcano Valley | Hash Harriet, Confirm Connor, Multisig Milo | Confirm Cora's six confirmations (Lava Boots) | Baroness Blockheight (Fire Crown) | Geyser Gus | double arrows, a warm tint when the ground rumbles | yes | Copycat Cody |
| Coral Deep | Seed Sasha, Pool Pablo, Invoice Ivy | Diver Dara's backup dive (Fins) | Admiral Entropy (Pearl Crown) | Kelp Kim | double arrows, see-through bubbles | yes | Copycat Cody |
| Star Station | Orbit Opal, Satellite Sid, Halley Height | Tally Tess's block fill (Moon Boots) | Commander Cosmos (Star Crown) | Rocket Rita | double arrows, arrows turn once on the way | yes | Copycat Cody |

(The places follow the 2D `spotOn` rule: `placesIn` in `vr/src/game/places.ts`. Professor Block follows the 2D character lists; where he stands the whole Block Academy is offered, as in 2D (every Professor Block teaches every course, so no course moved and no save changes). Stylist Sky and her wardrobe are in every district, with a tab for each district's five pieces (twelve tabs with Shop and Academy, four a page), and the wardrobe opens at the tab of the district you are in. DJ Zone is Downtown's only. The pieces are counted out of 61: fifty from the districts, five from the shop, six from the academy.)

Each district has its own song for the city and its battles, its own colours, sky and fog, and its own placed blocks (each district keeps its own list). A rival is beaten once; the boss dances only when the district's first four pieces are owned; the crown opens the next district and shows a "district complete" page once. The goal line says "take the ferry to" the first district whose boss is not beaten, and when all ten bosses are beaten it says "You rule every district! Build, deliver and dance." (The 2D line looks only at the next district, so it could say all is done with a later crown unwon.)

Travel. Captain Coral stands at the ferry in each district. His guide shows one card for each of the ten districts (a small map, how many of its five pieces you have, and a button), four cards a page, with arrows at the foot for the other pages; it opens at the page of the district you are in (ten districts are three pages). A card says Here, Travel here (open) or Take a tour (not open yet). Travelling is a fade (C28, C29): in VR the view goes black, a calm "Sailing" line shows for about 1.5 s, and you stand at the landing facing a clear way; on desktop it is immediate. You never ride anything. A trip cannot start during any other activity, and Coral says to finish the job first.

Tours. A district that is not open can be looked round: you walk there and look, but the rivals only say it is a tour, no battle, event or delivery starts, nothing can be built, the node cannot be picked up or put down, and nothing is saved (your own district stays the one you were in). Coral at the landing brings you home. The 2D game has the same kind of tour; here it lets a child see what is coming without skipping the story.

The moods of the districts from Neon Night on (`mood` in `districts.ts`) show only in the sky, the fog and slow small things in the world (C38). Nothing is attached to the view, there are no screen tints, and every district is at ground level.

| District | 2D mood | VR |
|---|---|---|
| Neon Night | Night, with overlays and light pools | A dark sky with steady stars (they never twinkle) and steady neon signs; no overlay and no light pool; the fog is 40 to 170 m |
| Cloud Harbour | Sky | A bright sky with clouds |
| Desert Circuit | No mood of its own | Warm colours; no screen effect |
| Volcano Valley | Embers | 160 warm specks rising in the world, no tint; steady glow in the lava rocks |
| Coral Deep | Underwater | Underwater colours (fog 30 to 140 m), no clouds, and see-through bubbles rising in the world (160, drifting up to 6 m) |
| Star Station | Space and low gravity | Steady stars and no shooting stars; low gravity is not used on foot (it would move the player) |

### The battle twists of districts five to ten

The 2D battles of the six new districts each have a twist that flashes, shakes or covers the arrows. VR keeps the idea of each in a calm form (C35 to C37). Each twist has a short hint on the battle's first line (the 2D one, or VR's own where the 2D one speaks of flashing or shaking). The track in the numbers below is the arrow's travel from where it appears to its pad.

| District | 2D original | VR substitute |
|---|---|---|
| Neon Night: strobe | The arrows blink with the beat | The arrows dim smoothly to 70 percent and back over four beats (about 0.47 Hz at the song's fixed 112 BPM); never a flash, never too dim to read |
| Cloud Harbour: sway | The arrows sway | A sideways sway of at most 6 cm at about 0.4 Hz, zero over the last 40 percent of the track, so each arrow arrives on its pad |
| Desert Circuit: storm | A nearly opaque sand band drifts over the arrows | A see-through band (30 percent) drifting slowly along the track at the 2D rate, placed from the farthest pad and always at least 0.35 m beyond it, never between the eye and the pads |
| Volcano Valley: quake | The arrows shake | No motion: a warm orange tint (40 percent at most) on beats 6 and 7 of every eight, easing in and out |
| Coral Deep: bubble | Bubbles cover the arrows | Five see-through bubbles (35 percent) beyond the pads that grow in from nothing and shrink away to nothing as they rise |
| Star Station: spin | The arrows spin | Each arrow turns once on its way and is upright for the last 15 percent of the track |
| Frosty Harbour (0.5.0): snow gusts | A white flash over the arrows | A few flakes drift beside the track for about two seconds |

### Events on foot

DJ Zone's floor is Downtown's. Each other district has an event that is walked, not danced (`vr/src/game/hunt.ts`). The 2D rule of each event is kept (Desert Circuit's flag rally is by car in 2D and here on foot, on a computer and in the headset); the time is the 2D time times a VR factor chosen so every run can be walked at no more than 1.5 m/s along the streets, even round the player's own blocks and the node (`hunt.test.ts`; the numbers are distance maths, not tried by a child).

| District | Event | Things | 2D time | Factor | VR time | Where |
|---|---|---|---|---|---|---|
| Sunset Shore | Shell hunt (Lifeguard Lulu) | 10 shells | 50 s | 3.5 | 175 s | on the sand |
| Frosty Harbour | Lantern run (Keeper Kai) | 8 lanterns | 75 s | 3 | 225 s | at eight block corners, one tile east of the corner |
| Lightning Hills | Payment rush (Miner Mila) | 10 payments | 60 s | 4.6 | 276 s | on the pavement |
| Neon Night | Sign rush (Sparky Sue) | 9 dark signs to switch on (they stay lit) | 65 s | 4.2 | 273 s | on the pavement |
| Cloud Harbour | Block relay (Relay Rae) | 8 nodes | 75 s | 2.5 | 187.5 s | at block corners, one tile east |
| Desert Circuit | Flag rally, on foot (Rally Rosa) | 10 flags | 60 s | 5 | 300 s | on road tiles that have road to the east |
| Volcano Valley | Six confirmations (Confirm Cora) | 6 beacons, in order 1 to 6 | 85 s | 3.7 | 314.5 s | at block corners |
| Coral Deep | Backup dive (Diver Dara) | 12 words, in order 1 to 12 | 80 s | 2.5 | 200 s | at block corners |
| Star Station | Block fill (Tally Tess) | 10 fee parcels lie about; take 6 whose fees add up to 38 or more | 70 s | 7 | 490 s | on the pavement |

Talk to the host and press the start button. Things stand still with a faint beam above them; walking within 1.75 m collects one (the 2D 28 pixels). Some things vanish when collected; lanterns, signs, nodes and beacons stay lit or checked. The goal line shows how many are left (in VR without seconds, so the wrist panel is not redrawn every second; desktop shows seconds). Winning gives the district's fourth piece the first time (worn at once), 15 coins every time, and a block for your node. Running out of time pays nothing and says so calmly, with no alarm and no red as the time gets low. Spots are chosen with the 2D rules but skip your placed blocks, the node, solid tiles and the tiles kept clear (people, places, the spawn, the ferry landing), and the fixed spots of the lantern run, the relay, the confirmations and the backup dive, with their neighbouring tiles, are kept clear of blocks, so a run can always be finished.

Numbered events (C39). Beacons, backup words and fee parcels carry a number on a card above them. Beacons and words are collected in order: only the next one has a beam and only the next one can be collected. In Star Station each parcel carries a fee from 10 down to 1 on its card, and is orange for 5 or more and brown below (the 2D colours), so good parcels can be spotted from far away; a parcel is taken only by stepping onto its tile (within 0.8 m, not the 2D 1.75 m), and no two parcels share a tile (the 2D game allows it): walking past one on the way to a better one never takes it by accident. When the block is full (six parcels) and the fees add up to 38 or more it is a win; with less, the run ends and says how many the block held. The factor 7 (raised from 3 after the review) leaves time to read every card from 8 m first and then fetch the six best.

Deliveries work as in Downtown, with each district's own job. Lightning Hills and Desert Circuit have a shorter 2D clock, so they get 2.6 times the 2D time (`VR_FAST_TIME_FACTOR`), the others twice.

### Driving (experimental, computer only in 0.6.0)

Who and why: the 2D game has cars, so the VR game has them too, but driving is the classic cause of VR sickness (the view moves and turns without matching body motion), so it is off by default, switched on in Settings (per player, next to a plain-words warning), and in this release works on a computer screen only. The first drive of each session, for each player, shows the warning again with "Not now" highlighted.

What a computer player gets (`vr/src/game/drive.ts`, `vr/src/app/carsFeature.ts`):

| Thing | Value |
|---|---|
| The cars | The 2D game's parked cars of the district (`DIST[i].cars`), in the 2D colours and facing; at most 6 a district; the VR car is 2.6 m by 1.5 m |
| Offer | A panel beside a car within 46 / 16, about 2.9 m, in plain view and outside the car |
| Speed | At most 3 m/s forward and 1 m/s backwards (the 2D car does 21 m/s) |
| Ramps | Full speed within 0.4 s, and letting go stops just as quickly (7.5 m/s squared up and down); the look-ahead plans stops at 6 m/s squared |
| Dead zone | A stick or key below 0.15 does nothing |
| Stopping for things | The car looks ahead and stops 0.3 m short of buildings, plants, props, blocks, people, the node and other cars; no bumping, no bouncing. A stop that cannot be eased rolls on at the same speed under the fade and stops 0.02 m short |
| Turning | In steps only (30 or 45 degrees), only at 2 m/s or slower ("Slow down to turn."), only where the car fits and could still stop ("No room to turn here."); never smooth; no roll, pitch or bob |
| Vignette | Full whenever the car moves or has just turned (0.35 s), if the player has it on |
| Getting out | E (or A or X in VR) at any moment, in the dark, beside the driver's door if there is room, then the other side, behind, in front, then a little farther; the car stays parked there |
| Break | After 8 minutes of driving (per player, per session) the next stop suggests getting out; if the car has not stopped 2 minutes later it stops in the dark to say so |
| While in a car | Nothing else starts: no battle, event, delivery, travel, place, lesson, node carrying or building. The goal line says "Driving (experimental). Get out to dance, build or play." Timed jobs refuse a car and a car refuses to start during one |
| The node | Must be put down first ("Put your node down before you drive.") |
| Putting the cars back | The driving page's "Put the cars back" returns every car to its 2D place (not while in a car) |

Left out: car tag and the Desert Circuit flag rally by car (2D activities that need free driving), and the 2D car's speed and instant turning.

The headset rules that are designed but locked. The code for them stays in the tree and is unit tested; none of it runs while `VR_DRIVING` is false.
- Seated only, and sitting is observed. One rule for everyone, whatever the posture setting says: stand beside the car, press Drive, then sit on a chair. The press counts only from a steady standing eye: refused with "Stand up, then press Drive." when the eye is more than 0.15 m below its highest of the last 10 s, with "Stand still, then press Drive." when it is more than 0.05 m above the median of the last 1.5 s (a jump), and, for a player whose setting is seated, with "Sit down for a moment, stand up, then press Drive." unless they were seen 0.25 m above their lowest of the last 30 s. After the press the car does not move, and the dashboard says "Now sit down on a chair.", until the eye has come 0.25 m down from the press height and stayed there 0.5 s. Getting in uses the seated height for that drive only, set in the dark; the saved posture is not changed.
- Standing up ends the drive: the eye 0.15 m above its lowest seated height for 0.3 s takes the player out in the dark with "To drive again: stand beside the car, press Drive, then sit."
- Headset off or a hidden page stops the car under the pause and takes the player out in the dark, so whoever puts the headset on next is not in a car.
- A cockpit frame (dashboard, bonnet, pillars, roof front edge, door tops) moves with the player and frames the street; the dashboard card is read from about 0.84 m.
- The seat is followed in the rig's own space; if the head is more than 0.6 m from the seat (the view was recentred or the player leant out) the player is seated again in the dark.

Accepted residuals, written down so the headset test knows what to look for:
- A headset handed to someone else with no pause is not detectable; only the pause path takes the player out.
- A squat or a deep bend held 0.5 s counts as sitting: eye height cannot see a chair.
- A player who cannot stand cannot use headset driving, because Drive must be pressed from a standing eye. (Driving on a flat screen is not affected.) A grown-up-confirmed override is an open question in [ROADMAP.md](ROADMAP.md).
- A 0.25 m drop may be borderline for a 143 cm child on an ordinary chair.
- The refusal "Stand up, then press Drive." can feel awkward for up to 10 s after sitting down or after a jump.
- There is no end-to-end check of the pause exit while the lock is on.
- Whether the cockpit frame, the 3 m/s limit, the ramps, the fades and the step turns are comfortable is for the headset test, and on a screen for people to try: none of it has been tried by a person.

### Online play (0.8.0)

Online play is the 2D game's, in VR, with the same messages, so VR and 2D players meet in the same rooms and leaderboards. It is off by default and per player.

Switching it on and off. Menu, Online. The page shows the notice for grown-ups first: the 2D game's notice, then VR's own lines (what VR sends, what it never sends, that codes are not secret). The only way on is "A grown-up said yes". The first line of the notice is the 2D text, which also names companions, a vote and reactions; VR sends no companion, has no vote yet and has no reactions, and the lines under it say what VR actually sends. Going offline: Menu, then "Go offline" (two presses from the wrist). That leaves the room and closes every connection at once. The menu shows Go offline only while online play is on. Online play is also off for a new player, after choosing another player, and when play ends.

What is built:

| Feature | How it works |
|---|---|
| Dance rooms | A five-digit code, made by the host or typed on a keypad. The lobby shows each member standing in their own look with six preset emotes; the host chooses the song, a twist (normal, fast arrows, mirrored lanes, or a steady dim to 85 percent) and a team goal; up to 12 other players. Each device plays the same chart on its own, and the results show medals and a rematch button |
| Room scoreboard | A calm board beside the battle's board (C41) with preset names and scores; "Connection lost. Your dance goes on." if the relays drop |
| Leaderboards | Per song, the best eight with preset names and scores; a new best is sent by itself and "Send my best score" sends it by hand |
| Builds by code | "Share my build" gives a five-digit code for the blocks of the district you are in; "Visit a build with a code" takes a code on the keypad. A visit is a look-only tour of that district with the maker's cells; it earns nothing; a question page comes first (naming the maker, with Go back highlighted); the district must be open to you |
| Coming later (said on the page) | Reactions and the district vote |
| Not built | Challenge codes, deleting a published message, a What's new page for this release, a moving avatar |

Privacy, plainly (what a parent should know)
- What is sent: every message has your preset name number, five look numbers and a zero where the 2D game keeps a companion. A score adds the score. A room message adds host, game number, state, song, score, twist, team goal and emote. A build adds the district, a footprint of at most 600 map tiles and the VR cells (at most 2,000). That is all.
- What is never sent: voice, typed text (none exists in the game), head or hand movement, the size of your play space, what headset you have, or fine timing.
- What the relays and anyone watching them can see: which codes and songs are looked up, when a player is online, the internet address (to the relay's operator), and one long-lived key per player that links their rooms, scores and builds together. Codes are not secret: other people can find a room or a build, and anyone can read what is published. The notice and the keypad say so, and ask the player to use only codes from friends they know.
- The secret key is made on the device, kept only in the save, used only by a small worker that signs messages, and never shown or sent. It is deleted with the player. A backup of an unreadable save can still hold the keys of players who were deleted later.
- What a hostile relay can still do: slow updates, withhold events, and fill the waiting keys (24 for a room, 64 for a leaderboard) with forged new keys, which delays new members or rows but does not hide the host or a known member. A relay that delivers 3 bad signatures is closed until online play is switched on again.
- A published room state, score or build cannot be taken back in 0.8.0 (no deletion request is sent).
- Online play has never been used with the real public relays, only with a test relay on the same computer, and never on a headset.

Interop with the 2D game. Rooms, scores, medals and leaderboards work both ways. A VR build shown in 2D appears as a footprint of wooden blocks (height and colours are lost). A 2D build shown in VR appears as one layer of blocks, and what was broken in 2D is not shown. 2D companions are not drawn in VR.

### Players

Up to three players share one browser. The start screen shows three slots ("Who is playing?"): play as a player, create one in an empty slot (a random preset name and the slot's shirt colour), or delete one after a confirmation ("Delete X? All progress will be lost."). The same actions are in the menu under Switch player. In the menu you cannot delete the player you are playing; on the start screen you can delete any player after the confirmation. Each player has their own look, outfit, progress, best scores, blocks, placed blocks, node and settings; the language is shared. In VR a switched player is moved to the spawn behind a fade (C1, C3).

### Where VR differs from the 2D game, for comfort

| What | 2D game | VR | Why |
|---|---|---|---|
| Delivery time | The 2D rule | Twice the 2D rule | A VR player walks and teleports more slowly than the 2D walk |
| Event: counts as inside | Exactly inside the circle | Up to 1 m past the line | Teleporting is slower than the 2D walk |
| Event: time outside before the run ends | 1.5 s | 3 s | The same |
| Event: what moves | The circle | The circle, never the player | C1 |
| Event: dancers | Not compared | The dancers stay on free ground and keep 1.2 m from the head | A figure running into the player's face is uncomfortable (C20) |
| Event: being outside | The run ends after 1.5 s | The board and the goal line say "Step back inside the circle!"; the view is never darkened or tinted | C8, C19 |
| Event and delivery: battles | One activity at a time | No story or Freeplay battle while one runs | Keeps the plaza and the player free (C13) |
| Wardrobe feedback | Not compared | On the wardrobe panel itself in VR (a toast on desktop) | A toast would cover the panel in VR |
| Crown moment | The 2D win screen | Confetti and a calm page | C22 |
| Block rewards | 5 blocks for a delivery; none for a battle | The same | Kept as in 2D |
| Hut roll | Press a button | Touch the big die or press Roll; the die tumbles in place for 0.9 s | A hands-on toy that never moves toward the player |
| Chest: when the coins go | When the words appear (`play.html` takes the 20 coins at that moment) | When the player says "I have them" | Nothing is lost if the player leaves while the words show; the chest is never buried over one that appeared meanwhile |
| Chest: words and giving up | Each of four slots is turned through the eight words; giving up is immediate | Picture tiles that also carry the word, picked in order by ray or mouse; giving up asks first; the warning says anyone who knows the words can take the chest | No cycling through slots; no accidental loss |
| Vault: the node's key | The node counts as a key if it is in Downtown and not carried | The node's key hangs on a hook at the node; you fetch it and carry it to the vault, and it goes back after use | A physical, hands-on way to show the node is "present" |
| Kiosk: a paid purchase | The 5 blocks arrive when the wait bar completes inside the open visit | Delivered even if you leave, switch player or reload | Money paid is never lost |
| Board: after a pick | A right pick brings a new board; a wrong pick keeps the same one | Every pick brings a new board | A wrong guess cannot be followed by trying the other notes, so the stamps must be compared |
| Board: stamps | Drawn squares | Filled and crossed versus outlined squares | C14: colour is never the only cue |
| Cody: the prize trick | Shares the money-trick closing line | Its own closing line: a real prize never asks you to pay first | The shared line does not fit a prize trick |
| Daily limits | The device clock | The device clock, but it cannot go back | A child cannot reset a daily limit by changing the clock |
| Lightning Hills' delivery time | The 2D clock is shorter than in the other districts | 2.6 times the 2D time (the others twice) | Still no more than 1.5 m/s of walking (C31) |
| Events in districts two to four | Timed runs of 50 to 75 s | 3.5, 3 and 4.6 times as long; things stand still with a beam; no seconds in the VR goal line | C31 |
| Arrows that speed up (Lightning Hills) | The speed changes at once with the combo | Eased in over about 0.3 s | A miss after a long combo must not make every arrow jump nearer (C30) |
| Snow gusts (Frosty Harbour) | A white flash over the arrows | A few flakes drift beside the track for about two seconds | C8 and C30: no flashing, arrows stay readable |
| Ice (Frosty Harbour) | Icy streets (the `slip` flag of the district) | A look only: nothing slides the player | C1, C30 |
| City snow overlay (Frosty Harbour) | Snow drawn over the city | Not ported (the snow on the ground and roofs is) | An overlay on the view would be attached to the head (C11) |
| Travel | The player picks a district on the ferry's map | Captain Coral's guide with ten cards, four a page; a fade with a calm "Sailing" panel; no ride | C28, C29 |
| Battle twists of districts five to ten | Flashing, shaking and covering effects | The calm substitutes in the twist table of section 9 | C35 to C37 |
| Desert Circuit's flag rally | By car | On foot, with the VR time factor 5 | Driving is off by default and computer only (C32) |
| Star Station's parcels | Taken within 1.75 m, parcels may share a tile | Taken within 0.8 m, one to a tile; time factor 7 | The number is the exact cue and must be read first (C39) |
| Moods of districts five to ten | Overlays, light pools, shooting stars, low gravity | Only the sky, the fog and slow small things in the world | C11, C38 |
| The goal line after a crown | Points at the next district only, so it can say all is done with a later crown unwon | Points at the first district whose boss is not beaten, and says all four are ruled only when they are | The 2D wording is a bug |
| Cross-district Freeplay | A song of another district | The district's rival comes along as a guest figure; played to the song of the district you are in | The VR battle needs a rival figure to dance |
| Car wording | The 2D texts speak of cars | VR wording that says driving is experimental and, in the headset, not ready | Driving is off by default and computer only in 0.6.0 (C32) |
| Delivery box | The job's own item | The same flat box with the seconds on its lid for pizza, ice cream, cocoa and parcels | One model to keep in the hand |
| Frosty Harbour's guide card | The 2D text | The VR game's own text | The 2D text speaks of its own rules |
| Cars | Free and quick: up to 21 m/s, 620 px/s squared of push, instant turning to the keys | 3 m/s, 0.4 s ramps, step turns at walking pace, an eased stop short of anything; off by default; computer only in 0.6.0 | C4 to C7 and C32 |
| Car tag and the flag rally by car | In the 2D game | Left out | They need quick free driving |
| Dance room: team goal | Pays when every counted player has finished and the team reaches its target | Needs at least 2 players who finished (a room of one cannot pay itself), the song must be one you have beaten, and it pays at most 5 times a player and day | Stops a one-person coin farm; a second device or scripted member can still help collect the 5 a day |
| Dance room: a song you have not beaten | Pays | Plays just for fun and says so: no node block, best score or team coins | Stops farming a song you have not opened |
| Dance room: fading arrows | Arrows fade out | A steady dim to 85 percent | C8 |
| Visiting a shared build | Opens it | A page first names the maker (preset name and look) with Go back highlighted; the visit is look only | A code may come from a stranger |
| Keys | The 2D module falls back to timing noise when a browser has no secure random source | Only `crypto.getRandomValues`; no source, no online play | A weak key could be guessed |
| Online play from a `file://` page | Works | Refused (the signing worker cannot start) | Signing must stay in the worker |
| Places and activities | One activity at a time | A place panel, a battle, the event and a delivery exclude each other | Keeps the player and the plaza free |

## 10. Start screen and safety notice

Before play, a flat page (not in VR) shows: title, language buttons, the three player slots, the safety notice, the comfort settings (the current player's), and the "Enter VR" and "Play on this screen" buttons. "Enter VR" appears only when the browser says VR is available. A warning line appears above the notice if the save had a problem. The page lists the version.

Safety notice wording (English; `safety1` to `safety5` in `vr/src/i18n/strings.ts`; Estonian equivalents exist):

1. "Clear a safe play space: no furniture, pets or people within reach."
2. "Take a break at least every 20 minutes."
3. "If you feel dizzy, sick or tired, or your eyes hurt, stop and take the headset off."
4. "Ask a grown-up to help you set up."
5. "Meta Quest is for ages 10 and up. Players aged 10 to 12 need an account set up by a parent." (shown in bold)

Why these: the first protects the player and others from hitting things while their view is covered, which is the most likely physical harm in VR. The second matches the break reminder the game gives after 20 minutes (C10). The third tells the player they may stop, in plain words, without a threshold. The fourth puts a grown-up in the loop for set-up and comfort choices. The fifth states the age guidance for the hardware, including that players aged 10 to 12 need an account set up by a parent, so the family can decide; the app does not check or enforce it, and the owner should confirm the wording is current (see the open questions in ROADMAP.md). The notice is on the same screen as the Enter VR button so it cannot be missed, but it is not a gate that needs a click.

In-VR extras: the pause menu (Resume, Settings, Language, Goals, Freeplay, Online, Switch player, What's new, Exit VR, and Go offline while online play is on), the break dialog ("Time for a break?" with the number of minutes; on a screen it says to look away from the screen) and the paused dialog. The start screen also warns when a save was reset, backed up, written by a newer version (nothing will be saved) or when saving failed; in play, a toast says when another tab has taken over saving.

## 11. What is left out of 0.9.0, and why

| Left out | Why |
|---|---|
| Driving in the headset | Driving is the classic cause of VR sickness: the view moves and turns without matching body motion. 0.6.0 builds the comfort design (a fixed cockpit frame, seated only with sitting observed, speed and turning limits, opt-in, stops in the dark) and ships it for computer screens only. In the headset it is locked (C32) because five review rounds each found a way to drive while standing, eye height cannot prove a chair, and nothing has run on a real headset. It unlocks only after an observed headset test with a grown-up present. See [ROADMAP.md](ROADMAP.md). |
| Car tag, the build race and the car rally | Scope (they are car activities). Marshal Max and Foreman Flo stand in each district where the 2D map puts them and say their activities come later. Captain Coral's ferry is in, as the guide. |
| Companions, quests, seasons | Scope. The vault's companion lock says it is coming later. |
| Reactions and the district vote in dance rooms; challenge codes; requests to delete published messages | Not built; the Online page says reactions and the vote are coming later. |
| A moving avatar in rooms | Deliberately not built: it would send head and hand movement, which the game never sends. Members are shown as figures in their look on the lobby page. |
| Hand gestures for smooth movement and turning | Experimental hand tracking (0.9.0, off by default) covers pointing, teleport, the wrist panel and touching; smooth movement by hand is not built, and the whole of hand tracking has been tried only in the emulator. Touch controllers remain the supported way to play. |
| Breaking the city's buildings | Not in the 2D game either; the city is the fixed background. |
| Typed names | Players choose from 16 preset names, as in the 2D game. No free text. |
| A VR allocation budget | Garbage per frame is measured on a screen only (about 7 kB), with a 20 kB budget. |
| Sharing a save with the 2D game | The two saves are separate by design (different key, different format). |
| Foreman Flo's and Digger Dee's straw hats | A Sunset Shore piece with no 3D model yet, so they wear nothing. |
