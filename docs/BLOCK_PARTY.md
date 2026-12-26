# Blocktown Groove delivery plan

Base: 989a28d, 2D 1.0.0-rc.14 and WebXR 0.9.0. The sequence below is a target, not a list of published releases. Land on the feature branch first. Keep main, Pages and tags untouched until review. Build the new activities in the 2D edition first.

## Release sequence and acceptance checks

| Target | Work | Evidence needed |
|---|---|---|
| rc.15 | Grant battle rewards before showing results. Find the first unfinished crown across the whole city. Make online opt-in per player and close connections on switch. Route walking taps around obstacles. | Reload on a win, continue twice, revisit Downtown with two crowns, switch to a new slot, tap Sam from spawn. |
| rc.16 | Quick start with optional styling, contextual instructions, touch layout, paged song list, calm effects, sound captions, timing and volume options, accessible solo pause and practice. | Exercise keyboard, controller and touch. Check both languages, portrait and landscape, blur, loss and restart. Keep practice out of scores, coins and online play. |
| 1.0 | Verify pointer-only and controller play, sound, persistence, performance and rooms on PS4 Pro. | Record device builds, findings and retests before promoting. Test the separate VR alpha on Quest using its own checklist. |
| 1.1 | Map and passport with district stamps, missing prizes, grades, pinned destinations, achievements and secrets. | Check locked districts, tours, blocked paths, travel and return. |
| 1.2 | Home and workshop with reusable layouts and undo, trophy display, companion trails and driving challenges. | Test building without corrupting city edits or borrowing blocks from races. Reopen after reload. |
| 1.3 | Downtown Block Party, family relay, local posters and weather. | Build a lit stage, collect equipment by car or on foot, invite a beaten rival, dance on the customised stage, earn decorations and replay. Pass the controller between local profiles without sharing their online identities. |
| 1.4 | Ten-crown Grand Championship and applied learning. | Test all ten boss rounds, a finale, replay and resuming between rounds. Offer optional budgeting, savings, scarcity, cooperation, fees and fraud exercises using fictional coins only. |
| 2.0 | Local progress portability and 2D / VR compatibility. | Validate imported fields, preview the destination and preserve an existing profile. Never export signing keys, permissions or publication history. Keep unsupported edition-specific progress on the source device. |

## Delivery rules

- Keep the 2D runtime ES5, self-hosted and usable offline. No accounts, trackers, real currency, open galleries, free text or new relay traffic for local features. Translate new player-facing text into English and Estonian.
- Preserve old saves with optional fields. Default legacy shared online permission to off. Keep existing chart IDs and public message formats stable. Separate assisted results from comparable lane scores without invalidating old saves.
- Finish the smallest playable version of each activity behind a single hub. Reuse city collision, charts, cosmetics and profile storage. Protect timed activities from overlapping, keep practice and festival scores local, and provide cancel and resume paths.
- Add browser regression coverage using local data and blocked external sockets. Run the syntax and relay tests, exercise the new routes in Chromium and recheck VR compatibility. Track remaining physical tests separately.
- A release candidate can contain future work on this branch while hardware testing is pending. Do not claim stable or publish a version solely from automated results.

## Playtest questions

Can four of five new players start a dance unaided in 90 seconds? Can a child explain the reward and next destination after a win? Can a family switch players without accidentally going online? Can a builder find their own stage at the show and start another one? Collect answers through observed sessions, without telemetry.

## Preview record · 25 December 2026

The Pages workflow now requires the city and travel browser checks after syntax checks and the VR build. The branch does not trigger a Pages deployment. Local runs used Chromium with stubbed sockets and software WebGL. The hosted runner still needs its first execution.

This branch combines the first two milestones as **1.0.0-rc.16** and includes playable previews of the later 2D activities. VR remains an unreleased change on 0.9.0. It was promoted unchanged to 1.0.0 on 26 December 2026. No hardware sign-off is implied.

### Ten-minute route

1. Open `play.html`. Use **Q** or **Quick play**. A returning player will see their name. Use the main start button to choose a different profile.
2. Select **Try 8 beats**. Follow the arrows, or use tap mode. After four or more hits, try the optional timing estimate. Explore, press **M** or use **Menu → Town**, and choose the map to find Sam. Win the first dance.
3. Choose **Town → Block Party → Build the stage**. Try a blueprint or light individual tiles, undo, then invite Sam. Reach Pizza Pat, then use GO for the next stop or drive to DJ Zone. The booking saves after each stop. Return via Block Party if the trip is interrupted.
4. Start the show. Hit at least half the notes to earn a local poster. The first three wins add stage colours. Save the PNG from the photo album or invite a different defeated rival.
5. Visit **Town → Field trips**. Try the budget with 20 fictional coins. Buy two lights, speakers and a ride, then try spending the reserve. The exercise never debits a player. Three Academy mini-games also lead to optional questions.
6. For two or three players, create individual profiles and choose **Family relay**. Each takes eight notes. The host keeps the team poster. A player with all ten crowns can try the **Grand Championship** and resume between bosses.

### Verification and next decisions

| Area | Evidence on this branch | Still to verify or extend |
|---|---|---|
| Save and privacy | Browser checks for reward reload, the two-crown return to Downtown, simulated socket isolation, offline choice and failed writes | Two live tabs, physical browser restart, local mixed-edition rooms and hardware network recovery |
| Usability | Chromium touch route, English and Estonian menus, 390 × 844 layout, simulated gamepad navigation, blur and restart | Five first-time players, physical touch in both orientations, console pointer input and controller-only completion |
| Accessibility | Scrollable help, large Town text, contrast, captions for selected sounds, practice calibration, calm battles, separate levels | Sound-off double notes, assistive technology and timing by device. The city still uses a canvas. |
| Activities | Stage setup, walking delivery and reload, repeat after a loss, family scoring, championship rounds, puzzle, questions, budgeting, lesson link and PNG download | Drive the full course and delivery on hardware, verify every trail and touring route, tune with families |
| Compatibility | Shared lesson fixtures, VR unit suite and build, file chooser round trip with rejection of unknown items | Full WebXR end-to-end run, Quest checklist, storage conflicts and malformed-file fuzzing |

Browser scenarios seed progression, simulate some dance outcomes and advance timers. They do not measure rhythm difficulty or prove a complete unassisted playthrough. The next approval point is a hardware and first-session review before merging to main. Later iterations can vary the festival by district, add distinct boss endings, expand the home beyond a trophy and light display, and extend the optional activities to VR.
