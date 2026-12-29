# Changelog

All notable changes to Blocktown Groove are recorded here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). The game has not yet been played on a real PS4, phone or
headset: see "Not yet verified" under 1.0.0 and the known limits of the newest entry. Save data and online message formats are frozen from 1.0.0-rc.1, as described
in [docs/FORMATS.md](docs/FORMATS.md).

## [Unreleased]

## [4.2.0] - 2026-12-29

Safe saves and tune-up. The second stage of the Carnival Week plan. Saves from every older version load, travel files and online messages are unchanged, and older builds keep the two new save fields untouched.

### Added

- Sam's Locker, on the player screen (B, Square or the button at the top left) and under Town: up to three copies of each dancer on the device, one for each day of play, with picture, date, pieces and coins. A copy goes into an empty place or, after a question with "leave it" chosen, takes the place of the same dancer, who is put in the locker first. Copies hold no signing key and nothing else of online play.
- Tune-up Bench, under Town and under Comfort & sound: nine buttons, eight taps to a beat, a short drive and a saved picture. Each part can be skipped. It ends with a pass and a line for the grown-up to copy down. It offers a timing setting only for a clear delay (50 ms or more), rounds down, and changes nothing without a yes.
- Four checks in the gate: two tabs, the locker, the bench, and a test dancer that misses like a person. Four new cases in the gate proof.

### Changed

- One tab per dancer. The tab that opens a dancer last keeps it. The older tab stops at once, says why and offers a reload. What it had not saved goes to the locker.
- `tests/real-relay-check.js` now fails when a relay fails: it exits 1 unless every relay accepted, delivered, replaced and read back the test events. Each relay gets its own run tag so mirrored relays cannot satisfy each other's waits, the live subscription is confirmed before publishing, and the connect timeout no longer fires after a successful connection. Ported from the earlier experiments branch. Run once against the three public relays on 2026-12-29 at 4.1.0: all three passed every check and the script exited 0.
- Deleting a player also deletes its copies and wipes its key from saves that were put aside as unreadable.

### Fixed

- A tab left open could overwrite or wipe a player that changed in another tab (M4 of the 4.0.0 review).
- After The Night Line had been opened a second tab stopped saving and blamed full storage (M5). If storage was cleared during a game, that player could never save again (L08).
- A tab with another player wiped coins buried in the chest in the meantime.
- An imported travel file could drop unsaved progress of the player in use (P07).
- `first-visit.cjs` expected exactly 20 coins after the first win and failed on days whose daily quest is finished by that win. It stopped the Pages deploy on 2026-12-29. The game was right.

### Known limits

- No grown-up and no child has tried the bench or the locker. The plan asks for a grown-up who finishes the bench without help: that is still open.
- Tried in one desktop browser (headless Chromium) with a simulated controller and touch. Whether a PS4 passes messages between tabs is not known. Without them a tab notices when it next saves or comes to the front.
- A tab that still runs an older version has no guard. Two tabs that save within a few milliseconds of each other can still miss each other.
- Copies are in the same browser as the save and go when its data is cleared. A travel file is the only copy elsewhere, and it does not carry everything.
- The spreads used by the test dancer are assumptions, not measurements of children.
- `play.html` is close to its budget of 640,000 bytes. Room must be made before the next feature.
- The new Estonian text is our own translation and has not been reviewed by a native speaker.

## [4.1.0] - 2026-12-27

Honest and gated. The first stage of the Carnival Week plan: no new play yet. The pages say only what has been tried, a late press after a song no longer chooses something, and one script now decides whether a version may go out. Saves and online messages are unchanged from 4.0.1, and a 4.0.1 game and a 4.1.0 game play together as before.

### Added

- `tests/browser/check.sh` is the one gate. The pull request checks, the Pages deploy and the release all run it, and the jobs that publish or tag start only after it passed in the same run, and only on `main`. Every file in `tests/` and its folders must be on the gate's run list or on its skip list with a reason, and each check must print at least the number of passed lines the gate expects from it, so a new test cannot be forgotten and an emptied one does not pass. Thirty-one check scripts run. `real-relay-check.js` (public relays) and `verify-webxr.mjs` (real graphics hardware) stay outside on purpose.
- Version agreement is one script (`tests/version-check.sh`): `VERSION`, the one `var VERSION` in `play.html`, the newest changelog entry (with a date and some text) and the footer of the landing page in both languages.
- The signature test can fail now: it uses the stored official BIP-340 vectors (pinned by SHA-256) and a reference library, and refuses messages with a correct id and a wrong signature. It also checks that keys come from the system's random generator.
- New checks: the press lock (keyboard, mouse, touch, phone pads, simulated controller), the backup of an unreadable save, the two pages in a browser (script errors, links, both languages, the Play link), how far off a press may be and what the timing setting does, a challenge with equal points, confetti in calm mode, what the grown-up page says, a save while another tab changed another player, and every vote and song in the deletion request. The older rollback, radio, first visit and route input checks joined the gate. The stored older builds are pinned by SHA-256.
- The old-browser check also refuses built-in objects and methods newer than ES5 (for example `Promise`, `Set`, `Object.assign`, `padStart`), not only newer syntax.
- `tests/gate-proof.sh` makes deliberate breaks in a copy and checks that the gate stops for each one. It is slow and run by hand before a release.
- The checks pick free ports on the machine instead of fixed ones.
- Documents: [docs/CARNIVAL_WEEK.md](docs/CARNIVAL_WEEK.md) (the plan for the stages from here to 5.0.0, with this stage marked done), [docs/GATE_A.md](docs/GATE_A.md) (a one-page checklist for the first evening on a real PS4 Pro with a child) and [docs/LOW_FINDINGS.md](docs/LOW_FINDINGS.md) (every Low finding of the 4.0.0 review with what was decided, why, and which test covers the ones that were fixed).
- A root `.gitignore` for `node_modules/` and the default output file of `scripts/night-preview.mjs`.

### Changed

- The landing page and the parents page say what has been tried: one desktop browser (Chromium), mostly by automated checks, never a real PS4, tablet, phone, headset or controller. "Built for PS4" replaces the bare device list. The invitation to report how the game runs is addressed to grown-ups, because reporting needs an account on another site.
- The landing page lists what is new by version, and a short "Planned next: Carnival Week" list that says it is a plan without dates and that parts may change or be left out. Nothing of it is in the game.
- The parents page: the game can be paused while exploring and during a dance battle; a song in an online dance room cannot be paused, only left. The earlier sentence said battles could not be paused.
- The mouse row of the controls table says that in Lanes mode a click must be on the arrow's lane.
- Links and buttons on both pages are at least 44 pixels tall on a phone.
- "What's new" in the game lists this release.
- [docs/FORMATS.md](docs/FORMATS.md) no longer says that every unknown field of a save is kept: that holds at the top level of a player, not inside objects the game knows, so a build as old as 1.0.0 drops newer Town fields. It also says that a travel file is not tamper proof. The format itself is unchanged.
- [docs/ROADMAP.md](docs/ROADMAP.md), [README.md](README.md) and [tests/README.md](tests/README.md) describe the gate, the proof script and the Carnival Week stages. `tests/package.json` no longer carries a version of its own.

### Fixed

- A press meant for the last arrow of a song could answer the page that opened next: it pressed the first button, went back, or (as the 4.0.0 review saw) ran on through several pages. For 0.6 seconds after a song or battle ends, and then until the accept, back and pause keys, the controller buttons and any new finger or click are released (never longer than 2 seconds), the page ignores accept, back, pause, clicks and taps, and the arrow keys and D-pad do not move the chosen button. Tab still moves it. The buttons look slightly faded while they wait.
- A finger resting on a dance pad of the phone layout when the song ends does not keep that wait going, and neither does a key or mouse button whose release the game never saw.
- A save that could not be read was put aside again on every reload, so three reloads filled all three backup places with the same copy and could push out older ones. The same unreadable save is now kept once. The new copy is written before an old one is removed.
- The "Block Academy" button was English in the Estonian game in two places. It now follows the language.

### Known limits

- None of the workflows has run on GitHub with these changes. They were read and parsed only. Whether the Pages environment allows deploys from `main` only is a repository setting that was not looked at. The actions used by the jobs that can write are named by version tag, not by commit.
- The VR release workflow does not run the gate. The VR edition is frozen at 0.9.0.
- The Pages deploy does not notice a game that changed without a new version number. The release does, once the tag exists.
- Outside a song end nothing waits: on a freshly opened Town page a second quick press of Cross or Enter still presses the first button.
- The wait is 0.6 seconds by the clock. A press later than that counts as meant. Whether that suits children has not been watched.
- Still tried only in one desktop browser (headless Chromium), with a simulated controller and simulated touch. No real PS4, phone, tablet, headset or controller, and no child has played this version. The list of built-ins the old-browser check refuses is not a list of what a PS4 lacks: nobody has looked on a console.
- Older game text and documents still contain long dashes.
- The other findings of the 4.0.0 review that were sorted as "accept" stay as they were, among them: backup copies can hold a deleted player's key, and there is no Content-Security-Policy. [docs/LOW_FINDINGS.md](docs/LOW_FINDINGS.md) has the whole list.
- Nothing in this release was run against public relays: every online check uses the test relay on the same machine, and `real-relay-check.js` was not run. The online fixes of 4.0.1 are still unconfirmed on real relay software.
- The Estonian text added or changed in this release is our own translation and has not been reviewed by a native speaker.
- Two findings of the 4.0.0 review about two tabs stay open for 4.2 (Sam's Locker): a game tab left open can overwrite or wipe a player that changed in another tab, with no warning (M4), and once The Night Line has been opened a second tab with the same player stops saving and shows a wrong message about full storage (M5).

## [4.0.1] - 2026-12-27

Online play fixes after the review of 4.0.0. Offline play is unchanged. Saves from every older version load, and a 4.0.0 game and a 4.0.1 game can still play, share and visit together: nothing new is sent, and the four new save fields are optional and stay on the device. See [docs/ONLINE.md](docs/ONLINE.md) and [docs/FORMATS.md](docs/FORMATS.md).

### Security

- Build codes and challenge codes: a stranger could publish under a friend's five digits, look the same as the friend, be listed first, or push the friend out of the list. A shared code now shows eight numbers. The last three are check digits worked out from the sharer's key, and answers from keys that do not match are left out. Every player has a stamp of six small badges worked out from their key. A player met for the first time is shown with that stamp before anything opens.
- The list of answers is no longer sorted by the time a message claims. Up to four are shown in random order with their stamps, and Back is the chosen button. The game remembers on the device which player was behind each of the last 30 codes and says so when a code now answers from someone else. When there are too many answers to check, or two answers carry the same stamp, the game says "Too many answers" and lists nobody.
- A search waits for every connected server, up to eight seconds, so a build that only a slower server holds is still found. A five-digit code, or a search that a server did not answer, opens a caution page first, with Back chosen.
- Relay links (`?relay=`): such a link no longer gets a one-button page and can no longer switch online play on for good. It opens the same grown-up page as normal online play, with "Stay offline" first. The page prints the host and port of each server and nothing else from the link. The yes holds for that visit and that player only.
- A player who was switched on before 4.0.1 starts offline once and sees the grown-up page again, because a yes given through a relay link in 4.0.0 cannot be told apart from a real one.
- A misbehaving server can no longer freeze the game. Messages are first tested cheaply. Signature checks for rooms, leaderboards and code searches wait in one queue, run one at a time and never during a song. A server is dropped for the rest of the session after three bad signatures, twenty messages in a minute that do not fit what was asked for, or five seconds in a row above 300 frames a second. The player is told and the other servers stay in use.
- Dance rooms and leaderboards: a message dated more than a minute ahead is ignored. A message whose signature has not been checked never replaces a checked one, so a forged message under the host's key cannot keep a guest from following the host. A score from one server never pushes out the same player's score from another server. A message must fit the kind and tag that was asked for.

### Fixed

- Deleting a player who ever went online: the deletion request went to one server only, and to none when online play had been switched off first, when a relay link was open and not agreed to, or (reported, not confirmed by a second check) when the save came from 1.0.0-rc.14 or earlier. The game now opens a page first, connects only after someone agrees, sends the request to every server the player used over its own connection, waits up to eight seconds and shows what each server answered. The player is erased only when every server took the request, or when the person at the screen chooses "Delete anyway" or "Delete on this device only".
- The deletion request now also names the oldest district vote (`d3`) and carries a `k` tag with `30078`.
- A challenge code no longer remembers a player's key just because the challenge page was shown. The key is remembered when "Play now" is pressed, as it already was for builds.
- A relay link leaves out addresses whose host name is longer than 40 characters or has more than 20 characters between two dots, so the name has little room for words of the link's own.
- "What's new" in the menu showed a list from 1.0.0-rc.13. It now lists this release.

### Changed

- The share screens show the eight numbers and "Your stamp". The code screen has eight boxes; the last three can stay empty for a code from an older game or the VR game.
- The save keeps, on the device only: the servers a player published to (`rl`, `rlx`), a mark that the grown-up page was answered with yes (`oc`) and the players behind the last 30 codes (`kc`). A build older than 4.0.1 ignores them and writes them back untouched.
- [docs/ONLINE.md](docs/ONLINE.md), [docs/FORMATS.md](docs/FORMATS.md) and the parents page describe codes, stamps, relay links, the limits on servers and what deleting a player really does. The old promise that deleting a player sends a request was not true in every case and is replaced.
- The online checks run in the browser job on a local test relay only: code hijack, relay link, flood, room flood, deletion and play between 4.0.0 and 4.0.1 in both directions. The 4.0.0 files are stored under `tests/fixtures/4.0.0` for that.
- The WebXR edition carries the same copy of the network module. It stays at 0.9.0, shows five-digit codes and no stamps, and sends no deletion request.

### Known limits

- While one of the servers is down, a first visit to a friend's build by code shows "Not every server answered" each time, and the visit is not remembered. This is on the safe side, but a caution seen too often is pressed past. Whether to relax it is not decided.
- Three check digits and a stamp slow a stranger down. They do not prove who someone is. Someone who spends days of computer time on one code could still match both, and the stamp only helps when the two friends really compare it. Whether children do that has not been observed.
- A five-digit code from a 4.0.0 game or the VR game has no check digits. The visitor gets a caution and the stamp, nothing more. A 4.0.0 visitor has none of the new protection.
- Codes still travel in the clear. A stranger who learns a room code can still fill a room or set off the two-hosts warning. In a room, an unchecked message can still change what is drawn for a player who is already in the list (name, score, emote) until the next checked message; it cannot steer the room.
- Reactions and district votes are still counted without a signature check and can be inflated.
- "Took the request" is not proof that a server deleted anything, and copies made by others are not touched. Only the newest 200 codes are named in the request. At most eight servers from links are remembered. Deleting on the device only removes the key, so no request can be sent later.
- Backup copies that the game makes of a save it could not read can still hold a deleted player's key and progress. This is not changed in 4.0.1.
- A server that is dropped for bad messages stays dropped until online play is switched off and on. A server run by someone hostile can still send wrong or old data that is correctly signed by its real author, or hold data back.
- The other findings of the 4.0.0 review are not fixed here: the landing page still names PS4 under an old heading, two tabs with the same player can still overwrite or stop saving, and several older tests are still outside the release gate.
- All online checks ran in one desktop browser against a local test relay. 4.0.1 has not been run against the public relays, on a PS4, a phone or a headset, and the Estonian text added in this release has not been reviewed by a native speaker.

## [4.0.0] - 2026-12-26

[The Night Line](docs/THE_NIGHT_LINE.md). After the Radio finale a call comes in from the old tram depot. Existing saves, chart IDs, travel files, Radio set cards and online message formats stay compatible with 3.0.0. The Last Ferry and Blocktown Radio endings are unchanged and replayable.

### Added

- The first line, Downtown to Sunset Shore: build the pier stop, choose an early pickup or a late return, signal the tram at your own pace and see who is in the city the next morning. Replay to serve both groups with one tram.
- A route workshop: lay and lift six numbered tracks on a map or with labelled buttons, see the fastest open path, let Sam fill the gaps, undo and redo, and pick up a draft after a reload.
- Four more lines, one idea each: a transfer that holds in fog (Frosty Harbour and Lightning Hills), a sign every rider can read (Neon Night and Cloud Harbour), cargo split over two trips (Desert Circuit and Volcano Valley) and a call and reply a beat apart (Coral Deep and Star Station). The middle three open after one ride on the first line and can be played in any order.
- A line map at the depot with every line's state and the next stop, and a stop sign with a line of thanks beside each district's event host.
- Take turns: pass one controller between a planner, a conductor and a performer. Sam can take any role, and anyone can continue solo.
- First Light, the last ride: a street parade or a quiet lantern ride, your Radio set or the starter songs, and a ticket to keep as a picture.
- Postcards and the ticket are local pictures without names or scores. Nothing on the Night Line changes coins, scores, quests or story progress, and nothing is sent online.
- An offline single-file copy: `node scripts/night-preview.mjs`.
- Browser checks for the lines, shared turns with a simulated controller, and rollback to 3.0.0.

### Not yet verified

- The first line was meant to be tried by five first-time players before the others were built. That was not done. The later lines were built ahead and may change once players have tried them.
- PS4 Pro, a phone in portrait and landscape, a physical shared controller, Quest 2 and a newer Quest have not been tested. See [issue 31](https://github.com/okaynowhat/Blocktown-Groove/issues/31).
- The Night Line is 2D only. The WebXR edition stays an alpha at 0.9.0 with headset driving disabled.

## [3.0.0] - 2026-12-26

[Blocktown Radio](docs/BLOCKTOWN_RADIO.md). Sam finds a radio in the old ticket booth. Existing saves, chart IDs, travel files and online message formats stay compatible with 2.0.0, and the Last Ferry ending is unchanged.

### Added

- Build a three-song set from the starter songs and the dancers you have beaten. Play it in Tap or Lanes, see each result and a recap, and pick up after a reload. Radio turns never change story rewards, coins, quests, ranked bests or public scores.
- Ten listener requests, one per district, as short dances, signal puzzles and pinned reports. Open **Menu → Town → Blocktown Radio**.
- A light desk: give each song a saved floor or an earned crown design and a companion cue, with still, high-contrast shapes for calm play.
- Family broadcast on one controller: assign each turn to a local dancer or a guest, with a one-button spotlight role and a skip.
- Timing feedback in early, late and missed groups, an eight-beat rehearsal of a tricky phrase, and three optional studio jobs.
- A local set card (`btg-set-1`, three chart IDs and nothing else) to carry a running order between 2D and the WebXR start screen. See [docs/FORMATS.md](docs/FORMATS.md).
- A closing show on the rooftop or the ferry after ten replies, with a printable programme.
- Rollback and offline checks for Radio under `tests/`.

### Not yet verified

- PS4 Pro, a phone in portrait and landscape, Quest 2 and a newer Quest have not been tested. See [issue 31](https://github.com/okaynowhat/Blocktown-Groove/issues/31).
- No first-time player sessions have been observed, so rhythm difficulty and unaided discovery of Radio are unmeasured. Some automated routes seed crowns, inject note judgements and advance clocks.
- The WebXR edition stays an alpha at 0.9.0 with headset driving disabled. The set card is a stationary start-screen feature there.

## [2.0.0] - 2026-12-26

The Last Ferry. Existing saves, chart IDs and online message formats stay compatible with 1.0.0.

[The Last Ferry](docs/THE_LAST_FERRY.md) connects ten chapters to the existing district events. Crowns light windows and unlock ten editable designs. After a Downtown debut, take the show on tour. Ten crowns unlock a shared encore and a replayable ending.

- Pin a destination, switch dance inputs, practise double arrows and resume a solo dance after a count-in. Boss wins have individual endings.
- Try three optional field stops, grow a rooftop garden from the floor design and keep local family turn scores on the poster.
- Restore missing dance prizes without paying coins twice. Travel accepts every hair colour. WebXR checks for another tab before inserting a copy and previews the windows on the selected ticket.
- Find the launch button above advanced VR settings. Short steering taps register between desktop frames. Headset driving stays disabled.
- See the [edition guide](docs/EDITIONS.md) and [test evidence](docs/FERRY_CHECKS.md).
- Pull requests now run the syntax, WebXR and browser checks before review.
- The full WebXR emulator suite ran on a hardware GPU for the first time: 724 of 725 checks passed. The one failure, a paused battle clock that crept on real sound devices, is fixed. See the [record](docs/FERRY_CHECKS.md#hardware-gpu-run-and-release--26-december).

### Not yet verified

- PS4 Pro, a phone in portrait and landscape, Quest 2 and a newer Quest have not been tested. Use the
  [device review worksheet](docs/DEVICE_REVIEW.md) to record them.
- No first-time player sessions have been observed. The automated campaign checks inject note judgements
  and seed crowns, so they do not measure difficulty or unaided discovery.
- The WebXR edition stays an alpha at 0.9.0 with headset driving disabled.

## [1.0.0] - 2026-12-26

The first stable release. It is the 1.0.0-rc.16 build with the version number changed: no gameplay, save
format or online message changes.

### Not yet verified

- PS4 Pro (controller and pointer), a phone in portrait and landscape, and Meta Quest headsets have not
  been tested. The automated checks run in desktop Chromium only.
- No first-time player sessions have been observed.
- The VR edition stays an alpha at 0.9.0 with headset driving disabled.

### Added

- VR 0.9.0 "Hand tracking, accessibility and performance": settings in four pages with a calm mode,
  larger text, high-contrast arrows, captions for sounds, one-handed play, a seat height setting and a
  lower-detail mode; experimental hand tracking, off by default. See `vr/CHANGELOG.md`.

## [1.0.0-rc.16] - 2026-12-25

Published build combining the rc.15 fixes, rc.16 controls and early activities from the [Block Party plan](docs/BLOCK_PARTY.md). Physical testing is pending.

### Fixed

- A story win now grants its outfit piece and coins before the results screen. The goal points to the first missing crown across all districts. The profile counter uses all 50 outfit pieces.
- Walking taps route around solid blocks. Changing a block recalculates the path. Switching players disconnects online play. Each player opts in individually, including on devices with the old shared switch.
- Guest dances use the selected rival's home track in both editions. New tap bests stay separate from lane rankings.

### Added

- Quick play, scrollable help, portrait controls, a district dance studio, practice with timing feedback, solo pause and restart, captions, calm battles and separate sound levels.
- Town map, passport, trophies, light workshop, Downtown Block Party, family relay, championship, driving test, companion puzzles, posters, city photos and sky options.
- Six optional field questions, links from Academy lessons, a fictional festival budget and local copies of shared progress between 2D and VR.
- City and travel browser regressions under `tests/`.

## [1.0.0-rc.14] - 2026-12-17

A security fix for online play in the 2D game. Nothing else in the 2D game changes.

### Security

- The game's own signature check could be skipped. It remembered its answer in a field on the
  message, and a relay could send a message with that field already filled in. The check now trusts
  only a mark that cannot arrive in a message. A dishonest relay could have used this to forge
  leaderboard rows, build codes and room hosts.
- Leaderboard rows had a second way round the check: a "checked" flag inside the message content was
  believed. Fields the game sets itself are now reset on every message that arrives.
- Dance rooms: after a game, a player's message carried the host's next song beside the score from the
  song just danced. When the next song was shorter, other players refused the message, the player
  dropped out of the room list and the team goal could not finish. A score is now always sent with
  the song it was earned on, and the next song travels with the next start. Guests see the host's
  new choice when the rematch starts.
- `tests/crypto-check.js` sends a forged "already checked" message and fails if it is accepted.
- Both problems were found while building and reviewing online play for the VR version. Known limit,
  unchanged: in a dance room only hosts and newly seen players have every message checked.

### Changed

- The parents page now says plainly that room and build codes are not secret, and describes what
  the VR version sends when its online play is on.

### Added

- The landing page and README link to the VR version (alpha), which lives in `vr/` with its own
  version and changelog ([vr/CHANGELOG.md](vr/CHANGELOG.md)). VR releases since rc.13:
- VR 0.2.0 "Downtown complete": all four Downtown rivals, the DJ Zone event, deliveries on foot,
  the wardrobe and shop, and three players.
- VR 0.3.0 "Downtown places": the miner's hut, buried chest, two-key vault, Lightning kiosk,
  notice board and Copycat Cody as hands-on games.
- VR 0.4.0 "Block Academy": all six courses of seven lessons with their mini-games, taught on a
  board beside Professor Block.
- VR 0.5.0 "Districts two to four": Sunset Shore, Frosty Harbour and Lightning Hills in VR, with
  travel by fade through Captain Coral's guide, tours of locked districts, events on foot and a
  node that can be carried between districts.
- VR 0.6.0 "Vehicles (experimental, computer only)": the parked cars can be driven slowly on a
  computer screen, off by default. Driving inside a headset is locked until it has been tried on a
  real headset.
- VR 0.7.0 "Districts five to ten": Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley,
  Coral Deep and Star Station in VR. Battle effects are calm: nothing flashes or shakes.
- VR 0.8.0 "Online": dance rooms, leaderboards and build visiting by friend code in VR, playing
  together with the 2D game. Off by default, behind the same ask-a-grown-up notice.

## [1.0.0-rc.13] - 2026-12-13

Six places to visit in Downtown, each a small game with a Bitcoin idea inside it and no lesson attached.

### Added
- Buried treasure. Digger Dee buries 20 coins and shows four secret words once. Only the right words in the right order dig the chest up again, and any player on the device who knows them can do it. Giving up loses the chest for good.
- Copycat Cody, a trickster who turns up once a day in most districts with one of three offers. Saying no is praised, and three refusals earn the title Scam Spotter. Saying yes costs up to ten coins, or the buried chest if you tell him the words.
- Miner's hut. Roll a number at or under the target to find a block, twelve rolls a day. The target gets harder when blocks come quickly and easier when they come slowly. A found block pays coins and goes to your node.
- Halving festival. Every 20 blocks your node has checked, up to 60, the hut's pay per block halves (8, 4, 2, 1) and you get ten building blocks.
- Two-key vault. Opens once a day for five coins if two of three keys are present: you, a companion, and your node standing in Downtown.
- Lightning kiosk. Snack Stan sells five building blocks for three coins. The normal way adds a one-coin fee and a three-second wait. Open a lane with twelve coins and every buy is instant and free until you close it and get the rest back.
- Notice board. Three notes, one with a forged stamp. The first three found each day pay two coins.
- Node neighbours. A build shared by code now carries its maker's node, and the visitor sees it with its chain height.

### Changed
- The build message has a new optional field, `nd`. Older versions ignore it.
- The buried chest is stored for the device, not for one player, so that the words are what unlocks it.

## [1.0.0-rc.12] - 2026-12-13

A pass that ties the two halves of the game together: ideas from the academy now show up in ordinary
play, without a lesson attached.

### Added
- My node. A small machine stands near the start in Downtown. Every battle, event or delivery won sends it a block, up to twelve waiting. Open the node to accept or reject each block: about one in three breaks a rule (a reward of 500 instead of 50, a link to the wrong block, or an unsigned payment). A wrong call explains what to look at and lets you try again.
- The node can be carried and put down anywhere, in any district. It is saved with the player.
- Checking blocks pays no coins, on purpose. The chain height grows, with a message at 10, 25, 50 and 100 blocks.
- Delivery fees. Before each delivery, pick no fee, 2 coins or 5 coins. A bigger fee gives 30 or 60 percent more time.
- A coin limit: no player can hold more than 21 million coins, and the node screen says so.

### Changed
- Starting a delivery now opens the fee choice first.
- The word "coins" stays. The node screen mentions once that grown-ups call the smallest piece of a bitcoin a sat.

## [1.0.0-rc.11] - 2026-12-13

### Added
- Tenth district, Star Station, reached by ferry after the Pearl Crown. It is the fifth district built around Bitcoin: a station in orbit with dishes, stars, shooting stars, floaty low-gravity driving and its own song.
- Block fill event with Tally Tess: ten payments are waiting, each showing its fee, and the block fits six. Pick six that add up to at least 38 sats in 70 seconds to win the Moon Boots. Filling the block with low fees ends the round with an explanation and no prize.
- Space mail deliveries with Rocket Rita.
- Four new rivals, Orbit Opal, Satellite Sid, Halley Height and the boss Commander Cosmos, with a new twist: the arrows spin as they fly, so the column matters more than the shape.
- A new outfit: Space Helmet, Star Visor, Space Suit, Moon Boots and the Star Crown, with its own wardrobe tab.
- Block Academy Course 6, "The bigger picture": counting in blocks, why blocks stay small, a node at home, code anyone can read, spotting scams, what Bitcoin is not good at, and good money habits. Each lesson ends with a note for grown-ups. Finishing it earns the Star Cape and the "Block Grandmaster" label.
- Two new mini-games in Course 6: jump ahead 210,000 blocks at a time and watch the reward halve, and decide whether each of four messages is a scam.
- Freeplay lists forty songs.

### Changed
- The academy's course tabs now show short labels ("Course 1" to "Course 6"). The full course name is on the line under the lesson list.

## [1.0.0-rc.10] - 2026-12-13

### Added
- Ninth district, Coral Deep, reached by ferry after the Fire Crown. It is the fourth district built around Bitcoin: an underwater city with glass buildings, coral, rising bubbles and its own song.
- Backup dive event with Diver Dara: collect the twelve words of a backup in order, one to twelve, in 80 seconds to win the Fins. Words reached out of order do not count.
- Snack deliveries with Kelp Kim.
- Four new rivals, Seed Sasha, Pool Pablo, Invoice Ivy and the boss Admiral Entropy, with a new twist: bubbles float up across the arrows.
- A new outfit: Diver Cap, Dive Mask, Wetsuit, Fins and the Pearl Crown, with its own wardrobe tab.
- Block Academy Course 5, "Using it wisely": mining pools, where secrets come from, paying with a code, earning it, Bitcoin around the world, rules of the land, and thinking for yourself. Each lesson ends with a note for grown-ups. Finishing it earns the Laurel Wreath and the "Block Guardian" label.
- A new mini-game in Course 5: roll dice six times to see why a secret has to be random.
- Freeplay lists thirty-six songs.

### Changed
- The academy screen has five course tabs, and its description and disclaimer are on separate lines.
- The Special wardrobe tab holds eleven items in a tighter grid.
- The district vote now asks about a tenth district: Star Station, Rooftop Gardens or Jungle Falls. It uses a new tag (`btg1:v:d9`), so earlier votes are not carried over.

## [1.0.0-rc.9] - 2026-12-13

### Added
- Eighth district, Volcano Valley, reached by ferry after the Sun Crown. It is the third district built around Bitcoin, with dark rock, glowing lava stones, rising embers and its own song.
- "Six confirmations" event with Confirm Cora: reach six numbered beacons in order in 85 seconds to win the Lava Boots. Beacons reached out of order do not count.
- Ice deliveries with Geyser Gus.
- Four new rivals, Hash Harriet, Confirm Connor, Multisig Milo and the boss Baroness Blockheight, with a new twist: the arrows shake when the ground rumbles.
- A new outfit: Lava Hat, Heat Goggles, Ash Coat, Lava Boots and the Fire Crown, with its own wardrobe tab.
- Block Academy Course 4, "Looking closer": fingerprints for data, waiting for confirmations, looking a payment up yourself, two keys out of three, no reset button, why prices rise, and thousands of other coins. Each lesson ends with a note for grown-ups. Finishing it earns the Graduate Sash and the "Block Legend" label.
- A new mini-game in Course 4: change a word by one character and watch its fingerprint change completely. The fingerprints are real SHA-256 values computed on the device.
- Freeplay lists thirty-two songs.

### Changed
- The academy screen has four course tabs.
- The district vote now asks about a ninth district: Coral Deep, Rooftop Gardens or Jungle Falls. It uses a new tag (`btg1:v:d8`), so earlier votes are not carried over.

## [1.0.0-rc.8] - 2026-12-13

### Added
- Seventh district, Desert Circuit, reached by ferry after the Sky Crown: a racing oasis with sand, cactuses, palms, more parked cars and its own song. Deliveries run on the short clock, as in Lightning Hills.
- Flag rally event with Rally Rosa: grab ten flags on the roads in 60 seconds, best by car, to win the Driving Shoes.
- Cold juice deliveries with Melon Mel.
- Four new rivals, Drift Dina, Turbo Tariq, Mirage Mira and the boss Duke Dune, with a new twist: a band of sandstorm drifts up and down across the arrows.
- A new outfit: Racing Helmet, Desert Scarf, Racing Suit, Driving Shoes and the Sun Crown, with its own wardrobe tab.
- Freeplay lists twenty-eight songs.

### Changed
- Menus that had run out of room now page. The district guide shows six cards at a time with arrow buttons, the wardrobe shows eight tabs in a row that slides, and the Freeplay list shows twenty numbered songs and scrolls with the selection.
- The district vote now asks about an eighth district: Volcano Valley, Rooftop Gardens or Jungle Falls. It uses a new tag (`btg1:v:d7`), so earlier votes are not carried over.

## [1.0.0-rc.7] - 2026-12-13

### Added
- Sixth district, Cloud Harbour, reached by ferry after the Neon Crown. It is the second district built around Bitcoin, with a sky theme, drifting cloud shadows and its own song.
- Block relay event with Relay Rae: carry a newly found block to eight nodes in 75 seconds to win the Wind Boots.
- Airmail deliveries with Airmail Abe.
- Four new rivals, Genesis Gia, Halving Hank, Hodl Holly and the boss Captain Consensus, with a new twist: the wind makes the arrows sway.
- A new outfit: Aviator Cap, Sky Goggles, Flight Jacket, Wind Boots and the Sky Crown, with its own wardrobe tab.
- Block Academy Course 3, "In the real world": where Bitcoin came from, the ten-minute clock, sats, your keys or someone else's, a fresh address each time, energy and mining, and rules that are hard to change. Each lesson ends with a note for grown-ups. Finishing it earns the Block Medal and the "Block Captain" label.
- A new mini-game in Course 3: blocks are arriving too fast or too slow, and the player chooses whether the puzzle should get harder or easier.
- Freeplay lists twenty-four songs.

### Changed
- The academy screen has three course tabs, the district guide shows six cards and the wardrobe has eight tabs.
- The district vote now asks about a seventh district: Desert Circuit, Rooftop Gardens or Jungle Falls. It uses a new tag (`btg1:v:d6`), so earlier votes are not carried over.

## [1.0.0-rc.6] - 2026-12-13

### Added
- Fifth district, Neon Night, reached by ferry after the Block Crown: a city after dark with neon signs, its own song and a soft pool of light around the player.
- Sign rush event with Sparky Sue: switch on nine dark signs in 65 seconds to win the Glow Kicks.
- Noodle deliveries with Noodle Nia.
- Four new rivals, Flicker Finn, Glow Gwen, Laser Leo and the boss Empress Aurora, with a new twist: the arrows flash with the beat.
- A new outfit: Glow Cap, Light Specs, Light-Up Jacket, Glow Kicks and the Neon Crown, with its own wardrobe tab.
- Freeplay lists twenty songs.

### Changed
- The district guide shows five cards and the wardrobe has seven tabs.
- The district vote now asks about a sixth district: Cloud Harbour, Rooftop Gardens or Jungle Falls. It uses a new tag (`btg1:v:d5`), so earlier votes are not carried over.

### Fixed
- The landing page footer showed version 1.0.0-rc.3 after two later releases. The page now takes the version from the VERSION file, and the release and deploy checks fail if the page shows a different one.

## [1.0.0-rc.5] - 2026-12-13

### Added
- "Exit to home page" in the pause menu. It saves progress, leaves any dance room, closes the online connection and opens the landing page.
- A "Home page" button on the title screen, also on the X key and the Circle button.
- "What's new" in the pause menu, so the release notes can be read again at any time.

### Changed
- The pause menu has twelve entries in two columns of six.

## [1.0.0-rc.4] - 2026-12-12

Hardening release. It fixes the findings of an adversarial review (three independent reviewers:
hostile network and child safety; cryptography, keys and saved data; pipeline, claims and teaching).

### Security
- The game now checks the id and signature of incoming messages itself instead of trusting the relay, for leaderboard rows, codes, room hosts and new room members.
- Dance rooms: a guest follows the first host it sees and nobody else. A stranger who learns the room code can no longer start songs, change the song or twist, or raise the round number. A second key claiming to be host produces a warning and stops songs from starting. Rooms list at most twelve other players, and a room song can always be left with the pause button.
- Team-goal coins can no longer be granted from outside: the player's own score has to reach their share of the goal.
- A song forced on a player in a room or by a code no longer sets a record for a song they have not unlocked.
- Build and challenge codes: if more than one key has published under a code, the player is shown each one and chooses, oldest first. Before, the newest silently won, so a stranger could replace a friend's build.
- The open build gallery is removed. Builds are reached only by friend code, visiting is look-only, a visited build can no longer bury the arrival point (and a visit can always be left from the menu), and builds are limited to 600 blocks inside the map border.
- Flooding: bounded tables for leaderboards, votes, reactions and rooms, at most 300 processed events a second per connection, and lists that are rebuilt a few times a second instead of on every message.
- Links: `?relay=` accepts at most four `wss://` addresses and never breaks the page. On the published site a link-supplied relay connects to nothing until the player agrees. `?ns=` and `ws://localhost` work only from a local copy.
- Only checked values leave the device. Name, look, companion, scores and block lists are rebuilt from validated numbers, so an edited save can no longer publish text.
- Keys: a damaged stored key is replaced, and browsers without a secure random source now mix timing and input events into new keys.
- The test hook `window.__bg`, which exposed the signing key to scripts on the page, exists only in a local copy of the game.
- Release pipeline: the job that can write to the repository no longer installs or runs anything from npm. Checks run in a separate read-only job that installs one package, pinned with an integrity hash, with install scripts off. The site is deployed only after the same checks pass.

### Fixed
- Saved data that cannot be read is no longer overwritten. It is copied to a backup key first, and the player is told.
- A save from a newer version is opened read-only and left byte for byte as it was.
- Two tabs playing different players no longer overwrite each other's progress.
- The player is warned when the browser refuses to save (storage full or blocked) instead of losing progress silently.
- Damaged quests, seasons, settings, companions and other fields can no longer make a player impossible to enter or freeze a screen. Any error while entering a player returns to the player list.
- Leaving a visited build clears the tour flag, and the block counter no longer changes while visiting.
- The break reminder now counts time in dance rooms, Freeplay and lessons.

### Changed
- Deleting a player sends a deletion request for what that player published. Relays are run by others and may not honour it.
- The online notice now lists everything that is sent: name, look, companion, scores, vote, shared builds, reactions and dance-room activity, and says that anyone can read it.
- The vote screen says the result is a guide for the makers.
- Academy: the key-safety note now says to practise a restore on your own wallet device and never on a website, and that a two-of-three setup needs a backup of its wallet description as well as the words. Notes now mention that combining chunks reveals common ownership, that a confirmed payment cannot be taken back, that a fee set too low can leave a payment waiting for days, and that a Lightning wallet needs its own backup.
- Estonian wording corrected in lessons one and four, and in the mining mini-game.
- "Team goal missed. Try a rematch!" became "Team goal not reached this time. Rematch?".

### Removed
- The open build gallery and its weekly listing. Sharing and visiting by code, the weekly theme on a shared build, and reactions remain.
- Automatic tagging of pre-0.8 versions in the release workflow.

### Known limits
- Short codes travel in the clear. A stranger who learns one can still spoil a room (fill it or trigger the two-hosts warning) or publish a second build under the same code, which the chooser then shows.
- Leaderboard scores, reactions and votes can still be inflated by someone creating many keys.
- GitHub Actions are pinned by version tag, not by commit hash.
- Still not run on a real PS4 or PS4 Pro.

## [1.0.0-rc.3] - 2026-12-12

Security hotfix found by an adversarial review of the project.

### Security
- Fixed: a stranger could put arbitrary text on another player's screen through the build gallery. A shared build whose block list was not a real list, but an object with a text "length", passed validation, and the gallery printed that text as the block count. Shared builds and player looks must now be real lists of the exact shape expected, and the count is always shown as a number. Affected versions: 0.12.0 to 1.0.0-rc.2, only with online play switched on.

## [1.0.0-rc.2] - 2026-12-12

Second release candidate for 1.0.0.

### Added
- Fourth district, Lightning Hills, reached by ferry after the Frost Crown and built around Bitcoin: a payment rush (collect ten waiting payments to fill a block), lightning deliveries on a short clock, three rivals and a boss whose arrows speed up the better you dance, its own song and five outfit pieces.
- Block Academy Course 2, "Going deeper": seven lessons on spendable chunks and change, fees and the waiting room, nodes, the halving, safe key storage, Lightning, and privacy and scams. Each lesson ends with a "For grown-ups" note giving the proper term and a practical tip. It opens once Course 1 is finished and earns the Scholar Gown.
- Two new mini-games: the fee market (pick a fee and see whether you get into the block) and a payment channel (open, pay five times instantly, close).
- A sixth wardrobe tab for Lightning Hills, and the Scholar Gown under Special.
- District guide at the ferry: a card for each district with its map, what is in it, outfit progress and how to unlock it. Open districts can be travelled to directly.
- Look-only tours of locked districts: walk and drive around, with rivals, events, the academy, building and quest progress switched off until the district is unlocked.

### Changed
- The academy screen has two course tabs.
- Captain Coral now opens the district guide instead of sailing to the next district.
- Freeplay lists sixteen songs.
- The parents page and the academy study plan describe both courses.

## [1.0.0-rc.1] - 2026-12-12

Release candidate for 1.0.0. It becomes 1.0.0 once it has been played on a real PS4 Pro.

### Added
- Third district, Frosty Harbour, reached by ferry after winning the Shell Crown: slippery roads and ice to slide on, three rivals and a boss whose battles have snow gusts that hide the arrows for a moment, a lantern run, hot cocoa deliveries, its own song and five outfit pieces.
- Block Academy: seven short lessons on how Bitcoin works, each with a question, plus a mining mini-game. Professor Block is in Downtown and Frosty Harbour. Finishing all seven earns the Orange Hoodie. See `docs/BITCOIN_ACADEMY.md`.
- Wardrobe tabs (Downtown, Sunset Shore, Frosty Harbour, Shop, Special), so every outfit piece, including season items, can be switched on and off in one place.
- Freeplay and leaderboard practice now unlock a song when its rival has been beaten in the story.
- Save format version with repair on load: old, incomplete or damaged saves load and play. See `docs/FORMATS.md`.
- `?ns=` address option that selects a separate online namespace for testing.
- `tests/real-relay-check.js`, and a results table for the public relays in `docs/ONLINE.md`.
- A section about the academy on the parents page.

### Changed
- Online play was run against the real public relays for the first time and works. The default relays are now relay.primal.net, relay.ditto.pub and relay.coinos.io; nos.lol was removed because it could not be confirmed.
- The ferry now cycles through every unlocked district.
- The district vote moved on to the next district: Neon Night, Rooftop Gardens or Jungle Falls. Earlier votes are not carried over.
- The static parts of the in-game display are drawn once and reused, cutting script time per frame by roughly 10 to 15 percent in testing.
- The title screen uses the same font and weight as the landing page.
- An error in one frame no longer freezes the game.
- The release workflow accepts pre-release versions and marks them as pre-releases.

### Fixed
- Estonian wording in lesson one of the academy.

### Not yet verified
- Nothing has been run on a real PS4 or PS4 Pro.

## [0.14.0] - 2026-12-12

### Added
- Seasons: three free tracks (Sparkle, Thunder, Bloom) with four rewards each, earned by playing. Each has two new outfit pieces. Seasons rotate every six weeks but never close, and the player can make any of them the active one.
- Settings screen: sound volume, arrow speed, high contrast arrows and the break reminder.
- Break reminder: a gentle prompt after 45 minutes of play by default, adjustable to 30 or 60 minutes or off.
- Parents page on the site, in English and Estonian, covering what the game stores, what online play sends and the care features.

### Changed
- The pause menu is now two columns with ten entries, adding Season and Settings.
- Text measuring is cached, which reduces work per frame on slow devices.

### Fixed
- A naming clash found during testing that would have stopped car tag, the build race and district event wins from finishing. It was never released.

## [0.13.0] - 2026-12-12

### Added
- Car tag at Marshal Max in Downtown: a 75 second round against three bot drivers who follow the road grid. Touching another car passes "it" on, and the least time as "it" wins. Pays 20, 10 or 5 coins by place.
- Build race at Foreman Flo by the park: copy a three by three block pattern onto a marked plot before two rival builders finish. Blocks are lent if you are short and the plot is restored afterwards. Pays 20, 10 or 5 coins by place.
- District vote under Online: choose between Neon Night, Rooftop Gardens and Frosty Harbour for the third district. One vote per player, changeable, with a live tally.
- Winning car tag or the build race counts towards the "win a district event" quest.

### Changed
- The Online menu has nine entries; "Vote for the next district" is new.
- Votes are a new message type (`btg1:v:d3`).

### Notes
- Car tag is against bots only. Playing it between real players would need live position updates, which the relay design does not provide.
- The vote has no closing date yet, so no winning district is announced in this release.

## [0.12.0] - 2026-12-12

### Added
- Build gallery under Online: lists recently shared builds with the builder's preset name, district, block count and reactions, and lets you visit one or enter a code.
- Weekly building theme chosen from a fixed list of eight. Builds shared during the week carry the theme.
- Four preset reactions (Cool, Clever, Funny, Huge) that a visitor can leave on a build, one per visitor.
- Builder kit in the wardrobe: colour blocks, glass and lamps, bought with coins. Change block type with T, Triangle or the chip above BUILD.
- Photo mode in the pause menu: hides the display until the next button press.

### Changed
- Shared builds are also tagged for the gallery and carry their code, week and theme. Reactions are a new message type (`btg1:x:<code>`).
- Builds that use the new block types cannot be opened by versions before 0.12.0.
- The Online menu's "Visit a build" entry is now "Build gallery". The wardrobe's bottom row is Companions, Builder kit, Change look and Close.

## [0.11.0] - 2026-12-12

### Added
- Six original companions earned through play: Boxel (an S grade), Pip (10 deliveries), Sprout (100 blocks placed), Disco (the Groove Crown), Snips (the Shell Crown) and Comet (a weekly quest).
- The chosen companion follows the player in the city, dances along in battles and appears on the player card, in the wardrobe and in dance rooms.
- Companions screen, reached from the wardrobe, showing owned companions and how to earn the rest with progress.
- Lifetime counters for deliveries, blocks placed, S grades and weekly quests.

### Changed
- The wardrobe's bottom row is now Companions, Change look and Close. Switch player stays in the pause menu.
- Online messages carry an optional `p` field with the sender's companion. Older versions ignore it.
- Companions are not drawn at the lowest detail level in the city.

## [0.10.0] - 2026-12-12

### Added
- Room twists chosen by the host: fast arrows, mirror and fading arrows.
- Team goal: an optional co-op mode where the room's combined score must pass a target. Reaching it pays 10 coins to each player.
- Six preset emotes that appear next to a player's name in the room.
- Medals for the top three after a song, and a Rematch button for the host.

### Changed
- Room state messages carry four optional fields (`m` twist, `t` team goal, `e` emote, `ec` emote counter). Players on 0.8 and 0.9 can still join; they play without the twist.
- Room changes are batched so a player sends at most one message every two and a half seconds outside song starts.

## [0.9.0] - 2026-12-12

### Added
- Daily and weekly quests drawn from a fixed pool, paying coins and blocks. Quests rotate by the local date and nothing is lost when one is missed.
- Grades from C to S after every song, kept per song.
- Groove rating built from the best score on each song, shown in the pause menu, Freeplay and on player cards.
- Freeplay: replay any song from the pause menu without going online.
- Quest counter on the in-game display and a Quests screen in the pause menu.
- Release workflow that tags and publishes a GitHub release for the version in the `VERSION` file.
- Phased roadmap in `docs/ROADMAP.md`.

### Changed
- The online client now reads relay replies: it pauses writing to a relay that answers rate-limited, stops writing to one that keeps refusing, gives up on one that cannot be reached, and tells the player when no relay is reachable.
- The maximum score per song is now exact, which tightens leaderboard validation.
- The pause menu lists Resume, Quests, Freeplay, How to play, Online, Language and Switch player.

### Notes
- Git tags exist for 0.1.0, 0.2.0 and from 0.8.0 on. GitHub refused tags for 0.3.0 to 0.7.0, so those entries link to their commits.

## [0.8.0] - 2026-12-12

### Added
- Online play over the Nostr protocol, off by default and switched on under MENU, then Online.
- Leaderboards and practice mode for all eight songs.
- Dance rooms: create a room, share the five-digit code, and everyone dances the same song while scores are compared.
- Challenge codes: publish your best score on a song for a friend to beat.
- Build codes: share the blocks you placed in a district and visit a friend's build.
- Points in every dance battle, with a personal best per song.
- A "What's new" screen shown once after each update, and the version number on the title screen.
- `net.js`: SHA-256, BIP-340 Schnorr signing and a small Nostr client in plain ES5, with no BigInt.
- "What's new" and "For parents" sections on the landing page.

### Changed
- The pause menu has a new Online entry.

### Security and privacy
- Incoming online data is validated strictly and only preset names, looks and numbers are ever shown. There is no free text.
- Each player gets a random signing key that stays in the browser's storage.

## [0.7.0] - 2026-12-12

### Added
- Pause menu (P, Esc, Options or the MENU button) with resume, rules, language and switch player.
- Automatic pause when the browser tab is hidden.
- Delete a player from the player screen, with confirmation.
- Placed and broken blocks are saved per player and district.

## [0.6.0] - 2026-12-12

### Added
- Second district, Sunset Shore, reached by ferry after winning the Groove Crown: three rivals and a boss with double arrows, a shell hunt, ice cream deliveries, its own song and five outfit pieces.
- Sharp rendering at the screen's own resolution, with automatic reduction of resolution and effects on slow devices.
- New city art: building walls and shadows, kerbs, crossings, trees, palms, foam, detailed cars, confetti.

### Changed
- Districts are data driven. The wardrobe lists both districts' prizes.

## [0.5.0] - 2026-12-12

### Added
- Estonian translation of the whole game, with a language switch.
- Three player profiles per device.
- Character creator and the wardrobe at Stylist Sky with five purchasable extras.

### Changed
- Rival prizes are now the neon cap, star shades and comet jacket.

## [0.4.0] - 2026-12-12

### Changed
- Redesigned in-game interface: floating HUD cards, icon buttons, prompts, minimap frame and new title, help, battle and result screens.

## [0.3.0] - 2026-12-11

### Added
- Estonian on the landing page.
- GitHub Pages deployment workflow.

### Changed
- Redesigned landing page.

## [0.2.0] - 2026-12-11

### Added
- Landing page with goal, rules and controls.
- In-game How to Play screen.

## [0.1.0] - 2026-12-11

### Added
- First playable version: a blocky city with building, driving, pizza deliveries, rhythm dance battles and the Shrinking Dance Floor.

[4.1.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v4.1.0
[4.0.1]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v4.0.1
[4.0.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v4.0.0
[3.0.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v3.0.0
[2.0.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v2.0.0
[1.0.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0
[1.0.0-rc.13]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.13
[1.0.0-rc.12]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.12
[1.0.0-rc.11]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.11
[1.0.0-rc.10]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.10
[1.0.0-rc.9]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.9
[1.0.0-rc.8]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.8
[1.0.0-rc.7]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.7
[1.0.0-rc.6]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.6
[1.0.0-rc.5]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.5
[1.0.0-rc.4]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.4
[1.0.0-rc.3]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.3
[1.0.0-rc.2]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.2
[1.0.0-rc.1]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v1.0.0-rc.1
[0.14.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.14.0
[0.13.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.13.0
[0.12.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.12.0
[0.11.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.11.0
[0.10.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.10.0
[0.9.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.9.0
[0.8.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.8.0
[0.7.0]: https://github.com/okaynowhat/Blocktown-Groove/commit/1a9c94b
[0.6.0]: https://github.com/okaynowhat/Blocktown-Groove/commit/311f578
[0.5.0]: https://github.com/okaynowhat/Blocktown-Groove/commit/526687b
[0.4.0]: https://github.com/okaynowhat/Blocktown-Groove/commit/ffc82a4
[0.3.0]: https://github.com/okaynowhat/Blocktown-Groove/commit/97c063d
[0.2.0]: https://github.com/okaynowhat/Blocktown-Groove/tree/v0.2.0
[0.1.0]: https://github.com/okaynowhat/Blocktown-Groove/tree/v0.1.0
