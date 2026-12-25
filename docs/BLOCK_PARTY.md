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
