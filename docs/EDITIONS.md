# Which edition should I play?

This comparison describes the checked-out source. [Published builds](https://github.com/okaynowhat/Blocktown-Groove/releases) may differ.

| Feature | [2D](../README.md) | [WebXR alpha](../vr/README.md) |
| --- | --- | --- |
| Source version | 4.0.0 | 0.9.0 |
| Play | Open play.html with a keyboard, controller or pointer | Enter VR in a compatible browser or play on a computer with a keyboard and mouse |
| The Last Ferry | Follow Sam’s ticket, collect stage designs and play the finale | Check earned windows under Move progress, then copy your dancer to 2D for the show |
| Block Party | Build a stage, deliver speakers and earn a local poster | Play the district battles and events. Stage building is exclusive to 2D |
| [Blocktown Radio](BLOCKTOWN_RADIO.md) | Build and resume a set, answer all ten districts and direct the closing show | Preview, edit and export a set card on the start screen |
| [The Night Line](THE_NIGHT_LINE.md) | Restore five tram lines, pass the controller and stage First Light | Not available. Night Line records stay in 2D |
| Driving | Cars or walking | On foot in headsets. Experimental desktop driving is off by default |
| Languages | English and Estonian | English and Estonian |
| Districts | 10 | 10 |
| Dance charts including bosses | 40 | 40 |
| Downtown mini-games | 6 | 6 |
| Academy | 6 courses, 42 lessons | 6 courses, 42 lessons |

## Follow the ferry

Win the local event and collect the rivals’ outfit pieces to face the boss. The boss victory lights a ticket window. Each edition keeps its own saves.

| Stop | District / Linnaosa | 2D chapter / Peatükk | Event host | Boss |
| --- | --- | --- | --- | --- |
| 1 | Downtown / Kesklinn | Ten empty windows / Kümme tühja akent | DJ Zone | The Groovemaster |
| 2 | Sunset Shore / Loojangurand | A wave from the back / Lehvita tagareast | Lifeguard Lulu | Queen Tide |
| 3 | Frosty Harbour / Härmasadam | The missing pier / Kadunud kai | Keeper Kai | Baron Frost |
| 4 | Lightning Hills / Välgumäed | A pocketful of sparks / Taskutäis sädemeid | Miner Mila | Dame Difficulty |
| 5 | Neon Night / Neoonöö | The ninth sign / Üheksas silt | Sparky Sue | Empress Aurora |
| 6 | Cloud Harbour / Pilvesadam | Eight replies / Kaheksa vastust | Relay Rae | Captain Consensus |
| 7 | Desert Circuit / Kõrberingrada | Ten windy corners / Kümme tuulist kurvi | Rally Rosa | Duke Dune |
| 8 | Volcano Valley / Vulkaaniorg | Six steady steps / Kuus kindlat sammu | Confirm Cora | Baroness Blockheight |
| 9 | Coral Deep / Korallisügavik | The other side / Teine külg | Diver Dara | Admiral Entropy |
| 10 | Star Station / Tähejaam | Room for one more / Veel üks mahub | Tally Tess | Commander Cosmos |

## Take a dancer with you

Choose **Move progress** in the 2D Town menu or on the VR start screen. Export a file and preview it in the other edition. Importing uses an empty slot with online play off. Keep the original file. A round trip through VR drops 2D-only data such as posters and the workshop floor. [Transfer details](FORMATS.md#town-and-local-progress-copies)

A **set card** is a separate file with only the running order. Use **Town → Blocktown Radio → Set card** in 2D and **Move progress → Blocktown Radio** in WebXR. Neither travel files nor set cards carry Radio results or request stamps.

## Maintaining this page

Run `node tests/editions-check.mjs --write` to regenerate, then `node tests/editions-check.mjs` to check for drift. The generator reads both versions and compares district order, chart IDs, places and lesson counts by course. The route uses 2D names. Review the feature text in the generator when an edition changes. See [device checks](THE_LAST_FERRY.md#how-to-decide-whether-to-ship) before release.
