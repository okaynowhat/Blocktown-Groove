# The Night Line · district handoff for 3.3

**Built for 4.0.0 under [#24](https://github.com/okaynowhat/Blocktown-Groove/issues/24).** The four lines, their decisions and the dialogue below are in the game. This page is kept as the design record. See [what shipped](THE_NIGHT_LINE.md#what-shipped-in-400) for the differences: the lines share one switchboard, the city change is a stop sign and a caption beside the event host, and progress lives in a separate record instead of a migrated list. The [pilot observations](NIGHT_LINE_PLAYTEST.md) were not run first.

## Four journeys

After N1, let the player choose N2–N4 in any order. Open N5 after a successful rehearsal on each middle line. Keep all routes editable. Offer Sam’s working example after a missed connection. Everyone who misses a ride gets a safe alternative and a specific reason to try again.

| Line | Decision and preview | Morning after a successful run |
| --- | --- | --- |
| N2 · Frosty Harbour ↔ Lightning Hills | Choose a 2-, 4- or 5-minute transfer. Show three minutes of fog delay and a two-minute walk. With two minutes, the miners catch the next service after class. Five is just enough. | Gran’s class has new skaters. Pin the successful connection to the shift board. |
| N3 · Neon Night ↔ Cloud Harbour | Match a circle or triangle across both platforms. Add a steady outline and a destination caption. A missing cue sends the group to the staffed entrance. Preview the missing detail in words. | The theatre’s ninth sign carries the shape. A matching marker leads to the quiet platform. |
| N4 · Desert Circuit ↔ Volcano Valley | Fit two builders and two crates into two places per trip. Show the empty return between loads. Send one builder with one crate each time so someone can unload both deliveries. A load without a builder waits at the depot. | Dina’s loading rack empties. Harriet’s repaired shelter hosts rehearsal. |
| N5 · Coral Deep ↔ Star Station | Choose a visible signal and order three cards, call → wait one beat → reply. An immediate reply overlaps the call. Freeze each step until the player advances. Rehearse in reverse with Opal calling. | A child starts a wave on the pier. The orbital beacon answers with the same symbol. |

## Staging and dialogue

Use the existing **event** NPC as a visual anchor, with the named speaker visiting in the morning panel. Keep ordinary NPC interactions intact. The tile and step counts below come from a four-neighbour search over the unmodified generators in `play.html`, starting at each `DIST.ferrySpawn` and excluding `SOLID` tiles. They describe the approach to each anchor. An overlay needs no new collision tile.

| District ID | Anchor · tile · steps | Proposed speaker | English | Eesti |
| --- | --- | --- | --- | --- |
| `frost` | Keeper Kai · 46,15 · 9 | Glide Greta | Gran saved the first dance for the miners. | Vanaema jättis esimese tantsu kaevuritele. |
| `hills` | Miner Mila · 6,24 · 41 | Nonce Nora | Five minutes! Even in the fog, we made it. | Viis minutit! Jõudsime kohale isegi uduga. |
| `neon` | Sparky Sue · 6,24 · 41 | Flicker Finn | The ninth sign stays on. I can read it now. | Üheksas silt põleb ühtlaselt. Nüüd saan seda lugeda. |
| `cloud` | Relay Rae · 6,24 · 41 | Genesis Gia | See that shape again? That’s our quiet platform. | Näed jälle sama kujundit? Seal on meie vaikne perroon. |
| `desert` | Rally Rosa · 6,24 · 41 | Drift Dina | One builder, one crate. Back for the second pair! | Üks ehitaja, üks kast. Nüüd teisele paarile järele! |
| `volcano` | Confirm Cora · 6,24 · 41 | Hash Harriet | We put up the roof. Who wants to rehearse? | Saime katuse peale. Kes tahab proovi teha? |
| `coral` | Diver Dara · 6,33 · 50 | Seed Sasha | A little hand on the pier started that wave. | Üks väike käsi kail pani selle laine liikuma. |
| `star` | Tally Tess · 6,24 · 41 | Orbit Opal | I waited one beat. Now you can see my answer! | Ootasin ühe löögi. Nüüd näed mu vastust! |

## Integration with 3.2

- Extract the N1 edges and stop labels from `routeSolve`, `routeStops`, `routeMap` and `routeEditor` into one definition per line. Preserve N1 track numbering and starter mask 21. Give each line a pure rider calculation after the connectivity check. Preview, Sam, dispatch and the postcard must agree on the result.
- Extend `cleanNight` with a versioned per-line record. Migrate version 2 into N1, including an open draft and its bounded history. Keep each draft, applied route and last completed morning separate. Save a journey once at arrival. Editing, cancelling and reconnecting must leave other mornings intact.
- Replace the `DI>1` shortcut in `nightCity` with a district lookup. Preserve tour and visitor guards. Check the exact anchor type because `npcOf` falls back to the first NPC. If a build blocks access, offer the same callback at the depot. Never move a player’s blocks or require district unlocks for the story.
- Provide the same choices as labelled buttons and a captioned readout in both languages. Offer a static preview with sound off and calm effects. Keep the travel and Radio set file formats, scores and coins unchanged.

## Acceptance matrix for a future build

| Exercise | Expected evidence |
| --- | --- |
| All six orders of N2–N4, then N5 | N5 opens at the same point in every order. Revisiting one line preserves the others. |
| Both directions on each line | Enumerate legal masks. Check disconnected, repaired and valid previews against dispatch. Verify the return leg reverses stops. |
| Boundary cases | Reject a four-minute transfer and accept five. Try mismatched signs, missing captions, an unattended crate, an overloaded tram and an early reply. Each explanation names the fix. |
| Interrupted journey and replay | Reload during editing, transfer, turnaround and after arrival. Verify one completion. Check stale tabs, storage failure, version 2 migration and separate player slots. |
| Ten landmarks after reload | Walk from each ferry spawn. Include N1 at DJ Zone (26,15) and Captain Coral (7,34). Confirm the correct callback or missed-service variant. Repeat with an obstructed approach and a visiting build. |
| Access and compatibility | Complete solo in EN and ET by keyboard, touch and controller. Check 44 CSS pixel controls, silent and calm play, controller loss and offline recovery. Compare builds, Ferry, Radio and scores before and after. |
