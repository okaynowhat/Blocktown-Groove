# The Last Ferry · Viimane praam

[Delivery tracker #1](https://github.com/okaynowhat/Blocktown-Groove/issues/1) · Baseline 39ecae5 · Released as 2.0.0 on 26 December 2026

## What the player does

Sam finds an old concert ticket. It once got the whole city aboard the last ferry to a midnight dance. Ten windows on the ticket have gone dark. Can you get everyone dancing again?

Each district answers a question about the show. Meet its dancers, help its neighbours and beat its boss. A light comes on in the ferry and a new stage design becomes yours. Pick up any chapter again from the city menu. The ferry waits for you, even if you leave for a month. Families can play offline, turn off the music, choose Tap or Lanes and still see the ending.

| Act | Story beat | What changes on the stage |
| --- | --- | --- |
| 1 · The ticket | Sam remembers the first dance. Wes remembers being too small to see. | Gold spotlight and shell lamps |
| 1 · Find the pier | Greta recognises the drawing. Nora wants the miners to come too. | Ice stars and gold sparks |
| 2 · Change of plan | Sue lights the ninth sign. The old stage has closed. Gia hears applause on the rooftops. | Neon arch and cloud lanterns |
| 2 · Build together | Dina needs flags for the drivers. Harriet needs a safe path for the builders. | Glowing flags and ember border |
| 3 · One ticket | Sasha turns the ticket over. Opal repeats Sam’s first move. The windows are for the whole city. | Pearl lights and a moonbeam |
| Finale | Choose the lights, bring the speakers and dance with all ten bosses. | A personal stage and a poster to keep |

## Build order and responsibilities

1. **Progress and controls** · #7 protects shared slots and transfer. #3 gets the player from the first prompt to a reachable pin with touch, controller or keyboard. #4 keeps the rhythm options readable and preserves the charts.
2. **Story and stage** · #2 derives chapters from existing victories. #5 takes the show to unlocked districts after a Downtown debut. A player with ten crowns can go straight to the encore. No duplicate progress tree or mandatory online step.
3. **Things to discover** · #6 gives Academy lessons a use in the city, turns a saved floor into a rooftop garden and records family turns locally. Each detour should lead back to the main game.
4. **Separate edition and release** · #8 previews earned windows in WebXR and keeps headset driving locked. #9 compares editions and captures test evidence. Review the branch before merging. Check published files against the merged commit and play a fresh save on Pages.

## How to decide whether to ship

Automate the ten chapter handoffs, locked and returning profiles, local poster, delivery and retry paths, both languages, offline play and cross-edition boundaries. Keep the 2D game self-contained apart from the existing optional network script. Run ES5, browser checks, unit tests, production build and isolated emulator groups. Record failures against their build and input conditions.

| Session | Acceptance | Evidence needed |
| --- | --- | --- |
| First visit | At least four of five first-time players start a dance unaided in 90 seconds | Consenting family sessions, elapsed time, where help was needed, no names |
| PS4 Pro | Reach Sam, drive, build and restore a save after a restart | Browser version, controller and pointer-only runs, timing and focus |
| Phone | Repeat the trip, change orientation and resume a solo dance | Actual device and browser, portrait and landscape, safe areas and touch reach |
| Quest 2 and newer Quest | Verify reach, legibility, frame pacing, comfort, tracking loss and network recovery | Per-device checklist and recorded defects before enabling headset driving |

Version 2.0.0 shipped with all four sessions unverified, by the project owner's decision. They remain open until tested on hardware. Browser emulation is useful for regressions. It cannot certify physical controllers, headset comfort or first-time comprehension.
