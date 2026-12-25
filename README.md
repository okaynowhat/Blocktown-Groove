# Blocktown Groove

Branch preview 1.0.0-rc.16. See the [integration plan and playtest route](docs/BLOCK_PARTY.md), [CHANGELOG.md](CHANGELOG.md), [docs/ROADMAP.md](docs/ROADMAP.md), [docs/ONLINE.md](docs/ONLINE.md), [docs/FORMATS.md](docs/FORMATS.md) and [docs/BITCOIN_ACADEMY.md](docs/BITCOIN_ACADEMY.md).

An original browser game: a blocky open city where you build, drive and win dance battles.
The game is `play.html` plus `net.js` (online play); `index.html` is a landing page with the rules in English and Estonian, plain ES5 and Canvas 2D, no dependencies, so it can
run in old console browsers such as the PS4 one.

## Try the branch

Open `play.html` and press **Q** to start or continue. Use **M** or **Menu → Town** for the map, passport, practice, comfort settings, workshop and field trips. Win a story dance to unlock **Block Party**. Design a light show, invite a defeated rival, bring the speakers from Pizza Pat to DJ Zone and earn a poster. Family relay takes two or three local profiles. The championship takes all ten crowns.

The preview includes a 2D game and a separate VR build. The Town activities run in 2D. Use **Move progress** in Town or on the VR start screen for a [limited manual copy](docs/FORMATS.md#town-and-local-progress-copies) into an empty slot. See [browser checks](tests/README.md#offline-browser-checks) for the automated route.

## Published game

Play online: https://okaynowhat.github.io/Blocktown-Groove/

Or open `play.html` in any browser. Rules are on the landing page and on the in-game help screen (H, Options or the HELP button).

| Action | Keyboard | Gamepad | Pointer (PS4 cursor, mouse, touch) |
|---|---|---|---|
| Move / drive | Arrows or WASD | Stick or D-pad | Click where you want to go |
| GO (talk, enter or leave car) | Enter or Space | Cross | GO button |
| Place block | B or Z | Square | BUILD button |
| Break block | X or C | Circle | BREAK button |
| Dance moves | Arrows or WASD | D-pad or face buttons | Click anywhere on the beat |

## VR version (alpha)

A separate WebXR version for Meta Quest headsets lives in [`vr/`](vr/) and is served at
https://okaynowhat.github.io/Blocktown-Groove/vr/ (open it in the Meta Quest Browser and press
"Enter VR"; it also runs on a desktop browser with keyboard and mouse). It has its own version,
changelog and releases (tags `vr-v<version>`, each with a zip of the static build that can be hosted
anywhere). Its ten districts and six Academy courses share content with 2D. Real headset validation is pending. See [vr/README.md](vr/README.md) and [vr/docs/](vr/docs/).

## Features

- English and Estonian, switchable on the title screen (EN / ET pill, L key or Triangle) and shared with the landing page.
- Up to three player profiles per device, each with its own dancer, coins and progress.
- Character creator: name, skin, hair, hair colour, shirt and trousers.
- Wardrobe at Stylist Sky: buy extras with coins, switch items on and off, change your look, switch player.

- Sharp rendering at the screen's own resolution, with automatic detail reduction on slow devices.

- Pause menu (P, Esc, Options or the MENU button) with resume, rules, language and switch player. It includes Exit to home page.
- Placed and broken blocks are saved per player. Players can be deleted on the player screen.

- Optional online play over Nostr with no game server: leaderboards, dance rooms by code, challenge codes and build codes. Off by default.

- Daily and weekly quests, grades from C to S, a groove rating and offline Freeplay.

- Party rooms: host-chosen twists, a co-op team goal, preset emotes, medals and rematch.

- Six companions earned through play, never bought.

- Builds shared and visited by friend code, with preset reactions, a builder kit with colour blocks, glass and lamps, and a photo mode.

- Car tag against bot drivers, a build race, and an online vote on the next district.

- Free seasons that never close, a settings screen, a break reminder and a parents page.

- Ten districts: Downtown, Sunset Shore, Frosty Harbour, Lightning Hills, Neon Night, Cloud Harbour, Desert Circuit, Volcano Valley, Coral Deep and Star Station.
- A node of your own: every win sends it a block to accept or reject, and you can carry it to wherever you build.
- Deliveries with a fee choice: pay a few coins for more time.
- Six places in Downtown, each a small game: buried treasure with secret words, Copycat Cody the trickster, the miner's hut, a two-key vault, the Lightning kiosk and a notice board of forged stamps.
- Block Academy: six optional courses of seven short lessons on how Bitcoin works, with mini-games and notes for grown-ups.
- District guide at the ferry, with look-only tours of locked districts.

## Releasing

1. Update `VERSION` (for example `1.0.0` or `1.0.1-rc.1`), the `VERSION` constant in `play.html`, and add the entry to `CHANGELOG.md`.
2. Push to `main`. The Release workflow checks the three agree, runs the old-browser syntax check, then creates the tag and the GitHub release. It can also be started by hand from the Actions tab.

## First district goal

Beat three dance rivals (neon cap, star shades, comet jacket), survive DJ Zone's Shrinking Dance Floor, then challenge
The Groovemaster to collect all five outfit pieces. Pizza deliveries earn coins and blocks.
Progress is saved in the browser.
