# Blocktown Groove VR

Version 0.9.0 (alpha), "Hand tracking, accessibility and performance". A 3D WebXR version of [Blocktown Groove](../README.md) for Meta Quest headsets
(Quest 2, 3, 3S and Pro) in the Meta Quest Browser, with a keyboard and mouse fallback on any desktop browser.

You arrive in Downtown, the same blocky city as the 2D game (built from the same map rules), and play its
whole story: beat the three dance rivals (Sideways Sam, Twirl Tina, Tiptoe Tony), win DJ Zone's Shrinking
Dance Floor, then dance against The Groovemaster for the Groove Crown. Between battles you deliver pizzas
on foot for Pizza Pat, buy and wear outfit pieces from Stylist Sky, check the blocks that arrive at your own
node, and place and break blocks anywhere on open ground. Six places each hold a small game with a
Bitcoin idea in it: the miner's hut, the buried chest, the two-key vault, the Lightning kiosk, the notice
board and Copycat Cody. Professor Block runs the Block Academy: six courses of seven short lessons each
about how money and Bitcoin work, with the 2D game's text, questions and mini-games.

Winning a district's crown opens the next one, all the way through the 2D game's ten districts: Sunset
Shore, Frosty Harbour, Lightning Hills, then (new in 0.7.0) Neon Night, Cloud Harbour, Desert Circuit,
Volcano Valley, Coral Deep and Star Station. Each is built from its own 2D map rules, with three new rivals
and a boss, its own song and battle twist (always calm in VR), an event played on foot (a shell hunt, a
lantern run, a payment rush, a sign rush, a block relay, a flag rally, six confirmations in order, a backup
dive for twelve words in order, a block filled with the best fees) and its own delivery job. Captain Coral's district guide is
how you travel: the view fades out and in, and you never ride anything. A district that is not open yet
can be looked round on a tour. Up to three players can share one browser.

Driving is **experimental, off by default, and for a computer screen only** (since 0.6.0; desktop driving works in all ten districts). A player who
switches on "Driving (experimental, computer only)" in Settings finds the 2D game's parked cars on the streets and,
on a computer (keyboard and mouse), can drive them slowly, turning in steps; E gets them out at any
moment. **Inside a headset driving is locked:** the parked cars stand as scenery, beside one a note
says "Driving in the headset is not ready yet. You can drive on a computer.", the settings row reads
"Driving (computer only)", and nothing seats the player or moves a car. Why: five rounds of review
each found a new way to drive standing past the "are you sitting" check, and none of it has run on a
real headset, so it is not shipped on an emulator's word. What unlocks it: the constant `VR_DRIVING`
in `src/game/drive.ts`, set true only after the observed headset test in docs/TESTING.md, re-checking
the review findings listed under "Status" below. With the setting off the game is the same as 0.5.0, nothing offers a
drive, and What's new only says that Settings has an experimental option that is off. Everything can be
done on foot: nothing else can be done from a car.

Online play (new in 0.8.0) is **off by default and switched on per player**. Under Menu, Online, a
grown-up reads the 2D game's notice (what is sent, and that anyone can read it on public relays) and
VR's own lines (VR sends only the preset name and look, best scores, dance-room state and emotes, and
builds the player chooses to share; never voice, typed words, head or hand movements, the room's size or
the headset), and presses "A grown-up said yes". It uses the 2D game's own messages and relays, so VR
and 2D players meet in the same places: dance rooms by a five-digit code (lobby with each member
standing in their look, the host's song, twist and team goal, live scores on a calm board beside the
battle, medals, rematch, six preset emotes), leaderboards per song, and builds shared and visited by
code (look only, never edited, earning nothing; a page always asks first, showing who shared it and the
2D caution "If you are not sure, go back."). Codes are typed on a keypad on the panel; the notice and
the keypad say plainly that codes are not secret, so other people could find a room or a build, and
anyone can see when you play online. A room song earns (a node block, the team goal's 10 coins) only on
a song the player has already beaten, the team goal needs at least two players who finished, and it
pays at most five times a player and day (2D has none of these limits); otherwise the room plays just
for fun and says so. As in 2D, a member who never finishes (or a stranger who joins) can keep the team
goal from completing. Signatures are checked one at a time per key, and a relay that delivers three
events with bad signatures is not read again until online play is switched on again (never the last
relay still read). Menu, Go offline (two presses from the wrist) leaves any room and closes every
connection at once. Reactions, the district vote and challenge codes are not in VR yet. Online play has
only been tried against a local test relay, never against the public relays and never on a headset.

New in 0.9.0: the settings have four pages (Comfort, Calm, Seeing and hearing, Body and hands),
reached from Menu, Settings or the wrist panel's Menu, with "More settings (1 of 4)" turning them.
Everything from before stays on the first page. **Calm mode** is one switch for calm battles (no
visual battle effects: no dimming, sway, sand band, tint, bubbles, spin or snow, and a room's dimming
off; what changes the play stays: Lightning Hills' speed-up and a room's fast or mirrored arrows,
with their hints, so a score means the same and a shared room plays the same song), a calm world (no
drifting embers or bubbles), teleport and the comfort vignette; each part can also be set alone. **Captions for sounds** (off by default)
show a short line for the sounds that carry news (well done, not this time, coins, a block, a song or
an event starting), at the bottom of a screen or below the eye in VR, and in a battle beside the score
board, right of every lane, never over the arrows. **Text size** 100, 120 or 140 percent grows every
panel (the panel layout check passes at every size in both languages). Every panel is placed for its
grown size: its bottom edge at least 0.3 m above the floor, its top at most 35 degrees above eye
level (a panel is lowered first, as far as the floor allows), and never more than 80 degrees across
or tall (only then does a larger panel stand further back). Where a panel at the size asked for
would not fit (its text would look smaller than at 100 percent from that eye, or it would not be
clear of walls, in plain view and beside its character rather than behind), it is drawn a little
smaller, down to 100 percent, for that spot; the eye height it is fitted from changes only when the
eye moves up or down by more than 15 cm, and it stays on the side of a character it was on while
that side is clear, so it holds still as a child moves (checked for every eye from 1.00 to 1.90 m in
5 cm steps). A panel placed once and on show (a menu, a toast, the academy board, the event board)
is fitted again when the text size changes. A caption and a room's scoreboard in a battle move
out beside the larger score board, 2 degrees clear of it as seen from the eye. **High-contrast arrows** are
white in every lane (each lane's arrow already points its own way, so colour is never needed). The
**volume** has four steps. **One-handed play** puts everything on the main controller: its stick
turns in steps and teleports (or walks forward and back, with smooth walking), pressing the stick
calls the wrist panel up in front of you and puts it away (only in play: never in a battle, and it
goes away when a battle starts or a teleport begins), what you carry rides in that hand, and a
double arrow counts with one touch on either of its pads. **Lift when sitting** is 30, 45 (as before)
or 60 cm. **Lower detail** (for Quest 2) draws less far, shows people and name labels only nearer,
stops the drifting specks and starts the next headset session with a smaller frame; after ten seconds
of slow frames in play (never in a battle or a menu) the game suggests it once and never switches it
by itself. **Hand tracking (experimental, off by default)**: with it on, a tracked hand stands in for a
missing controller (pinch to press; the other hand's pinch aims a teleport and letting go makes it,
in the dark as always; the palm turned up shows the wrist panel; the index fingertip touches the
dance pads, the die and the GO button). Tracked hands are drawn as small balls on the wrist and
fingertips (the index tip larger and orange: the touch point). A hand counts as there only while its
joints are tracked; a hand that goes out of view shows nothing, presses nothing, and what it carried
rests at the player's side. If both hands are lost for a second the game pauses. With it off, hands
are never used and the "pick up your controllers" panel also says where the setting is. Scores made
with calm battles, one-handed play or hand tracking count on the leaderboards like any other (players
who need these settings are never left out).
Hand tracking has been tried only with the emulator's hands, never on a headset.

Everything is in this folder. The app is plain static files: no server code, no analytics and nothing
loaded from other sites. With online play off (the default) it makes no network requests at all; the
page's content security policy allows connections only to the three relays (`wss://relay.primal.net`,
`wss://relay.ditto.pub`, `wss://relay.coinos.io`), and the app opens one only while online play is on for
the player being played. Progress is saved in the browser (`localStorage`).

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
| `npm run build` | Bundles `src/` with esbuild into `dist/` (`index.html`, one hashed script and the hashed online worker). |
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
- budgets, as named constants at the top of `test/e2e/run.mjs` (tightened in 0.9.0 to just above the
  most measured): at most 54 draw calls and 56,000 triangles in VR (both eyes), 24 draw calls and
  28,000 triangles on desktop, 4 ms of our own CPU time per frame, at most 300 kB of texture uploads per
  judged note in a battle, none while hovering buttons, and at most 20 kB of garbage a frame on a
  screen (measured 6 to 7 kB). The draw call and triangle budgets are also checked during the event and
  a delivery.

`E2E_ONLY=access npm run e2e` runs only the 0.9.0 checks: the four settings pages on a screen and from
the wrist in emulated VR, calm mode on and off (the visual twist gone and back, the drifting specks gone and
back), captions (a battle's start caption at the bottom right on a screen, beside the score board and
right of every lane in VR), text size 140 percent with the pointer still pressing buttons, high-contrast
arrows, the volume, lower detail (fog, ranges, specks, the smaller frame, fewer draw calls) and its
hint (never in a battle), What's new, one-handed play (the floating wrist panel, the main hand
carrying, walking on the main stick), the left hand (wrist panel on the right hand, left stick
teleports), the lift when sitting at 30, 45 and 60 cm, and with the emulator's tracked hands: hands
never used while the setting is off, pinch to press, the wrist panel on the palm, the other hand's
pinch teleport (in the dark), a battle played with the index fingertips, and the pause when the hands
are lost (with no wrist panel or box left in the air, and not before a second). Also: the floating
one-handed panel gone in a battle, a one-handed VR battle with one-touch double arrows, the caption
clear of the score board at 140 percent, the sky kept in lower detail (a day and a night district),
the hands drawn within budget, only the other hand tracked, and one-handed play with tracked hands.
It also measures the frame loop's garbage on a screen (in a browser of its own that can
collect garbage on demand). `E2E_PART=desktop|vr|hands|alloc` picks one part.

`E2E_ONLY=online npm run e2e` runs only the 0.8.0 checks, against a test relay on 127.0.0.1
(`test/relay.mjs`; every page's WebSocket is wrapped so no test can reach any other host): online play
off by default with no WebSocket constructed, the shipped page's content security policy, the notice,
two players in one room (join by keypad, twist and team goal, emotes, the song started by the host, live
scores, medals, rematch, leaving), a 2D player (the real `../play.html`) and a VR player in one room both
ways with scores both ways, leaderboards both ways, a build shared and visited (VR to VR, VR to 2D and
2D to VR), a relay that drops mid-song, hostile input (a flood of forged events, oversized, out of
range, wrong kind, a forged id, two hosts), and in emulated VR the keypad, a full room of twelve, the
room scoreboard and the budgets, and going offline in two presses from the wrist.
`E2E_PART=off|migrate|room|mixed|lb|drop|hostile|vr` picks one part. A real 0.7.0 save is converted
there too, with its backup.

`E2E_ONLY=districts7 npm run e2e` runs only the 0.7.0 checks: each of districts five to ten played on
desktop from its arrival to its crown (the boss refusing without the four pieces, three rivals, the event
lost and won, a delivery, the boss and the crown page), the paged guide travelling from Lightning Hills to
Neon Night, in emulated VR the city, a battle with the district's twist and the event in each new district
within the VR budget, and ten trips across all ten districts with no growth in what the renderer holds.
`E2E_PART=story|vr|leak` picks one part and `E2E_DISTRICTS=4,7` picks districts (indexes 4 to 9).

`E2E_ONLY=districts npm run e2e` runs the checks from 0.5.0 on: a real 0.4.0 save converted
(`test/fixtures/save-0.4.0.json`); each new district's whole story on desktop (three rivals, the event lost
and won, a delivery, the boss and its crown page); Freeplay of a song from another district; a tour of a
locked district (no battles, no building); travel refused during a delivery; the node carried to Sunset
Shore and put down; ten round trips with no growth in what the renderer holds; each district from its
spawn and the new panels in both languages; and in emulated VR the trip to each district and back (the
fade and its panel, the headset taken off and VR left during a trip), a battle with both hands, the event
and a delivery in each district, a tour and a player switch during a trip, with the budgets in each.

`E2E_ONLY=academy npm run e2e` runs the checks from 0.4.0 on: a whole course on desktop with a wrong answer
on every question, locked courses and lessons, leaving a lesson (Back, walking away, reloading) and
starting it again, course 2 opening after course 1, a replayed lesson paying nothing, the board blocking
battles and deliveries and the other way round, switching player, another tab, every mini-game played and
photographed in both languages, two mini-game lessons in emulated VR (GO pressed by hand on the table and
with the ray), the headset taken off and VR left in the middle of a lesson, the draw call budgets with the
board open, and the migration of a real 0.3.0 save (`test/fixtures/save-0.3.0.json`).

`E2E_ONLY=downtown npm run e2e` runs the checks from 0.2.0 on, and `E2E_ONLY=places` those from 0.3.0 on: every place finished on desktop and in emulated VR, the chest dug up by a second player, Cody's yes
and no, the daily limits across a day change (the test hook sets the day), places and battles blocking
each other, leaving in the middle, and the migration of a real 0.2.0 save (`test/fixtures/save-0.2.0.json`).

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
| Pizza | During a delivery the box rides in your other hand, with the seconds left on its lid (the same box for ice cream, cocoa and parcels). |
| Travel | Talk to Captain Coral (A or X), then point at a district's card in his guide and pull the trigger: Travel here, or Take a tour of a district that is not open yet. |
| Your node | On the node's panel, Carry the node: a small copy rides in your other hand. Press A or X where you want it to stand (in any open district) and it is set down on the free tile ahead. |
| Driving (experimental, if switched on) | Not in VR yet: locked in the headset (the cars are scenery and a note beside them says so). Drive on a computer. |
| Academy | Point at the board and pull the trigger to choose courses, lessons and answers. Touch the big round orange GO button on the small table in front of you (or point at Next or GO on the board, or press A or X) to turn pages and play the mini-games. "Page before" and "Read again" are on the board. |

With **one-handed play** (Settings, Body and hands) everything is on the main controller: its stick
turns in steps and, pushed forward, aims a teleport (with smooth walking it walks forward and back
instead); pressing the stick calls the wrist panel up in front of you, and pressing it again puts it away;
the trigger points and presses, the grip breaks blocks, A or X talks; a carried pizza box, node or key
rides in that hand; a double arrow counts with one touch on either pad. What still wants two hands:
nothing in the story; touching two pads at the same moment is simply not needed.

**Hand tracking (experimental, off by default; Settings, Body and hands).** If only hands are
tracked and the setting is off, a panel asks the player to pick up the controllers and says where the
setting is. With it on:

| Action | Tracked hand |
|---|---|
| Point and press | Main hand ray, pinch thumb and index finger. |
| Teleport | Pinch with the other hand and hold: aim the arc, let go to teleport. |
| Menu in a battle, one-handed with only the main hand tracked | Hold that palm up to your face, still, for a second (the menu opens and the battle waits). |
| Wrist panel | Turn your other palm up towards your eyes. On it, Menu, and a switch between placing and breaking blocks with a pinch (it goes back to placing for another player). In one-handed play it stays on the other hand's palm; with only the main hand tracked, turning that palm up calls it in front. |
| Dance, die, GO button | Touch with the tip of your index finger. |
| Carry (pizza, node, key) | It rides on the palm of the hand that would hold it. |
| Lost hands | A hand out of view is not used and shows nothing; what it carried rests at your side. If both hands are lost for a second, the game pauses (a teleport already under way finishes first). |
| Only the other hand tracked | It points and presses (its pinch never aims a teleport then). |

Turning and smooth walking have no hand gesture: with hands, move by teleporting and turn your body.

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
| Academy | Click the board's buttons; E (or Enter or Space) also presses Next or GO |
| Travel | E at Captain Coral, then click a district's card in his guide (turn the mouse towards it) |
| Carry and put down your node | Carry the node on its panel; E where it should stand |
| Driving (experimental, if switched on) | E beside a parked car (the first time each session the warning comes first). W and S drive, A and D turn the car one step, the mouse looks round, E stops and gets out. |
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
- Online play never moves you, never opens a panel during a battle and never flashes. A room's song
  starts only while you have the room's page open, and the battle is laid out where you stand, as any
  battle. If the relays drop, the room's scoreboard says "Connection lost. Your dance goes on." and the
  song goes on; everything works offline exactly as before.
- Panels stay in the world (never stuck to your face), within reach and at a comfortable reading distance.
- Calm mode (0.9.0) turns off every visual battle twist (the arrows move only straight towards the pads),
  a room's dimming, and the drifting embers and bubbles; it also chooses teleport and the vignette.
  Arrows that speed up (Lightning Hills, a room's fast arrows) and a room's mirrored lanes stay, as
  they are part of the game; the hints before the first arrow name exactly the twists that are on.
  Switching it off again turns off only its calm parts.
- Captions (0.9.0) never flash, never move once shown (the same caption again only stays longer),
  last 2.5 seconds and in a battle stand right of
  the score board, beside the lanes, never over the arrows. The hits and misses in a battle have no
  caption (the battle's own words say them).
- Lower detail is suggested at most once a session and never during a battle or a menu; the game
  never changes a setting by itself.
- Seated play lowers the world so you see it from standing height; the dance pads are placed relative
  to where your head is when the battle starts (about 33 to 35 degrees below eye level, within reach of a
  140 cm child), so they are in reach either way. Sitting or standing cannot be changed during a battle.
- DJ Zone's event moves the circle, never you: keep up by walking or teleporting. You count as inside up
  to 1 m past the line and may be outside for 3 seconds (the 2D game allows 1.5). Nothing darkens or
  tints the view; the board and the goal line say "Step back inside the circle!".
- Deliveries are on foot, so the time limit is twice the 2D one (2.6 times in Lightning Hills, whose 2D
  clock is shorter): no delivery needs more than 1.5 m/s of walking. A late delivery simply pays nothing,
  with no alarm.
- Travel between districts is a fade to black and back: the district changes only while the view is
  dark, behind a calm "Sailing to ..." panel that is placed once in front of you and stays there (about
  1.5 s on view), and you arrive at the ferry's landing facing a clear way. Nothing moves you, and no
  teleport or walking works during the trip. If a menu opens or the headset comes off during the trip,
  the view comes back and the trip waits; leaving VR, switching player or another tab's progress calls
  it off.
- The other districts' events are walked, with plenty of time (Sunset Shore 3.5, Frosty Harbour 3,
  Lightning Hills 4.6, Neon Night 4.2, Cloud Harbour 2.5, Desert Circuit 5, Volcano Valley 3.7, Coral
  Deep 2.5 and Star Station 7 times the 2D time: every run can be walked at no more than 1.5 m/s along
  the streets, even round the player's own blocks and the node; test/unit/hunt.test.ts). Desert Circuit's
  flag rally is by car in 2D; here it is on foot, on a computer as in the headset. Things to collect stand still with a faint beam above them;
  walking past collects them. Running out of time just ends the run. Numbered things (beacons, backup
  words, fee parcels) carry a number card, under the beam, hung with its bottom edge at 2.05 m (above a
  tall adult's head, never in the way of walking or across the eyes). It turns slowly towards you (about
  the vertical only, never faster than about 115 degrees a second, and not while a menu is open), holds
  still while you are within 1 m of it (it turns again beyond 1.3 m), and faces you at once after a
  teleport or a snap turn; its 0.18 m number is about 1.3 degrees tall from 8 m. In Star Station the
  parcels keep the 2D colours (orange for a fee of 5 or more, brown below) and the number card is the
  exact cue; a parcel is taken only by stepping onto its tile (within 0.8 m, not the 2D 1.75 m) and no
  two share a tile: walking past one on the way to a better one never takes it. Its
  time allows reading every card from 8 m first and then fetching the six best (the 2D rule stays: six
  payments, 38 sats or more).
- Frosty Harbour's icy streets look frosted but never slide you, and its snow gusts never cover the
  arrows: a few flakes drift past beside the track now and then, fading in and out over two seconds.
- Districts five to ten keep the idea of each 2D battle twist in a calm form: Neon Night's arrows (which
  blink with the beat in 2D) slowly dim to 70 percent and back over about two seconds; Cloud Harbour's
  sway up to 6 cm sideways and settle before the pads; Desert Circuit's sandstorm is a see-through band
  (30 percent) drifting slowly along the track, always at least 35 cm beyond the farthest pad (never
  between your eyes and the pads, on every track length from 2 to 4 m); Volcano Valley's arrows (which shake in 2D) take a warm
  orange tint on the rumbling beats, easing in and out; Coral Deep's bubbles are see-through, rise
  slowly beyond the pads, and grow in from nothing and shrink away (nothing pops); Star Station's arrows turn once on the way and arrive upright. Nothing flashes, shakes or moves
  the player. The district moods are only the sky, the fog and slow small things: steady stars at night
  and in space, embers in Volcano Valley and bubbles in Coral Deep rising in the world (never in front
  of the eyes, and standing still under any menu, the pause or the break reminder); no full-view tints or light pools. Star Station's low gravity changes nothing on foot.
- Lightning Hills' arrows speed up with your combo (as in 2D, up to 1.6 times); only the arrows move.
  Unlike 2D, a change of speed eases in over about 0.3 s, so a miss after a long combo does not make
  every arrow jump nearer at once.
- Driving (experimental) is off unless a player switches it on, and since 0.6.0 it works on a computer
  screen only; everything below about the headset describes the VR driving code that stays in the
  tree, locked (`VR_DRIVING` false), for a later release. The switch has a plain-words warning beside it, and the first drive of each session (per
  player) shows a warning again, with "Not now" as the highlighted choice. Driving is seated only
  (getting in uses the seated height for that drive only, set in the dark; the saved setting is not
  changed), and sitting is seen, not just claimed, with one rule for everyone: stand beside the car,
  press Drive, then sit down on a chair. Drive pressed while sitting or crouching (the eye more than
  15 cm below its highest of the last 10 s) is refused with "Stand up, then press Drive."; with the
  seated setting, an eye not 25 cm above its lowest of the last 30 s gets "Sit down for a moment,
  stand up, then press Drive."; an eye more than 5 cm above the median of the last 1.5 s (a jump)
  gets "Stand still, then press Drive.", and the press is measured from the lower of the eye and that
  median. After the press the car does not move,
  and the dashboard says "Now sit down on a chair.", until your eye has come down at least 0.25 m
  from where it was at the press and stayed there for half a second. So a player who cannot stand up
  cannot drive in VR (driving on a flat screen is not affected), and eye height cannot tell a chair
  from a squat or a deep bend held for half a second. Tracking glitches (a jump of over 0.3 m in one
  frame) are ignored for up to half a second. You sit inside a cockpit frame (dashboard, bonnet, pillars, the roof's front edge and the door tops) that
  moves with you and frames the street. The car only moves while you hold the stick or W or S: at most
  3 m/s, backwards at most 1 m/s, with short ramps (full speed within 0.4 s, and letting go stops just
  as quickly), and it slows by itself to stop 0.3 m short of anything in its way (buildings, plants,
  props, blocks, people, the node, other cars), never bumping or bouncing. It turns only in steps (your
  30 or 45 degree setting), only at walking pace (2 m/s or slower), never smoothly; nothing rolls,
  pitches or bobs. The comfort vignette (if on) is full whenever the car moves or has just turned.
  Every stop you did not ease into happens while the view is black: getting out, the menu, the break
  reminder (which waits until the car has stopped, or at most a minute), standing up (the eye 15 cm
  above its lowest seated height for 0.3 s: you are taken out of the car with "To drive again: stand
  beside the car, press Drive, then sit."), the
  view being recentred (you are seated again), another player or another tab's progress. One small
  queue owns the fade while such work waits, so a menu or the headset coming off cannot leave it
  half done, and nothing leaves the view black: a watchdog brings it back after 2 s. Taking the
  headset off stops the car under the pause and takes the player out in the dark. After 8 minutes of driving (per player, per session)
  the next stop suggests getting out for a while, and if the car does not stop within 2 more minutes
  it stops in the dark to say so. Messages while driving show on the dashboard.
- The safety notice says: Meta Quest is for ages 10 and up; players aged 10 to 12 need an account set up
  by a parent.

## Story and rewards

All numbers are the 2D game's and are checked against it (see `test/unit/content.test.ts` and
`test/unit/districts.test.ts`).

| Rival | Where | Win gives |
|---|---|---|
| Sideways Sam | corner (2, 2) | Neon Cap, 20 coins, a block for your node |
| Twirl Tina | corner (5, 1) | Star Shades, 20 coins, a node block |
| Tiptoe Tony | corner (1, 4) | Comet Jacket, 20 coins, a node block |
| DJ Zone's Shrinking Dance Floor | the plaza | Gold Shoes the first time, 15 coins every time, a node block |
| The Groovemaster (needs cap, shades, jacket and shoes) | the plaza | Groove Crown, 20 coins, a node block |

Each other district has the same shape (DIST[1] to DIST[9] in the 2D game): three rivals who each give a
piece and 20 coins, an event that gives the fourth piece the first time and 15 coins every time, and a
boss who dances once you own those four and gives the district's crown, which opens the next district.

| District | Rivals (piece) | Event (piece) | Boss (crown) | Twist |
|---|---|---|---|---|
| Sunset Shore | Wavy Wes (Straw Hat), Limbo Lena (Flower Garland), Sunny Sol (Palm Shirt) | Lifeguard Lulu's shell hunt: 10 shells on the beach (Wave Sandals) | Queen Tide on the pier stage (Shell Crown) | Double arrows |
| Frosty Harbour | Glide Greta (Bobble Hat), Shiver Shaun (Stripy Scarf), Blizzard Bea (Puffer Parka) | Keeper Kai's lantern run: 8 lanterns (Ice Skates) | Baron Frost on the ice rink (Frost Crown) | Double arrows, calm snow |
| Lightning Hills | Nonce Nora (Miner Helmet), Mempool Mo (Key Necklace), Fee Fiona (Lightning Vest) | Miner Mila's payment rush: 10 payments (Node Boots) | Dame Difficulty on the block stage (Block Crown) | Double arrows, arrows speed up |
| Neon Night | Flicker Finn (Glow Cap), Glow Gwen (Light Specs), Laser Leo (Light-Up Jacket) | Sparky Sue's sign rush: 9 dark signs to switch on (Glow Kicks) | Empress Aurora on the light stage (Neon Crown) | Double arrows, arrows slowly dim and brighten |
| Cloud Harbour | Genesis Gia (Aviator Cap), Halving Hank (Sky Goggles), Hodl Holly (Flight Jacket) | Relay Rae's block relay: 8 nodes (Wind Boots) | Captain Consensus on the sky deck (Sky Crown) | Double arrows, swaying arrows |
| Desert Circuit | Drift Dina (Racing Helmet), Turbo Tariq (Desert Scarf), Mirage Mira (Racing Suit) | Rally Rosa's flag rally, on foot: 10 flags on the roads (Driving Shoes) | Duke Dune on the oasis stage (Sun Crown) | Double arrows, a see-through sand band |
| Volcano Valley | Hash Harriet (Lava Hat), Confirm Connor (Heat Goggles), Multisig Milo (Ash Coat) | Confirm Cora's six confirmations: beacons 1 to 6 in order (Lava Boots) | Baroness Blockheight at the crater stage (Fire Crown) | Double arrows, a warm tint when the ground rumbles |
| Coral Deep | Seed Sasha (Diver Cap), Pool Pablo (Dive Mask), Invoice Ivy (Wetsuit) | Diver Dara's backup dive: 12 words in order (Fins) | Admiral Entropy in the great dome (Pearl Crown) | Double arrows, see-through bubbles |
| Star Station | Orbit Opal (Space Helmet), Satellite Sid (Star Visor), Halley Height (Space Suit) | Tally Tess's block fill: 6 payments worth 38 sats or more (Moon Boots) | Commander Cosmos on the star deck (Star Crown) | Double arrows, arrows turn once on the way |

Each district plays its own 2D song, in the city and in its battles. The delivery job is Gelato Gia's ice
cream at the Shore, Cocoa Coco's hot cocoa at the Harbour, Zap Zoe's parcels in the Hills, Noodle Nia's
noodles, Airmail Abe's airmail, Melon Mel's melon juice (a short 2D clock, as in the Hills), Geyser Gus's
ice, Kelp Kim's seaweed snacks and Rocket Rita's space mail. Professor Block teaches the whole Block
Academy wherever the 2D game has him (Downtown, Frosty Harbour, Lightning Hills, Cloud Harbour, Volcano
Valley, Coral Deep and Star Station; the 2D game offers every course at every Professor Block, so no
course moved and nothing in a save changes). Stylist Sky is in every district; her wardrobe has a tab for
each district's pieces, four tabs at a time (the arrows turn the page). Captain Coral's guide shows four
districts a page. DJ Zone and the six places are Downtown's, except Copycat Cody, who visits every
district but Sunset Shore (as in 2D).

A beaten rival does not battle again in the story; their song is then in Freeplay (best scores and grades
per song; no coins, a node block for grade B or better). A delivery pays 10 coins and 5 blocks on time,
and a node block. The fee buys time: no fee (normal time), 2 coins (30 percent more), 5 coins (60 percent
more). The shop sells Headphones (30), Hero Cape (50), Jet Backpack (40), Party Hat (25) and Robot Visor (60);
anything you have can be switched on and off. Coins stop at 21 million.

Freeplay shows one district's songs at a time (◀ ▶ switch); any beaten song can be played anywhere, the
rival comes along for it, and it is played to the song of the district you are in (as in 2D).

A new player starts with 10 building blocks. Each district keeps its own placed blocks. Breaking a placed block gives it back. Checking blocks at the
node pays nothing, but at chain heights 20, 40 and 60 you get 10 blocks. Blocks cannot be placed on the
spawn, the node, the places or where characters stand.

## Block Academy

Professor Block stands at his 2D corner (2, 1). "Visit the Block Academy" (E or A) opens a large board
(1.7 by 1.5 m) 1.6 to 1.9 m from your eyes, beside him so that he stands next to it in plain sight
(every letter is at least 1.0 degree tall there). The board is placed once and stays where it is, like a
real board: it does not follow your head. It is placed again (a jump, no animation) only when you walk
or teleport more than 0.6 m from where it was put. It lists the six courses as numbered tabs, the chosen
course's lessons with a tick on those passed, and the 2D game's note, word for word: "This is for
learning how money works. It is not advice to buy anything." The same note is the foot line of every
lesson page, as in 2D.

A lesson is one idea per page: three story pages, the mini-game if the lesson has one, the question with
three answers, and the answer explained. Courses 2 to 6 also have a note for grown-ups behind its own
button (never shown unasked). Story pages after the first have a "Previous page" button, and the question
page has "Read again", which goes back to the first story page without storing or paying anything (both
are VR additions; 2D lessons only go forward). In VR a small table with a big round orange GO button is
put within reach between you and the board when a lesson starts (and again when the board moves): never
in a wall (with no room there is no table, and the board's buttons do everything) and never where a
hand already is, and a hand must first move away from it before it can press it. Touching it turns the
page or plays the mini-game; GO and Next on the board, and A or E, do the same, but at most one page
turns in 0.3 seconds. Nothing is timed. Blocks cannot be placed or broken while the board is open.

| Course | Mini-games (lesson) | Finishing it gives |
|---|---|---|
| 1 Basics | Mining: guess below the target (4) | Orange Hoodie, "Block Scholar" |
| 2 Going deeper | The waiting room: pick a fee (2); Lightning: open, pay 5 times, close (6) | Scholar Gown, "Block Master" |
| 3 In the real world | The ten-minute clock: pick what the puzzle becomes (2) | Block Medal, "Block Captain" |
| 4 Looking closer | Fingerprints for data: four words and their SHA-256 start (1) | Graduate Sash, "Block Legend" |
| 5 Using it wisely | Where secrets come from: six dice rolls (2) | Laurel Wreath, "Block Guardian" |
| 6 The bigger picture | Counting in blocks: four halvings (1); Spot the scam: four messages (5) | Star Cape, "Block Grandmaster" |

Every text, answer and number is the 2D game's (`src/i18n/academyStrings.ts` is generated from
`../play.html` by `scripts/make-academy-strings.mjs`, and the tests compare every string and replay
scripted lessons through the 2D code). A lesson's first pass pays 15 coins; a passed lesson can be taken
again for nothing. Course N+1 opens when course N is finished, and a lesson when the one before it is
passed, as in 2D. A wrong answer says "Not quite" and stays on the question, as in 2D. A lesson can be
left on any page (Back, walking away, the menu, leaving VR, switching player): it starts again at its
first page next time, and progress is only stored when a question is answered right, so nothing is lost
and nothing is paid twice. While the board is open no battle, event, delivery, place or node key starts,
and it does not open while one of those runs. The city is not frozen; the menu, the break reminder and
taking the headset off pause as everywhere else.

All six academy pieces are shown on the player's figure in VR (in 2D only the hoodie and the gown are
drawn on the player). The wardrobe has a third tab, Academy, listing them and how to earn them; nothing
in the academy can be bought.

## The places

Each place has a "?" sign above it. Walk up and press Visit (E or A); its panel opens beside it. While a
place is open no battle, event or delivery starts, and no place opens while one of those runs. Every
number is the 2D game's, and scripted visits are replayed through the 2D code and compared
(`test/unit/places.test.ts`). Days are counted as in 2D (whole days since 1970 in UTC), but a clock set
back counts as the latest day already seen, so the daily limits cannot be reset that way. A place's
panel stands beside the place in plain view, also when you stand right against the hut, vault or board.

| Place | What you do | Rules |
|---|---|---|
| Miner's hut | Roll the big die: touch it with a controller, or press Roll. It tumbles where it is. | 12 rolls a day; at or under the target (8 to 50, start 30) finds a block worth 8 coins, which also goes to your node. Quick finds make the target harder, slow ones easier. The pay halves at chain heights 20, 40 and 60 (the halving festival). |
| Buried treasure (Digger Dee) | Bury 20 coins and get four picture-words, then dig them up by pointing at the words in order. | The words are shown once; the coins go in when you say you have them. Any player on this device who knows the words can dig the chest up. Giving up (with a confirm step) loses it for good. |
| Two-key vault | Turn your key, fetch your node key from its hook at your node (touch it, or press A or E there when no block waits), turn it too, open. Put the key back the same way if you change your mind. | Two keys of three, once a day, 5 coins. The third key (a companion) is shown as coming later. While the key is carried nothing else starts; the goal line says to bring it to the vault. |
| Lightning kiosk (Snack Stan) | Buy 5 building blocks. | The normal way: 3 coins and a 1-coin fee, then a 3-second wait. A lane: put in 12 coins and a 1-coin fee; then each buy takes 3 from it at once; closing gives back what is left, less 1. |
| Notice board | Find the note whose stamp differs from the real one. | 2 coins for the fake, three times a day. Every pick brings a new board, so a wrong guess cannot be followed by trying the others. A set square is filled and crossed, an empty one only outlined. |
| Copycat Cody | Hear his trick and say no, or yes. | He comes once a day. The third no makes you a Scam Spotter. Yes costs 10 or 5 coins, or the buried chest if he asks for the words. |


## Layout

```
src/
  main.ts               boot: load the save, start the game, expose the test hook in debug mode
  app/                  game.ts (the coordinator and frame loop), modes.ts (the state machine), core.ts
                        (shared services), one module per feature: building, locomotion, cast (characters),
                        battleFlow, nodeFeature, storyFeature, zoneFeature, deliveryFeature, shopFeature,
                        profilesFeature, placesFeature, academyFeature, travelFeature (Captain Coral's guide
                        and the fade between districts), huntFeature (the other districts' events),
                        carsFeature (experimental driving: the parked cars, the cockpit, getting in and out),
                        onlineFeature (online play: the Online pages, rooms, leaderboards, builds by code), overlays
                        (menus), huds, pointer, saving; pages.ts and dialogs.ts (menu pages as data),
                        worldPanels.ts, placePanels.ts, academyPanels.ts, guidePanels.ts and onlinePanels.ts (panel painters),
                        placement.ts (panel poses)
  world/                map generation (map.ts: the ten districts' 2D rules), city layout, collision,
                        placed-block grid and ray, meshing, sky, figures with outfits, node, confetti,
                        the places' props, signs, die and key, the parked cars and the cockpit (carMesh.ts)
  game/                 the districts as data (districts.ts), rivals and characters, story, the six places
                        (places.ts, zoneDancers.ts), chart generator, judging and grades, songs, the events
                        (zone.ts, hunt.ts), deliveries, items and shop, looks, node rules, progress, the
                        academy's lessons and mini-games (academy.ts), battle (3D), the car motion model
                        and its limits (drive.ts)
  net/                  online play: crypto.ts (the 2D net.js, kept as an exact copy in vendor/net.cjs, with VR's
                        rules on key making and checking), protocol.ts (namespace, kind, relays, limits),
                        messages.ts (every message encoded and decoded as in 2D), client.ts (the socket gate
                        and the relay client), signer.ts and worker.ts (signatures in a Web Worker)
  audio/                Web Audio synth and the pausable game clock
  xr/                   session start, controllers, teleport arc maths and visuals, comfort vignette and fade
  desktop/              keyboard and mouse
  ui/                   canvas-texture panels, dialogs, start screen, desktop HUD
  i18n/                 every visible string in English and Estonian (academyStrings.ts,
                        districtStrings.ts and onlineStrings.ts are generated from the 2D game)
  save/                 save format (players, validation, migration), player slots, safe storage
test/unit/              vitest tests for the pure logic, parity with ../play.html, and panel layouts
test/fixtures/          downtown-parity.json (the 2D game's data and rules for all ten districts and
                        the academy), online-parity.json (the 2D online code's outcomes), the BIP-340
                        vectors, and real 0.1.0 to 0.7.0 saves
test/parity2d.mjs       reads the 2D game's data and rules out of ../play.html, and runs its places,
                        academy and event starters in a sandbox
test/placeScenarios.mjs scripted visits to the places, replayed through the 2D and the VR rules
test/academyScenarios.mjs  scripted lessons of every course, replayed through the 2D and the VR rules
test/onlineScenarios.mjs   online messages, rooms, team goals and medals, run through the 2D and the VR code
test/relay.mjs          a tiny Nostr relay for the tests, on 127.0.0.1 only
test/e2e/               headless Chromium checks (run.mjs, downtown.mjs, places.mjs, academy.mjs,
                        districts.mjs, vehicles.mjs, districts7.mjs, online.mjs) and the IWER emulator entry
scripts/                build.mjs (esbuild build and dev server), make-parity-fixture.mjs,
                        make-academy-strings.mjs, make-district-strings.mjs, make-online-strings.mjs,
                        make-online-fixture.mjs
```

## Save data

`localStorage` key `blocktown-groove-vr-v1`, JSON with `fmt: 7`: the language, the current player, three
player slots and the buried chest (shared by every player on the device). Each player has a preset name and look, their own settings, coins, blocks, the district they play in (where in it is not saved: play starts at its spawn), placed blocks per district,
outfit pieces (won, bought and worn), beaten rivals, best scores per song, node state and the places'
state (the hut's rolls today, the vault, the Lightning lane, the board, Cody), the academy lessons
passed (one number per course, a bit per lesson), where their node stands (district and tile) or that
they carry it, and which districts' crown pages they have seen. Every field is
type checked on load; a field with a bad value goes back to its default and the player is told; coins
are clamped to 21 million. Placed blocks that the building rules would not allow (inside buildings, on
reserved tiles, floating) are dropped and returned to the block supply.

- Too large counts (blocks, best scores, chain height) are clamped, not reset. If a player slot had to
  be dropped or repaired, the original text is backed up first. At most three backups are kept (the
  newest), and the same text is never backed up twice.
- A finished course always owns its piece: if the progress says a course is finished but the piece is
  missing, the piece is filled in on load (nothing is paid and nothing is taken away).
- 0.9.0 keeps format 7. Its new values are settings, each read key by key with its default when
  missing or bad: `calmBattles`, `calmWorld`, `contrast`, `captions`, `oneHand`, `lowDetail` and `hands`
  (booleans, false), `textSize` (0, 1 or 2: 100, 120 or 140 percent; 0), `volume` (0 to 3: 25 to 100
  percent; 3), `seatLift` (30, 45 or 60 cm; 45). A 0.8.0 build reads settings key by key and leaves
  these out when it saves, which only puts them back to their defaults, so a new format number was not
  needed (`test/fixtures/save-0.8.0.json` is a real 0.8.0 save, read unchanged).
- 0.8.0 moves to format 7. Each player gains the online switch (`settings.online`, false when missing)
  and online play's signing key (`sk`: 64 hex digits made with `crypto.getRandomValues` the first time
  online play is switched on, or null; never shown, deleted with the player; a damaged key is dropped).
  The number goes up because 0.7.0 would drop the key the next time it saved, and a player's published
  scores and builds are tied to it. A 0.6.0 or 0.7.0 save is converted on load after its original text is
  backed up (`test/fixtures/save-0.7.0.json` is a real 0.7.0 save).
- 0.7.0 moves to format 6. Nothing older changes shape: placed blocks, pieces, beaten rivals, best
  scores and crown pages simply gain the six new districts (empty, not won, not seen), and the district
  index may now be up to 9. The number goes up only so that 0.6.0, which would read a format 5 save
  made by 0.7.0 and drop the new districts' progress the next time it saved, leaves a format 6 save
  alone instead. A 0.5.0 or 0.6.0 save is converted on load after its original text is backed up
  (`test/fixtures/save-0.6.0.json` and `save-0.5.0.json`, checked in `test/unit/save.test.ts`).
- 0.6.0 kept format 5. Its only new saved value is the driving switch, `settings.drive` (a boolean,
  false when missing). A 0.5.0 build reads settings key by key and leaves this one out when it saves,
  which only switches driving off, so a new format number was not needed. Where the cars are is not
  saved: as in 2D, they keep where they were left for the session and start at their 2D places on the
  next load.
- A 0.4.0 save (`fmt: 4`) is converted to format 5: its placed blocks become Downtown's, the player is
  in Downtown, the node stands at its first place, the crown page flag becomes Downtown's. Its original
  is backed up first and the new format is written once. Format 5 is a new number because the placed
  blocks change shape (a list per district), which 0.4.0 would reset; it leaves a format 5 save alone.
  A saved district that is not open to the player (it could only come from an edited save) is Downtown.
  A node saved in a district not open to the player, or on a tile where it cannot stand (water, a
  building, a plant or prop, a tile kept clear for someone), goes back to its first place in Downtown.
  A block on what is now the ferry's landing in Downtown is given back, and the start screen says the
  save was repaired.
- A 0.3.0 save (`fmt: 3`) is converted to format 4 with no lessons passed; its original is backed up
  first and the new format is written once. Format 4 is a new number because 0.3.0 would drop the
  academy progress and pieces it does not know and save over them; it leaves a format 4 save alone.
  Academy progress is checked per course: a whole number 0 to 127 (bits above the seventh lesson are
  dropped, anything else resets that course only, after a backup).
- A 0.2.0 save (`fmt: 2`) is converted to format 3 with no places played and no chest; its original is
  backed up first and the new format is written once. Format 3 is a new number because the chest holds
  coins: an older version leaves a format 3 save alone instead of dropping the chest.
- A 0.1.0 save (`fmt: 1`) becomes player 1 with everything kept (the Neon Cap, Sam beaten, best score,
  blocks, coins, placed blocks, settings). The original text is first copied to
  `blocktown-groove-vr-v1-backup-<time>`, then the converted save is written once.
- Data that is not readable JSON is first copied to a backup key in the same way; if even the copy fails,
  the game does not save at all and says so.
- A save from a newer version of the game (`fmt` above 7) is never touched: the game runs without saving
  and tells the player.
- The game remembers the exact save it last read or wrote. If another tab has saved since, it does not
  write over it: a tab with nothing unsaved takes over the newer progress (keeping its own current
  player), and a tab with unsaved changes stops saving and tells the player the game is open in another
  tab. Closing a tab only writes when something is unsaved.

## Status

This is an alpha. What has and has not been checked:

- **Not yet run on a real headset.** Everything VR was tested only in headless Chromium with the IWER
  WebXR emulator (an emulated Quest 3). Real-device behaviour still needs checking: frame rate on Quest 2
  (with and without lower detail), the text sizes, the captions' place, tracked hands,
  reach and height of the dance pads, how readable the panels are, haptics, the wrist panel angle, the
  pizza box in the hand, the event board, touching the die, the node key and the academy's GO button, the
  seated offset, audio latency, and what happens when the
  headset is taken off.
- **Driving in the headset is locked (since 0.6.0)** (`VR_DRIVING` false in `src/game/drive.ts`): the
  car never moves in an XR session, with two layers (every way in refuses, and the car's own update
  stands it still and takes the player out). Driving on a computer is experimental and off by
  default. Before VR driving is unlocked, the observed headset test must re-check: (1) the seat watch
  is now fed under menus too, and taking the headset off takes the player out, but handing the
  headset to someone else is only covered by that exit; (2) a press at the top of a jump is refused
  and measured from the steady height; (3) the seated-setting dead end has its own message; (4) the
  eye history is reset per session and on reset; (5) getting in waits for a pending respawn; (6) a
  0.25 m drop may be borderline for a 143 cm child on an ordinary chair; (7) a squat or deep bend
  held 0.5 s counts as sitting (eye height cannot see a chair). Whether the cockpit frame, the 3 m/s
  limit, the ramps, the fades and the step turns are comfortable is also for that test. The comfort limits are tested in code (unit tests for every input and frame time, e2e
  on desktop and in the emulated headset), not on people.
- Performance in 0.9.0 (software rendering and the emulator, like everything here): the four dance
  pads and their four arrows are now two instanced draws instead of eight, so every battle is 12 draw
  calls lighter in VR (a Downtown battle 34 instead of 46, a Frosty Harbour battle 42 instead of 54, a
  full room's song 46 instead of 58), and an empty placed-blocks mesh is no longer drawn. The heaviest VR
  scene measured is now the Coral Deep event (50 draw calls, about 51,100 triangles). Lower detail at
  the spawn in VR: Downtown 28 draw calls instead of 36 and Volcano Valley 30 instead of 36 (the city
  mesh is one draw and keeps its triangles), and a 0.8 frame scale. The HUD's change check, the goal
  stamp and the outfit count no longer make objects each frame; the frame loop leaves about 6 to 7 kB
  of garbage a frame on a screen (mostly three.js and the browser). The bundle is 1,063 KiB plus the
  14 KiB worker (1,046 KiB in 0.8.0).
- Performance was measured only in software rendering (SwiftShader), which says little about a Quest.
  At the start position: 11 draw calls and about 21,900 triangles on desktop (under 1 ms of our own CPU
  time per frame); in emulated VR (both eyes) 32 draw calls and about 44,100 triangles. The heaviest
  scene in VR is a delivery with the box in hand (48 draw calls, about 44,800 triangles); a battle is 46,
  a place panel open 34, the Shrinking Dance Floor 34, a lesson with the GO table in reach 20 (about
  43,100 triangles). Per district, from the spawn on desktop: Downtown 9 calls and about 21,800
  triangles, Sunset Shore 4 and 15,700, Frosty Harbour 9 and 20,700, Lightning Hills 9 and 19,700; the
  heaviest VR scene in a new district is a Frosty Harbour battle (56 draw calls, about 43,000 triangles,
  about 55 MB of canvas textures in the scene). Changing district (freeing the old city and building the
  new one) took 7 to 22 ms (the new textures are sent to the GPU while the view is dark, about 8 ms more); ten round trips leave no geometry or texture behind. The bundle is 981 KiB
  (840 KiB in 0.4.0; 925 KiB in 0.6.0; 981 KiB in 0.7.0). Districts five to ten in emulated VR (both
  eyes, our CPU time per frame in brackets): the city 34 to 36 draw calls and about 35,900 to 50,700
  triangles (1.5 to 2.6 ms); a battle with the district's twist 44 to 48 (1.1 to 2.5 ms); the event 30 to
  50, the most in Coral Deep (twelve numbered word cards, about 51,100 triangles). Ten trips across all
  ten districts leave the renderer at the same 20 geometries and 21 textures; a district swap took 8 to
  23 ms. Driving (switched on): on desktop 11 to 16 draw calls, about
  17,600 to 23,200 triangles and 1.5 to 1.9 ms of our own CPU time per frame across the four districts of 0.6.0;
  in emulated VR 26 to 36 draw calls and about 35,300 to 46,500 triangles (both eyes). The parked cars are
  one draw call, the cockpit one and its dashboard card one. The academy board's canvas is 893 x 788 pixels (laid out at 1190 x 1050), so a page
  turn uploads at most 2.8 MB, and an action that changes nothing on the board uploads nothing.
- The academy's board and GO table were checked only in the emulator and with layout maths: the reading
  distance, the 1.0 degree letter size, and the GO button's reach for a 140 cm child need a real headset.
- All ten districts of the 2D game. Their parked cars are there only with driving switched on (on a
  computer); 2D's car tag is not, and Desert Circuit's rally is on foot. Marshal Max and Foreman Flo
  stand where the 2D map puts them and say their activities come later. Every Professor Block opens the
  same academy, as in 2D. Quests and seasons from the 2D game are not here; of its online play, rooms,
  leaderboards and builds by code are (0.8.0), reactions, the district vote and challenge codes are not.
- **Online play (0.8.0) was tested only against a local test relay** (`test/relay.mjs`), in headless
  Chromium and the IWER emulator, with a 2D player in the same room; never against the public relays and
  never on a headset. In emulated VR a full room's song (twelve other members) was 58 draw calls (both
  eyes) and about 44,600 triangles, with 1.2 ms of our own CPU time per frame (software rendering). Signatures
  are checked in a Web Worker (about 12 ms each in desktop Chromium); on a `file://` page, where a worker
  cannot start, they are checked in the frame loop, one a frame (one in eight frames during a battle). The
  bundle is 1,046 KiB plus the 14 KiB worker. The secret signing key is used only inside that worker, which
ends when online play goes off, another player is chosen or play ends; a page opened from a file (where
no worker can start) can show online play but cannot send anything.
- Districts five to ten were checked only in software rendering and the emulator: whether Neon Night's
  night sky and slow dimming arrows, Desert Circuit's sand band, the embers and bubbles and the starry
  sky are comfortable and readable in a headset needs a real one.
- Only placed blocks can be broken; the city's buildings cannot.
- Hand tracking (0.9.0) is experimental and off by default, and was tried only with the IWER
  emulator's tracked hands: whether pinches are recognised reliably, how the palm-up wrist panel and
  the fingertip on the pads feel, and how tracking loss behaves need a real headset.
- The save is separate from the 2D game's save; progress is not shared.
