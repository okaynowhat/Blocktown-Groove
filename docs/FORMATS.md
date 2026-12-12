# Data formats (frozen at 1.0)

From version 1.0.0-rc.1 the formats below are frozen. Later versions may add optional fields, and
must keep reading everything described here.

## Save data

Stored in the browser's local storage under the key `blocktown-groove-v2`, with `fmt` set to 1.

```
{ fmt: 1, cur: 0..2, online: bool, seenVer: string,
  slots: [ slot | null, slot | null, slot | null ] }
```

A slot holds: `name` and `ni` (index into the preset names), `look` (five indices), `coins`, `blocks`,
`items`, `done`, `owned`, `wear`, `best` (score per song), `d` (district), `mods` (block changes per
district), `q` (quests), `stat` (lifetime counters), `pets` and `pet`, `kit` and `bt` (block types),
`sea` (seasons), `set` (settings), `acad` (lessons done), `vote`, `sk` (signing key) and `seenHelp`.

On load the game repairs anything missing or of the wrong type and never removes fields it does not
know. A save whose `fmt` is higher than this version understands is left as it is. The single save of
versions before 0.5 (`blocktown-groove`) is copied into slot one.

## Online messages

All messages are Nostr addressable events of kind 30078 in the `btg1` namespace, described in
[ONLINE.md](ONLINE.md). Rules for later versions:

- New optional content fields may be added. Receivers ignore fields they do not know.
- The meaning and range of an existing field does not change.
- A change that older versions could not read uses a new `d` and `t` prefix, as the district vote did when it moved from `btg1:v:d3` to `btg1:v:d4`.
- `play.html?ns=<name>` selects another namespace. It exists for testing and keeps test data out of the real one.

## What is not frozen

Balance (coin amounts, score thresholds, quest pools), art, text and the set of preset names may
change. Preset names are only ever appended, so existing indices keep their meaning.
