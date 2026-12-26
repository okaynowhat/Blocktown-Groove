# The Night Line · pass the controller

[Proposal for 3.4 · #25](https://github.com/okaynowhat/Blocktown-Groove/issues/25) · [3.2 route editor](THE_NIGHT_LINE.md)

One to three people share one controller and one local journey. Keep solo play as the default. Offer **Take turns / Mängime kordamööda** at the depot and on replay. Anyone can take two roles, ask Sam to help or finish alone. The following handoffs and lessons are proposed.

## A turn on the Downtown–Sunset Shore line

| Turn | When to offer the controller | What Sam can do |
| --- | --- | --- |
| Planner / Planeerija | Before building or editing, then on replay. Connect the stops and choose a departure. | Offer the preset, add the missing links from `routeSolve(s.draft).repair` and preview a valid departure. Ask before applying it. |
| Conductor / Trammijuht | After the planner confirms dispatch and before `nightSignal(ready, plan)`. Show the destination and who is waiting. | Use the existing signal assist to reach `ready`. |
| Performer / Esineja | On entering `ready` from signalling, before choosing a track or boarding. | Offer a quiet ride. Use the existing morning action from `ride` so every passenger arrives and the trip counts once. |

Use an untimed `panelPage` with a role heading, route summary and **Ready / Olen valmis**, **Ask Sam / Palu Samilt abi**, **Continue solo / Jätka üksi** and **Back / Tagasi**. For example, “Pass the controller to the conductor. The dancers are heading Downtown.” / “Anna pult trammijuhile. Tantsijad sõidavad kesklinna.” Show this example only for the early pickup.

Focus the heading and wait for a fresh confirmation. Give each role a static symbol and a caption. Keep the language control available. Use `say2`, `nightCalm()` and the existing deck controls. A guest leaving mid-turn should be able to pause and hand off, skip or continue solo without abandoning the route.

## Optional coaching

Offer one question at a time. Let players try their prediction and compare it with the route preview or morning postcard. Always allow skipping.

- **Allocation.** “Who needs the tram after the show?” / “Kes vajab trammi pärast etendust?” Compare the early and late departures, then try the return on replay.
- **Connections.** “Which missing track would reconnect the pier?” / “Milline puuduv rööpalõik ühendaks muuli taas liiniga?” Show the numbered gap and let the planner undo the repair.
- **Rhythm.** “Can you tap once for each shape?” / “Kas saad iga kujundi peale ühe korra koputada?” Offer an untimed visual rehearsal before the optional dance. Keep practice outside ranked play.

## Recovery and acceptance

Derive the role from the validated phase in `cleanNight`. Add optional `shared` and `handoffPending` flags to the host's local route only. Set both the destination phase and the pending flag before calling `persist()` once. In `nightOpen()`, present a pending turn before starting its activity. Clear the flag on acceptance. Changing tracks or language must not repeat a handoff. Older saves default to solo. Store no guest identity or device ID.

Verify the following in English and Estonian before closing #25.

- Complete the same trip solo, with two players and with three. Have a guest leave at each role. Compare riders, postcard and run count. Confirm no change to ranked scores, other profiles or permissions, and no network traffic.
- Unplug on each handoff and reconnect with A held or the stick tilted. Preserve focus and the draft. Require neutral controls and a fresh press. Repeat with keyboard, touch and an actual shared controller.
- Reload before and after each acceptance. Restore the correct turn, draft, departure and return leg. Explain that an interrupted signal puzzle restarts. A stale tab must yield to `routeWarning()`. Never count an arrival twice.
- Test muted, calm and large-text play with a mixed-ability family. Check visible focus, readable captions, spoken role announcements and every skip path. Record anonymous barriers separately from automated checks.
