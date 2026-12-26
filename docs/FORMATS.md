# Data formats (frozen at 1.0)

From version 1.0.0-rc.1 the formats below are frozen. Later versions may add optional fields, and
must keep reading everything described here.

## Save data

Stored in the browser's local storage under the key `blocktown-groove-v2`, with `fmt` set to 1.

```
{ fmt: 1, cur: 0..2, online: bool, seenVer: string, chest: { w: [4 word indices], c: coins } | null,
  slots: [ slot | null, slot | null, slot | null ] }
```

A slot also has its own optional `online` boolean. Only an explicit true enables that player. The old device-wide flag is ignored and written as false.

A slot holds: `name` and `ni` (index into the preset names), `look` (five indices), `coins`, `blocks`,
`items`, `done`, `owned`, `wear`, `best` (score per song), `d` (district), `mods` (block changes per
district), `q` (quests), `stat` (lifetime counters), `pets` and `pet`, `kit` and `bt` (block types),
`sea` (seasons), `set` (settings), `acad` and `acad2` to `acad6` (lessons done), `fun` (state of the Downtown places: dice rolls and target, notes solved today, vault and Cody days, tricks refused, lane balance), `node` (the player's node: district, position, chain height, blocks waiting, whether it is being carried, blocks rejected), `vote` and `voteFor`.

`sk` (signing key), `pubd` (the codes this player has published, used for the deletion request) and
`seenHelp` complete the list.

What the game does with saved data, from 1.0.0-rc.4:

- **Repair.** On load, a field that is missing or of the wrong type is replaced by its default. Fields
  the game does not know are kept. A value of the right type that this version does not recognise is
  not rewritten in storage; the game uses a safe value while playing.
- **Newer format.** A save whose `fmt` is higher than this version understands is opened read-only
  from a copy. Nothing is written back, so an older cached copy of the game cannot damage it. The
  player is told that progress will not be saved.
- **Unreadable data.** If the stored text cannot be parsed, it is first copied to
  `blocktown-groove-v2-backup-<time>` (the three most recent are kept) and only then does a fresh
  game start. If the copy cannot be made, the game plays without saving and leaves the data alone.
- **Two tabs.** Before each write the game re-reads storage and keeps other players' slots as they
  are there, so two open tabs playing different players do not overwrite each other. Two tabs playing
  the same player still overwrite each other, last write wins.
- **Failed writes.** If the browser refuses a write (storage full or blocked), the player is warned
  that progress is not being saved.

Earlier versions of this page said that a newer-format save "is left as it is". Until 1.0.0-rc.3 that
was not true: out-of-range values were reset on load. The single save of versions before 0.5
(`blocktown-groove`) is copied into slot one when no newer save exists.

## Online messages

All messages are Nostr addressable events of kind 30078 in the `btg1` namespace, described in
[ONLINE.md](ONLINE.md). Rules for later versions:

- New optional content fields may be added. Receivers ignore fields they do not know.
- The meaning and range of an existing field does not change.
- A change that older versions could not read uses a new `d` and `t` prefix, as the district vote did when it moved from `btg1:v:d3` to `btg1:v:d4` and onwards, one new tag for each vote.
- `play.html?ns=<name>` selects another namespace. It exists for testing, keeps test data out of the real one, and works only from a local copy of the game.

## What is not frozen

Balance (coin amounts, score thresholds, quest pools), art, text and the set of preset names may
change. Preset names are only ever appended, so existing indices keep their meaning.

## Town and local progress copies

Optional 2D fields preserve format 1. `tapBest` maps rival IDs to local tap scores. Existing `best` values are retained. The `set` object accepts calm, big, captions, music, effects, weather and offset. Timing is indexed from 0 to 6, with 3 as zero and 40 ms per step. The optional `town` object holds stage layouts (25 digits, each 0–6), wall colour, festival booking and wins, championship round and cups, licence, lesson and collectible flags, and up to 12 poster descriptions. A booking stores a guest index, a layout snapshot and a delivery step from 0 to 2. PNGs are rendered on demand.

The separate `btg-trip-1` JSON file is a manual copy. The common fields are the format marker, preset name index `ni`, the five look indices, coins, blocks, district index `d`, defeated IDs `done`, outfit IDs `items`, and six 7-bit course masks `courses`. A 2D file may carry `town`. VR ignores it and does not restore it on re-export. Keep the original file if 2D-only progress matters.

Both importers limit file size to 64 KiB, use their own lists of recognised IDs and offer an offline copy in a free slot after preview. Keys, publication history, online settings, device chest, city edits, scores, pets, shop purchases and edition-specific controls are outside the common copy. No background sync is performed.

## Night Line records

Two optional fields on a player hold the Night Line. Both are local to that player and device. Neither is part of a travel file, a Radio set card or any online message, and neither changes coins, scores, quests or story flags.

- `night` is the first line, Downtown to Sunset Shore, unchanged since the 3.2 route editor (`version` 2): the applied track `mask`, an editable `draft` with bounded `undo` and `redo`, the station `parts` and `order`, the `phase`, the departure `choice`, `runs`, the `last` morning and the `song` index.
- `lines` (`version` 1) was added in 4.0.0. `at` is the open page (0 first line, 1 line map, 2 to 5 a later line, 6 First Light). `n` holds four line records for N2 to N5, each with `mask`, `draft`, `undo`, `redo`, `phase`, the `pick` list for that line's decision, `runs`, `last` (1 someone waited, 2 everyone rode), `best`, `miss` and `song`. `shared` and `hand` hold shared turns and a waiting role. `fin` is First Light: `phase`, `venue` (1 street parade, 2 lantern ride), `runs`, `last` and `song`.

The game repairs either record on load: unknown phases return to the start of that line, an unconnected mask falls back to the starter line and counters are clamped. A build older than 4.0.0 does not read `lines` and writes it back untouched, so a player can open an older build and return. `tests/lines-rollback.cjs` checks this against 3.0.0 and the 3.2 route editor build. No guest name, device ID or controller ID is stored.
