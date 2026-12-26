# Blocktown Groove v4 · The Night Line / Ööliin

[Design review #21](https://github.com/okaynowhat/Blocktown-Groove/issues/21) · [Blocktown Radio](BLOCKTOWN_RADIO.md) · [The Last Ferry](THE_LAST_FERRY.md)

**Released as 4.0.0 on 26 December 2026.** Open the game and choose **The Night Line**, or open `play.html?night=1` and choose Quick play. All five lines, shared turns and First Light are playable. The numbers 3.1 to 3.5 below were roadmap targets on the way to 4.0.0, not published versions. See [what shipped](#what-shipped-in-400) for the differences from this design. The WebXR view remains a proposal.

The pilot supports station placement with undo, three departure choices across two runs, untimed signals or Sam's help, a choice of Radio tracks, an optional arrival dance and local PNG postcards. The saved plan resumes at the current activity. A signal puzzle starts over after a reload. The return leg resumes from Downtown once the tram has turned around. The previous morning remains in the city until the next arrival. No player scores or coins change on this route.

Run `node tests/night-check.cjs` with the browser dependencies in `tests/browser` on NODE_PATH. This check is also in the browser suite. For the [five first-time sessions](NIGHT_LINE_PLAYTEST.md), use a fresh test profile and record the exact build. Automated runs do not count as player observations.

## Building the first line

Choose **Build a route** for the workshop. The pier link is in place and the two ends still need connecting. **Open the depot** keeps the original build and timetable available. In either flow, **Edit route** returns to the workshop from the timetable.

| Line through the bay | Track numbers | Minutes each way |
| --- | --- | --- |
| Clock | 1, 3, 5 | 12 |
| Market | 2, 4, 5 | 15 |
| Clock then Market | 1, 6, 4, 5 | 16 |
| Market then Clock | 2, 6, 3, 5 | 17 |

Track numbers are the same in both languages and both directions. Gold shows the fastest complete path. Teal shows available branches. Dotted links are missing. Each segment has a text button with a pressed state. Use Tab or the D-pad and confirm with Enter or A. B or Escape cancels the draft. After a controller change release buttons and centre the stick before continuing.

If the ends are disconnected, the hint finds a path needing the fewest additional tracks, preferring the quicker option on a tie. Sam can add those tracks in one action. Dispatch needs a connected route and a departure. Early pickup runs from the Shore, late return from Downtown. The two-leg timetable unlocks after one run. Compare the times on the next postcard.

A local version 2 journey stores the working line separately from the editable draft, with up to 32 changes available for undo and redo. An earlier pilot save uses the Clock route. Invalid track sets fall back to a safe line. If another tab changes that player, a save check stops the stale write and asks the player to reload. This is a local check and cannot guarantee atomic writes across simultaneous tabs. Trip exports and Radio cards keep their existing formats.

The [5-player protocol](NIGHT_LINE_PLAYTEST.md) still measures the original pilot. Run it on the frozen #29 build or choose **Open the depot** and record the precise revision. Keep results from different versions separate.

## The last caller

The closing credits of Blocktown Radio are rolling. A small voice comes through the receiver.

> “We heard the whole show. We couldn’t get there.”

Wes is at Sunset Shore with the little dancers. The last tram left before the first song. Sam turns over the old ferry ticket. Beneath the drawing, in Greta’s grandmother’s handwriting, is a timetable. One line is missing.

The next morning, the player opens a disused tram depot. Every route they restore changes who can visit, who performs and what the city looks like the next day. At the final show, hand the microphone to the first person who called.

## What changes between releases

| Story | What the player makes | What carries forward |
| --- | --- | --- |
| The Last Ferry · road to v2 | A stage for all ten districts | A returning player can use earned lights as station signs. Travel copies continue to protect the original dancer. |
| Blocktown Radio · road to v3 | A three-song broadcast | A saved set can accompany a journey. Both the ferry and rooftop endings receive a short callback. |
| The Night Line · proposal for v4 | A working night service | The routes affect the audience, landmarks and the next morning’s encounters on that local profile. |

A new player starts at the depot with a short illustrated recap, three free pieces and a starter set. Prior victories add options. They never lock someone out of the first ride. The campaign can be finished offline and alone.

## The first playable journey

**Design target · eight minutes, with no countdown.** Spend the first prototype on a small route a child can explain.

| Moment | What the player does | What answers them |
| --- | --- | --- |
| 0–1 minute | Hear or read Wes’s call. Pick up Sam’s timetable. | A map highlights Downtown, Sunset Shore and two waiting groups. |
| 1–3 minutes | Snap a platform, shelter and illuminated sign to the pier. Try the ready-made layout or undo any placement. | A preview traces the walking path and shows each rider’s destination. |
| 3–5 minutes | Spend one available extra journey on the early pickup or the late return. Test the plan before dispatch. | Early brings Wes’s dancers to the front row. Late takes the stage crew home to the shore. The other group has a safe alternative and leaves a request. |
| 5–7 minutes | Follow the tram, operate the signal with one button or let Sam conduct. Play a short arrival phrase in Tap, Lanes or assisted mode. | The passengers step off in the city. Their presence changes the show or the pier. A missed beat cannot strand them. |
| 7–8 minutes | See the morning postcard. Move one departure and try again. | The dispatcher shows how to reuse the arriving tram for the return. Both groups can now ride without buying another vehicle. |

**Prototype decision.** Observe five first-time players. At least four should identify who missed the ride, explain why and independently fix the route on replay. If they cannot, improve the map, preview and feedback before commissioning another district. A screen full of completed stamps would not establish this.

## Five stories across ten districts

Each pair introduces one new idea. Keep the underlying cities and add a small set of reversible station landmarks, visitor appearances and dialogue. This limits the number of hand-authored variations.

| Line | Problem and choice | Visible result the next morning |
| --- | --- | --- |
| Downtown ↔ Sunset Shore | Wes’s group needs an early pickup. The crew needs a late return. Reuse a tram for both directions. | Dancers practise in the square. A crew member reopens the pier kiosk. |
| Frosty Harbour ↔ Lightning Hills | Greta needs a reliable connection through the fog. Nora’s miners work shifts. Choose a transfer with a margin for delay. | The miners join Gran’s morning class. The timetable shows their connection. |
| Neon Night ↔ Cloud Harbour | The theatre sign is dazzling for some riders and invisible to others. Combine shapes, steady lights and captions. | A quiet platform opens and the new symbol appears on city signs. |
| Desert Circuit ↔ Volcano Valley | Dina can move the set or carry the builders. Split the cargo and choose a second trip. | A repaired shelter becomes a tiny rehearsal venue. |
| Coral Deep ↔ Star Station | Sasha’s call and Opal’s reply arrive a beat apart. Arrange a relay with a clear visual cue. | A child on the pier can start a wave that travels all the way to orbit. |

The first pair teaches the rules. The middle three can be played in any order. The fifth uses earlier lessons. An optional hint offers a working route after any unsuccessful rehearsal. Keep each route editable after the credits.

## Finale · First Light

The player chooses a **street parade** or a **quiet lantern ride**. The first brings the bands to the stations. The second takes the audience past steady lanterns and intimate performances. Give both the same story weight, rewards and replay access. Either can run silently, with calm effects, without time pressure.

The line map becomes the running order. Each completed pair brings one character and its station design into the finale. Wes makes the last announcement. On the first morning, ride the line once as a passenger and see what changed. Save a local illustrated ticket showing the route, cast and stage. Omit real names, keys, scores and location data.

## Delivery roadmap

| Proposed target | Work and owner | Acceptance and dependency |
| --- | --- | --- |
| [3.1 · #22](https://github.com/okaynowhat/Blocktown-Groove/issues/22) | Story and gameplay · two-stop pilot | Observe the four-of-five replay target. Confirm a fresh start and a returning Radio save. |
| [3.2 · #23](https://github.com/okaynowhat/Blocktown-Groove/issues/23) | World and saves · route editor | After the pilot, validate connections, undo and recovery on every input. Reject stale or invalid plans without altering personal builds. |
| [3.3 · #24](https://github.com/okaynowhat/Blocktown-Groove/issues/24) | Narrative and art · five paired lines | After editor validation, test both directions, middle-line order, rider callbacks and all ten landmarks after reload. |
| [3.4 · #25](https://github.com/okaynowhat/Blocktown-Groove/issues/25) | Accessibility and learning · shared controller | In parallel with 3.3, a family can pass planner, conductor and performer roles. A solo helper can replace any guest. |
| [3.5 · #26](https://github.com/okaynowhat/Blocktown-Groove/issues/26) | Performance and story · First Light | After 3.3 and 3.4, play both finales, change the route and observe a different morning. Earlier endings and competitive scores remain intact. |
| [4.0 · #27](https://github.com/okaynowhat/Blocktown-Groove/issues/27) | QA and release · named build | Gather evidence from 3.1. Promote after the automated, physical and player checks below. Verify the archive and deployed game at the approved commit. |

If scope tightens, protect the two-stop journey, legible map, offline recovery and two endings. Defer custom station art, additional rolling stock and a WebXR viewer first. Keep public route sharing, live multiplayer dispatch, an open-world track editor and moving headset rides out of the initial scope.

## Implementation and verification

- **Route model.** Use a small graph of authored stops. A plan selects departure slots, connections and capacity. A deterministic simulation returns riders served, missed connections and a suggested repair. Preview and actual dispatch use the same calculation. The clock moves on player actions.
- **Progress.** Keep a versioned, optional local route record per host. Separate the editable draft, last committed journey and presentation. Record a completed ride once before showing the postcard. A retry or interrupted scene cannot double-pay or erase the earlier route.
- **Compatibility.** Keep the existing travel and Radio set files unchanged. Resolve known chart and pattern IDs locally with a starter fallback. Never modify another slot, upload a route or require a radio reply. Check rollback on a copied profile. Synchronise the latest Ferry save fixes into Radio before using it as a production base.
- **Controls.** Use ES5 and Canvas 2D with a list view of the same map. One-button stops, undo, focus order and captions must work in English and Estonian. Provide a visual substitute for rhythm and a shape for every colour cue. Keep text readable on a television and touch targets at least 44 CSS pixels.
- **Learning.** Let players predict a result, run the journey and inspect why it worked. Teach return journeys, transfers, capacity and rhythm using the actual route. No quiz or currency charge blocks the story.
- **WebXR.** Start with an optional stationary tabletop map and seated conductor controls. Keep the horizon fixed and headset driving locked. A viewer can follow later if the 2D pilot succeeds and hardware results support it.
- **QA.** Enumerate legal routes and test unreachable links, repeated inputs, loss of a controller, interrupted travel, stale tabs, storage limits and earlier saves. Run browser, WebXR and compatibility suites against a named commit. Preserve existing budgets. Repeat the PS4 Pro, phone and Quest sessions for supported features. Record only anonymous playtest observations.

## Decisions for the first review

1. Can players tell why the audience changed without reading a results table?
2. Is placing the three station pieces fun after the first trip? If it becomes a chore, let the starter station persist.
3. Does watching the morning city make a second route worth trying? Test this before adding more collectible rewards.

The release dependencies remain [WebXR #8](https://github.com/okaynowhat/Blocktown-Groove/issues/8), [Ferry qualification #9](https://github.com/okaynowhat/Blocktown-Groove/issues/9) and [Radio qualification #18](https://github.com/okaynowhat/Blocktown-Groove/issues/18). Planning can proceed while those checks remain open.

## What shipped in 4.0.0

The remaining milestones were built ahead of the pilot playtest, by the project owner's decision. Zero of the five first-time sessions had been observed, so the open question in "Decisions for the first review" is still open and parts of this may need rework once players have tried it.

| Milestone | Built | Differs from the design above |
| --- | --- | --- |
| 3.3 · [#24](https://github.com/okaynowhat/Blocktown-Groove/issues/24) | Lines N2 to N5 with a route workshop each, one decision per line, a missed-service morning and a successful one, postcards, and a stop sign with a line of thanks beside each district's event host. A line map at the depot shows every line and the next stop. | Every line reuses the six-track switchboard with its own stops and minutes instead of a new map. The city change is a sign and a caption, not new buildings such as the rehearsal shelter. The middle lines open after one N1 ride. |
| 3.4 · [#25](https://github.com/okaynowhat/Blocktown-Groove/issues/25) | **Take turns** on any line and in First Light. A waiting turn shows the role with a shape and a caption, and offers Ready, Ask Sam, Continue solo and Back. It survives a reload and a controller swap. | Coaching is one question per role on the handoff page. The predict-and-compare flow was not built. |
| 3.5 · [#26](https://github.com/okaynowhat/Blocktown-Groove/issues/26) | First Light after N5: a street parade or a quiet lantern ride, the player's Radio set or the starter songs, an optional dance, a first morning with every line's callback, bunting or lanterns in Downtown, and a PNG ticket with the route, cast and stage. | "Ride the line once as a passenger" is a written walk through the stations, not an animated ride. |
| 4.0 · [#27](https://github.com/okaynowhat/Blocktown-Groove/issues/27) | Browser, controller and rollback checks, versions and documents aligned. | Shipped with device and player sessions unverified. See [issue 31](https://github.com/okaynowhat/Blocktown-Groove/issues/31). |

**Line rules.** N2 needs a five-minute transfer: three minutes of fog and a two-minute walk. N3 needs the same shape on both platforms, a steady outline and a caption. N4 needs one builder with one crate on each trip. N5 needs call, wait one beat, reply, with any visible signal and either caller. A wrong plan can still be dispatched. Nobody is stranded: the riders take a safe alternative, the morning says what to fix, and Sam offers a working plan after any missed ride.

**Progress.** The first line keeps its 3.2 record. The later lines, shared turns and First Light use a separate optional record, so a 3.0.0 or 3.2 build leaves them alone. This replaces the planned migration of N1 into a per-line list. See [FORMATS.md](FORMATS.md#night-line-records).

**Not built.** Custom station art, extra rolling stock, the stationary WebXR map, capacity and weather as free variables in the editor (each appears once, as a line's decision), and anything online.
