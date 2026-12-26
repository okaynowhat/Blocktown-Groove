# Blocktown Groove

Build a stage, drive the speakers across town and dance with your neighbours. Blocktown Groove is a free browser game in English and Estonian. You can play the whole campaign offline.

[Play the published game](https://okaynowhat.github.io/Blocktown-Groove/) · [Compare editions and source versions](docs/EDITIONS.md) · [For parents](https://okaynowhat.github.io/Blocktown-Groove/parents.html)

## The Night Line · route editor preview

[Developer handoff and verification record](docs/ROUTE_EDITOR_HANDOFF.md)

Choose **Build a route** to start with a ready-made pier. Tap the numbered tracks on the map or select the matching buttons. The gold path shows the fastest connection. **Let Sam connect** fills the gaps. **Use this route** takes you to the timetable, where you can preview the trip, pick a departure and see who gets to ride. **Edit route** reopens the workshop.

Choose **Open the depot** if you’d like to build the pier first. The first line connects Downtown and Sunset Shore. No prior wins or online account are needed.

Open **play.html** and choose **The Night Line** on the welcome screen or under **Town**. For a direct start, open **play.html?night=1** and choose **Quick play** or press **Q**. Switch between English and Estonian in the top corner. Use **Town → Comfort & sound** for larger text and calm effects.

For an offline copy, run `node scripts/night-preview.mjs` from the project root. Open the resulting **Blocktown-Groove-Route-Editor.html** in a browser. It opens directly and saves separately from the main game. Use a fresh browser profile for each first-time observation.

[Roadmap](docs/THE_NIGHT_LINE.md) · [First-time playtest](docs/NIGHT_LINE_PLAYTEST.md) · [Route editor #23](https://github.com/okaynowhat/Blocktown-Groove/issues/23)

## Blocktown Radio · v3 development preview

Open `play.html` in this checkout, press **Q**, choose **Explore first** if prompted, then **M → Blocktown Radio**. Build a three-song show, take ten listener requests and host a rooftop or ferry finale. Each completed turn stays on your dancer’s profile. The WebXR start screen can preview and exchange a set card.

[Roadmap and playtest route](docs/BLOCKTOWN_RADIO.md) · [GitHub tracker #19](https://github.com/okaynowhat/Blocktown-Groove/issues/19) · [Block Party’s v2 targets](docs/BLOCK_PARTY.md)

## The Last Ferry · branch preview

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

1. Review the [roadmap](docs/ROADMAP.md) and run the [checks](tests/README.md#offline-browser-checks). In `vr/`, run `npm ci --ignore-scripts` and `npm run check` to typecheck, test and build WebXR.
2. For a 2D release, update `VERSION`, the version constant in `play.html`, both languages on `index.html` and `CHANGELOG.md`. Regenerate the guide with `node tests/editions-check.mjs --write` after either edition changes. Verify it with `node tests/editions-check.mjs`.
3. Review the changes before merging to `main`. The release workflow checks the version and creates the tag and release. The Pages workflow runs its own checks before deployment.
