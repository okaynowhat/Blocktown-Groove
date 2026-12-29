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

Four optional fields were added in 4.0.1. All stay on the device: none is published, and none
is part of a travel file. A build older than 4.0.1 does not read them and writes them back untouched
(`tests/interop-400.cjs` checks this against 4.0.0).

- `rl`: the relay addresses this player has published to, used to send the deletion request to the
  right servers: the three defaults and at most 8 others. A value that is not a list is removed on
  load. Without it the default relays are used; a save that already has a key when the list is
  first made starts it with the three defaults.
- `rlx`: `1` when a relay could not be added to `rl` because the list was full. Any other value is
  removed on load.
- `oc`: `1` when the grown-up page of 4.0.1 or later was answered with yes for this player. Online
  play is on only when `online` is `true` and `oc` is `1`, so a player switched on by an older
  build is asked once more. Any other value is removed on load.
- `kc`: which key was behind each build or challenge code this player has opened, newest last, at
  most 30 pairs `[id, key]`. `id` is `b` or `c` followed by the five digits of the code, `key` is 64
  hex characters. Pairs of any other shape are dropped on load.

Two optional fields were added in 4.2.0. Both stay on the device and are not part of a travel file. Older
builds keep them untouched.

- `cid`: a random number for the dancer (6 to 12 characters `a-z0-9`), so that copies in Sam's Locker can be
  matched to it. Made when the player is opened. Any other value is removed on load.
- `tune`: results of the Tune-up Bench, numbers only. `b` buttons seen of 9, `p` 1 when a controller sent any,
  `m` middle of the taps in ms, `n` taps used, `l` lap in seconds, `f` pictures a second, `w` slow pictures,
  `i` 1 when a saved picture arrived and 2 when it did not. -1 means skipped.

## Sam's Locker

From 4.2.0, under a key of its own, `blocktown-groove-v2-locker`:

```
{ v: 1, c: [ { t: time in ms, id: cid, k: 0..3, s: slot }, ... ] }   newest first, at most 9
```

`k` is 0 for the copy of the day, 1 for unsaved gains of a tab that was stopped, 2 for a dancer put away before a
swap and 3 for a copy kept by hand. At most three per dancer. `s` is a slot without `sk`, `online`, `oc`, `pubd`,
`rl`, `rlx` and `kc`. A copy put in an empty place gets a new `cid`. Deleting a player removes its copies and wipes
its key from saves that were put aside as unreadable. When storage is full the save goes first and copies are
dropped. A locker with a higher `v` is left alone. Builds before 4.2.0 never read or write this key.

`blocktown-groove-v2-tab` holds `slot|tab|time` of the player opened last. It only serves to tell other tabs.

## What the game does

What the game does with saved data, from 1.0.0-rc.4:

- **Repair.** On load, a field that is missing or of the wrong type is replaced by its default. Fields
  the game does not know are kept at the top level of a player. Inside an object the game knows (for
  example `town`) a build keeps only the fields it knows itself, so going back to a much
  older build loses newer fields there: the 4.0.0 review saw the 1.0.0 build drop the Last Ferry venue
  and encore progress held in `town`. Going back that far is not a supported path and no check covers
  it; the checks go back to the build before Blocktown Radio. A value of the right type that this version does not recognise is
  not rewritten in storage; the game uses a safe value while playing.
- **Newer format.** A save whose `fmt` is higher than this version understands is opened read-only
  from a copy. Nothing is written back, so an older cached copy of the game cannot damage it. The
  player is told that progress will not be saved.
- **Unreadable data.** If the stored text cannot be parsed, it is first copied to
  `blocktown-groove-v2-backup-<time>` (the three most recent are kept) and only then does a fresh
  game start. If the copy cannot be made, the game plays without saving and leaves the data alone.
- **Two tabs.** Before each write the game re-reads storage and keeps other players' slots as they
  are there, so two open tabs playing different players do not overwrite each other. From 4.2.0 the tab that
  opened a player last keeps it. An older tab stops, puts what it had not saved in the locker and offers a
  reload. It never writes over a slot that changed since it last read it. A tab still running an older
  build has none of this.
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
- From 4.0.1 a build or challenge code is shown with three check digits after its five digits. They
  are not sent. Both sides work them out: SHA-256 of the text `btg1-chk:<kind>:<five digits>:<public
  key in hex>`, where kind is `b` for a build and `c` for a challenge; the first three bytes read as
  one number, modulo 1000, written with three digits. The stamp shown beside a player is six numbers
  from 0 to 63. Start with SHA-256 of the text `btg1-stamp2:<public key in hex>`, then replace the
  32 bytes by their own SHA-256 2048 times; the low six bits of the first six bytes are the stamp.
  In each number the low three bits pick the shape, the next three the colour. The `btg1` in both texts is
  fixed and does not follow `?ns=`. `tests/code-check.js` pins these sums.
- The deletion request is the one message of another kind (kind 5, see [ONLINE.md](ONLINE.md)). From
  4.0.1 it also names the oldest vote (`btg1:v:d3`) and carries one `k` tag with `30078`. Its other
  tags are as before, so a relay that took the old request takes the new one.
- 4.0.1 changes no message. It is stricter about what it accepts, which the rules above allow: a
  room message or a score dated more than a minute ahead is ignored, a room message whose content
  is longer than 400 characters is ignored, and a message that does not fit the kind and tag that
  were asked for is dropped. A 4.0.0 game sends none of these, and `tests/interop-400.cjs` plays
  both versions against each other in both directions.
- A relay link (`play.html?relay=`) changes where messages go, not what they are. From 4.0.1 an
  address in such a link is used only when its host name has at most 40 characters and at most 20
  between two dots.
- `play.html?ns=<name>` selects another namespace. It exists for testing, keeps test data out of the real one, and works only from a local copy of the game.

## What is not frozen

Balance (coin amounts, score thresholds, quest pools), art, text and the set of preset names may
change. Preset names are only ever appended, so existing indices keep their meaning.

## Town and local progress copies

Optional 2D fields preserve format 1. `tapBest` maps rival IDs to local tap scores. Existing `best` values are retained. The `set` object accepts calm, big, captions, music, effects, weather and offset. Timing is indexed from 0 to 6, with 3 as zero and 40 ms per step. The optional `town` object holds stage layouts (25 digits, each 0–6), wall colour, festival booking and wins, championship round and cups, licence, lesson and collectible flags, and up to 12 poster descriptions. A booking stores a guest index, a layout snapshot and a delivery step from 0 to 2. PNGs are rendered on demand.

The separate `btg-trip-1` JSON file is a manual copy. The common fields are the format marker, preset name index `ni`, the five look indices, coins, blocks, district index `d`, defeated IDs `done`, outfit IDs `items`, and six 7-bit course masks `courses`. A 2D file may carry `town`. VR ignores it and does not restore it on re-export. Keep the original file if 2D-only progress matters.

Both importers limit file size to 64 KiB, use their own lists of recognised IDs and offer an offline copy in a free slot after preview. Keys, publication history, online settings, device chest, city edits, scores, pets, shop purchases and edition-specific controls are outside the common copy. No background sync is performed.

A travel file is not tamper proof. It is plain JSON without a signature, so editing it by hand is the same as editing the save: an edited file can carry any coin count up to the limit and any list of wins. It carries no online identity and no scores.

## Night Line records

Two optional fields on a player hold the Night Line. Both are local to that player and device. Neither is part of a travel file, a Radio set card or any online message, and neither changes coins, scores, quests or story flags.

- `night` is the first line, Downtown to Sunset Shore, unchanged since the 3.2 route editor (`version` 2): the applied track `mask`, an editable `draft` with bounded `undo` and `redo`, the station `parts` and `order`, the `phase`, the departure `choice`, `runs`, the `last` morning and the `song` index.
- `lines` (`version` 1) was added in 4.0.0. `at` is the open page (0 first line, 1 line map, 2 to 5 a later line, 6 First Light). `n` holds four line records for N2 to N5, each with `mask`, `draft`, `undo`, `redo`, `phase`, the `pick` list for that line's decision, `runs`, `last` (1 someone waited, 2 everyone rode), `best`, `miss` and `song`. `shared` and `hand` hold shared turns and a waiting role. `fin` is First Light: `phase`, `venue` (1 street parade, 2 lantern ride), `runs`, `last` and `song`.

The game repairs either record on load: unknown phases return to the start of that line, an unconnected mask falls back to the starter line and counters are clamped. A build older than 4.0.0 does not read `lines` and writes it back untouched, so a player can open an older build and return. `tests/lines-rollback.cjs` checks this against 3.0.0 and the 3.2 route editor build. No guest name, device ID or controller ID is stored.
