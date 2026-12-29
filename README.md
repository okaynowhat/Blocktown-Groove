# Blocktown Groove

Build a stage, drive the speakers across town and dance with your neighbours. Blocktown Groove is a free browser game in English and Estonian. You can play the whole campaign offline.

[Play the published game](https://okaynowhat.github.io/Blocktown-Groove/) · [Compare editions and source versions](docs/EDITIONS.md) · [For parents](https://okaynowhat.github.io/Blocktown-Groove/parents.html)

So far the game has been tried only in one desktop browser (Chromium), mostly by automated checks. It is built for the PS4 browser, but nobody has played it on a real PS4, phone, tablet or headset yet. [The checklist for that first evening](docs/GATE_A.md) is ready.

## What comes next

[Carnival Week](docs/CARNIVAL_WEEK.md) is the plan from here to 5.0.0: safe saves first (built in 4.2), then a first session on a real PS4 Pro, then a parade float to build and drive. It is a plan without dates, and nothing after 4.2 is in the game yet. What was decided about the smaller findings of the 4.0.0 review is in [docs/LOW_FINDINGS.md](docs/LOW_FINDINGS.md).

## The Night Line

After the Radio finale a call comes in from the old tram depot. Restore five night lines across the ten districts and decide who gets to the show and home again.

Open the game and choose **The Night Line** on the welcome screen or under **Menu → Town**. The first line connects Downtown and Sunset Shore. Build the pier stop, lay track in the route workshop, pick a departure and see who is in the city the next morning. One ride opens the **Line map** with three more lines to play in any order: a transfer that has to survive fog, a sign every rider can read, and a cargo run split over two trips. A fifth line and the closing ride, **First Light**, follow. Choose **Take turns** to pass one controller between a planner, a conductor and a performer. No wins, coins or online account are needed, and nothing on these routes changes your scores.

For a direct start open `play.html?night=1` and press **Q**. For a single offline file run `node scripts/night-preview.mjs` from the project root. It saves separately from the main game.

[Design and roadmap](docs/THE_NIGHT_LINE.md) · [District lines](docs/NIGHT_LINE_DISTRICTS.md) · [Shared turns](docs/NIGHT_LINE_FAMILY.md) · [First-time playtest](docs/NIGHT_LINE_PLAYTEST.md) · [Tracker #21](https://github.com/okaynowhat/Blocktown-Groove/issues/21)

## Blocktown Radio

Open the game, press **Q**, choose **Explore first** if prompted, then **M → Blocktown Radio**. Build a three-song show, take ten listener requests and host a rooftop or ferry finale. Each completed turn stays on your dancer’s profile. The WebXR start screen can preview and exchange a set card.

[Roadmap and playtest route](docs/BLOCKTOWN_RADIO.md) · [GitHub tracker #19](https://github.com/okaynowhat/Blocktown-Groove/issues/19) · [Block Party’s v2 targets](docs/BLOCK_PARTY.md)

## The Last Ferry

Sam has an old concert ticket with ten dark windows. Every district boss you beat lights one up. When the old theatre closes, it’s up to you to give the city a place to dance.

1. Open `play.html` and press **Q** to start or continue. Follow the gold dots to Sideways Sam. Beat him to earn a neon cap and unlock Block Party.
2. Open **M** or **Menu → Town**. Pin a destination, find the next chapter or practise in the dance studio. In Downtown, beat the other two rivals and survive DJ Zone’s Shrinking Dance Floor to face The Groovemaster.
3. Choose **Block Party**, design a light pattern and invite a rival you’ve beaten. Bring the speakers from Pizza Pat to DJ Zone by car or handcart. Win a poster, then take your show on tour.
4. Ride the ferry to meet the next district’s dancers. Every crown adds a design for your stage. Collect all ten to invite the bosses back for a shared encore.

See the [campaign plan and hardware checklist](docs/THE_LAST_FERRY.md), [issue tracker](https://github.com/okaynowhat/Blocktown-Groove/issues/1), [Block Party playtest route](docs/BLOCK_PARTY.md) and [changelog](CHANGELOG.md). GitHub Pages serves the version on `main`.

## 2D controls

| Action | Keyboard | Gamepad | Pointer, mouse or touch |
| --- | --- | --- | --- |
| Move or drive | Arrows or WASD | Stick or D-pad | Choose a destination |
| Talk, enter or leave a car | Enter or Space | Cross | GO |
| Place a block | B or Z | Square | BUILD |
| Break a block | X or C | Circle | BREAK |
| Dance in Lanes | Arrows or WASD | D-pad or face buttons | Press the matching arrow pads |
| Dance in Tap | Space or Enter | Bottom face button | Tap to the beat |

In **Lanes**, press linked arrows together. In **Tap**, one press covers the pair. **Auto** accepts both styles. A Tap input makes the attempt a Tap score. New 2D Tap personal bests stay local. Online rooms share live scores.

Choose **L** or Triangle on the title screen to switch languages. Find rules on the landing page or in the pause menu. Town includes comfort and sound options, a passport and a map.

## Around town

- Create up to three local dancers. Change your look at Stylist Sky and collect companions through play. Two or three profiles can share a controller in Family relay.
- Drive deliveries, play car tag, race to build and visit your home. Try the championship when you have all the crowns.
- Explore the Downtown mini-games or take optional Block Academy lessons. Try field trips and plan a festival budget with fictional coins. [Academy guide](docs/BITCOIN_ACADEMY.md)
- Play Freeplay, earn grades, complete quests and collect season rewards at your own pace.
- [Online play](docs/ONLINE.md) is off by default. Dance rooms, leaderboards and shared builds use public Nostr relays. Room and build codes are visible to other users of those relays.

## WebXR alpha and progress

[Open WebXR](https://okaynowhat.github.io/Blocktown-Groove/vr/) in the Meta Quest Browser or play on a computer with a keyboard and mouse. The [VR project](vr/README.md) has its own version, releases and [device checklist](vr/docs/TESTING.md). Headset testing is pending. Driving remains disabled in headsets.

The editions save separately in the browser. Choose **Move progress** in 2D Town or on the VR start screen for a [manual copy](docs/FORMATS.md#town-and-local-progress-copies) into an empty slot. Keep your original file. VR leaves out 2D posters and workshop designs.

## Develop and release

The 2D game uses ES5 and Canvas. Open `play.html` directly for local play. Keep `net.js` alongside it for optional online features. The bilingual landing page is `index.html`.

1. Review the [roadmap](docs/ROADMAP.md) and run [the release gate](tests/README.md#the-release-gate): `bash tests/browser/check.sh`. It is one script that checks that the version agrees everywhere, that `play.html` stays under 640,000 bytes and that all 31 check scripts pass, on this machine only. In `vr/`, run `npm ci --ignore-scripts` and `npm run check` first to typecheck, test and build WebXR: one check of the gate needs the build.
2. For a 2D release, update `VERSION`, the version constant in `play.html`, both languages on `index.html` and `CHANGELOG.md`. Regenerate the guide with `node tests/editions-check.mjs --write` after either edition changes. Verify it with `node tests/editions-check.mjs`.
3. Before a release, and whenever the gate or a workflow changes, run `bash tests/gate-proof.sh`. It breaks a copy of the game on purpose, one way at a time, and checks that the gate stops each time. It takes about an hour.
4. Review the changes before merging to `main`. The pull request checks, the Pages deploy and the release all run the same gate. The release workflow creates the tag and the release only after the gate passed in the same run, and only on `main`. None of these workflows has run on GitHub since they were changed in 4.1.0.
