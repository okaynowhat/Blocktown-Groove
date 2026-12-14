# Roadmap

A phased plan from Blocktown Groove VR 0.1.0 to parity with the 2D game. It is a plan, not a promise: no dates, and the sizes are rough guesses. Phases can change after the first real headset test, which has not happened yet.

Where things stand: 0.1.0 (2026-12-14, alpha) has Downtown, walking, block building, one dance battle (Sideways Sam), the player's node, saving, English and Estonian. It has been tested only in headless desktop Chromium and in the IWER emulator (an emulated Quest 3). It has never run on a real Meta Quest. The 2D game has ten districts, 40 songs, a six-course Block Academy (42 lessons with mini-games), deliveries with a fee choice, cars, district events, a wardrobe and shop, companions, quests, seasons, player profiles, six Downtown places and optional online play over Nostr. See [DESIGN.md](DESIGN.md) section 10 for what 0.1.0 leaves out and why.

## Principles for every release

These carry over from the 2D game's roadmap and from the VR comfort rules.

- **Comfort rules are binding** (DESIGN.md section 2). A feature that cannot meet them does not ship in that form.
- **Honest about devices.** Nothing is described as working on a headset until someone has tried it on one. Every release notes what was and was not tested on a device.
- **Safe for children.** No free text, no typed names, no adverts, no trackers, no purchases, no pressure mechanics. No network access until the online phase, and then only as the 2D game does it.
- **Both languages.** Every new string ships in English and Estonian (the tests enforce it).
- **Same rules as 2D.** Where the 2D game defines a rule, a map, a chart or a message format, the VR app reuses it and a parity test compares the two.
- **Release checklist.** `npm run check` and `npm run e2e` pass, the relevant steps of the device checklist in [TESTING.md](TESTING.md) are done on a headset, the changelog has an entry, `vr/VERSION`, `vr/package.json` and `vr/CHANGELOG.md` agree.

## Overview

| Version | Goal | Scope | Done when | Main risk | Size |
|---|---|---|---|---|---|
| 0.1.1 | Device hardening | The first real Quest session and what it finds: pad height and reach, panel readability, haptics, audio delay, the wrist panel, the headset coming off. Replace the generous test budgets with ones set from device readings. Fix the open items below. | The device checklist passes on a Quest 2 and, if available, a newer headset; 72 fps holds at the start, in a street and in a battle; the numbers are written into the docs | Nobody has a headset to test on; results differ between headsets and between children and adults | Small |
| 0.2.0 | Downtown complete | Twirl Tina, Tiptoe Tony and the boss The Groovemaster; the DJ Zone event; deliveries on foot with Pizza Pat and the fee choice; the wardrobe and shop with Stylist Sky; player profiles; more than one song | A new player can play Downtown's whole story in VR; the save round trips and the chart of every Downtown rival matches the 2D game's in a parity test | Scope, and the `Game` class growing too large | Large |
| 0.3.0 | Downtown places | Miner's hut, buried chest with four secret words, two-key vault, Lightning kiosk, notice board, Copycat Cody, each as a hands-on toy | Each place can be finished with controllers only, with its rules unit tested against the 2D rules | Giving the four secret words without typing; rules copied rather than shared | Medium |
| 0.4.0 | Block Academy in VR | Six courses, 42 lessons as rooms, mini-games by hand | Every lesson and mini-game can be completed, seated or standing, in both languages | A lot of content to read in a headset; reading fatigue | Large |
| 0.5.0 | Districts two to four with travel | Sunset Shore, Frosty Harbour, Lightning Hills, travel between districts, their rivals, events and songs | A player can travel to and play each of the three districts and the save remembers progress in each | One new generator, palette and song per district; weather and slippery movement conflict with comfort | Large |
| 0.6.0 | Vehicles, with their own comfort design | Cars with a cockpit frame, seated only, speed and turning limits, opt-in | Ships only if device testing shows it is comfortable (below). Otherwise it does not ship and the roadmap continues without it. | Motion sickness | Medium, plus a test programme |
| 0.7.0 | Districts five to ten | Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep, Star Station | All ten districts playable and each checked against the comfort rules | Flashing lights, heights, low gravity and underwater scenes need comfort review | Very large |
| 0.8.0 | Online play | The same Nostr messages as the 2D game, so scores and rooms are shared; parent-gated as in 2D | A score from VR shows on the 2D leaderboard and the other way round, against a local relay, with online off by default | Breaking the "no network" promise; the parent gate inside VR | Large |
| 0.9.0 | Hand tracking, accessibility, performance | Hand tracking as an option, accessibility settings, a performance pass with enforced budgets | Every action in the input tables has a hand-tracking equivalent or a stated reason it has none; budgets are checked by tests | Latency and jitter of hand tracking against the 0.08 s timing window | Medium |
| 1.0.0 | Stable | A full device test pass; the save format frozen as the 2D game did at its release candidate | The whole device checklist passes on a Quest 2 and a newer headset with no open comfort failures | Hardware and browser changes; the device matrix | Small, but the test is long |

## Notes per phase

### 0.1.1: device hardening

The first headset session answers the questions this app cannot answer from a desktop. Expect to change numbers, not features. What still needs a real headset, all named in the code or docs as unverified:

- Pad height and reach (`VR_PADS` in `vr/src/game/padLayout.ts`). Reach is computed from assumed body sizes for a 140 cm child (eye 1.30 m, shoulder 0.15 m below it, arm 0.5 m), not measured. Check children and adults, standing and seated.
- Panel readability. Panel text is sized to at least 0.9 degrees of letter height at its reading distance, slightly under the usual guidance of about 1 degree. Check the wrist panel above all (2600 pixels per metre, read from 0.45 m), then the settings page, the node panel and Sam's panel, and the angle at which the node panel is tilted.
- The wrist panel's position on the grip (`attachWrist` in `vr/src/app/game.ts`).
- Haptics: the code uses `gamepad.hapticActuators[0].pulse`. If a Quest does not offer it, try the newer `vibrationActuator`.
- Audio delay: the code subtracts the browser's reported output latency. If hits feel early or late, add a measured offset or a setting.
- Foveated rendering is set to its maximum (`vr/src/xr/session.ts`); check the edges look acceptable, or lower it.
- A refresh rate: the code does not ask for one.
- The real Quest Browser's behaviour when the headset comes off, the Meta button is pressed, controllers are put down or one is off, and when the head goes into a wall (the logic is tested in the emulator only).
- Replace the generous budgets in `BUDGET` (`vr/test/e2e/run.mjs`) with limits set from real device readings.

Open items the developer reported, true today:

- Nothing tells a VR player to turn round if the battle has to face away from where they look (`findBattleSpot` may pick another direction; in VR the head is not turned).
- The two-tab conflict warning is only a toast. Consider a clearer, lasting notice.
- Panel text minimum is 0.9 degrees of letter height, slightly under the usual 1 degree guidance. Raise it if the device test finds text hard to read.
- Pad reach is computed from assumed body sizes for a 140 cm child, not measured on real people.

Process items for the same release that remain open: run the unit tests and build on pull requests, and add an e2e job to CI (the e2e budgets are enforced only when someone runs `npm run e2e`).

### 0.2.0: Downtown complete

The code is built around one rival and one district, so this phase starts with generalising: `RivalSpec` has a single id (`r1`), the save has `wins.r1` and `best.r1`, the song is a single pattern without a melody line, and `genDowntown` is the only generator. Plan for a save change: adding fields with defaults needs no new `fmt`; changing meanings does (`fmt: 2` with a migration). Before adding much more, split `Game` into smaller classes. Scope follows the 2D Downtown:

- Rivals Twirl Tina, Tiptoe Tony and the boss The Groovemaster, with the 2D game's difficulty, density and length for each, and their rewards.
- The DJ Zone event and the Stylist Sky shop and wardrobe, so coins finally have a use. Blocks already come from battle wins (5 each) and node milestones (10 at chain heights 20, 40 and 60).
- Deliveries on foot with Pizza Pat and the fee choice. Timers must be generous (no pressure mechanics) and must not move the player.
- Player profiles.
- More than one song: the 2D songs have a melody line that `stepVoices` does not play yet.

Done when: a fresh player can finish Downtown's story in VR, and parity tests cover every Downtown rival's chart.

### 0.3.0: Downtown places

Six places, each a small game with a Bitcoin idea inside it and no lesson attached, redone as hands-on toys: roll a number by hand at the miner's hut, bury and dig up the chest, hold two keys at the vault, open a lane at the Lightning kiosk, find the forged stamp on the notice board, and say no to Copycat Cody. The difficult one is the chest, whose four secret words must be chosen from a list instead of typed. Where a rule exists in the 2D game, share or mirror it and test it against `play.html`, not a copy typed by hand.

### 0.4.0: Block Academy in VR

Six courses of seven lessons (see `docs/BITCOIN_ACADEMY.md`) as rooms to walk into, with the mini-games played by hand. The volume of text is the issue: 42 lessons in two languages, read inside a headset. Each lesson should fit on one panel at a time, be doable seated, and keep the notes for grown-ups readable. Plan to measure how long a lesson takes in VR before building the rest.

### 0.5.0: districts two to four

Sunset Shore, Frosty Harbour and Lightning Hills, with travel (the 2D game uses a ferry). Travel in VR is a fade to the next district, never a moving vehicle. Each district needs its generator ported with a parity test, a palette, its rivals, boss and events, and a song. Draw calls and triangles per district go into the budget. Effects such as gusts or slippery ground must be reviewed against the comfort rules; where a 2D effect moves the player, VR should not.

### 0.6.0: vehicles

Driving is the classic cause of VR sickness, so this phase is a test programme first and a feature second. Design before code: a cockpit frame that stays fixed in the view, seated play only, hard limits on speed and on turning rate, no sudden acceleration, an opt-in setting that is off by default and described in plain words, and an easy way out.

It ships only if device testing shows it is comfortable. Proposed test (to be agreed before the work starts): adult testers first, several people with different sensitivity, repeated short sessions, a stop rule, and a simple comfort rating after each. If the result is not good, vehicles do not ship in VR, cars are replaced by something that needs no player motion (for example a fixed-route ride with a still frame), and later phases do not wait for it.

### 0.7.0: districts five to ten

Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep and Star Station. Review each against the comfort rules before porting: bright or flashing lighting (the no-flashing rule), heights and drops (no way to fall, no edges), heat and glow effects, underwater views, and Star Station, where the 2D game has floaty low-gravity driving that should not be ported as motion. Memory and the size of the script (now about 640 KiB) need watching as content grows.

### 0.8.0: online play

Leaderboards, challenge codes, dance rooms and friend-code builds, using the same Nostr messages and rules as the 2D game (see `docs/ONLINE.md` and `docs/FORMATS.md`), so scores and rooms are shared across both versions. This phase ends the "no network" property: the content security policy (`connect-src 'none'`) must be loosened, and only as far as needed. Online stays off by default and behind a parent gate as in 2D. The gate must work inside VR or be done on the flat start page before entering VR. No free text and no voice. A parity test compares message formats with the 2D game's, and the two-player run against a local relay from the 2D release checklist is repeated with a VR client.

### 0.9.0: hand tracking, accessibility and performance

Hand tracking is optional; Touch controllers remain supported. The `hand-tracking` feature is not requested today. The battle's perfect window is 0.08 s, so measure tracking latency before promising anything, and decide whether a hand-tracking mode needs wider windows. Accessibility items to plan: a volume setting, text size options, one-handed play, a reduced-motion setting, seated and wheelchair-friendly reach checks, colour-independent cues (already a rule) and a way to read sounds as text. The performance pass turns the 0.1.1 numbers into budgets that tests enforce.

### 1.0.0: stable

The version number means the full checklist has been passed on a real Quest 2 and a newer headset and nothing in the comfort rules is open. At that point the save format and the online message formats are frozen as the 2D game froze its own, with a document like `docs/FORMATS.md`.

## Deliberately not planned

- Voice chat, or any live audio from other people.
- Free text: no typed names, chat or comments, and no on-screen keyboard.
- Purchases of any kind, including paid random rewards or anything for sale inside the game.
- Adverts.
- Trackers and analytics. The app makes no network requests today and, even with online play, will send only the game messages.
- Accounts and sign-in.
- Submission to a headset store, for now. The app is a web page; a store brings review, age ratings, data declarations and a different update path. This can be revisited after 1.0.0 (see the questions below).

## Open questions for the owner

1. Is "Meta Quest is for ages 10 and up. Players aged 10 to 12 need an account set up by a parent." the right statement for your audience and region today? It is in the safety notice; the app does not check or enforce it.
2. Who has a Meta Quest 2 (and a newer headset) for the 0.1.1 test, who will run it, and may children be test players? Parental consent and a stop rule are assumed.
3. Should progress ever be shared between the 2D game and VR (for example through a build code), or stay separate? Today the two saves are separate.
4. When should the app move to its own repository? DEPLOY.md lists exactly what changes. The live parity tests need a copy of `play.html` after the move; the committed snapshot keeps the rest running.
5. Is a headset store a goal after 1.0.0? It changes the plan (review, ratings, data declarations).
6. Which of the 40 songs matter most for VR, and should VR use new songs instead? The synth plays a simple groove; the 2D melody lines are not ported yet.
7. Should deliveries in VR have timers at all, given the "no pressure" principle?
8. Is a desktop (keyboard and mouse) mode a permanent feature or a development aid? It costs effort in every phase.
9. Is a Quest 2 the lowest device you are willing to support, or should Quest 3 and newer be treated as the baseline once measurements are in?
10. Should the release workflow publish 0.x releases as pre-releases (it does today) all the way to 1.0.0?
