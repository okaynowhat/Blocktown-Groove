# Online play: how it works

Online play uses the [Nostr](https://github.com/nostr-protocol/nips) protocol straight from the browser.
There is no game server. It is off by default.

## Relays

Defaults: `wss://relay.primal.net`, `wss://relay.ditto.pub`, `wss://relay.coinos.io`.
Override with `play.html?relay=wss://one.example,wss://two.example` (comma separated, at most four,
`wss://` only), for example to use a relay you run yourself. On the published site a link like this
connects to nothing until the player agrees on the Online screen, which shows how many servers the
link names. Plain `ws://localhost` relays and `?ns=` are accepted only when the game runs from a
local copy.

## Messages

Every message is an addressable event of kind 30078 (NIP-78) with a `d` tag and a `t` tag, and a JSON
content that always carries `v` (format version 1), `n` (index into the preset name list) and `l`
(five indices describing the dancer's look). From 0.11.0 it may also carry `p`, the sender's companion (0 for none, 1 to 6).

| Purpose | `d` tag | `t` tag | Extra content |
|---|---|---|---|
| Best score on a song | `btg1:s:<song>` | `btg1-s-<song>` | `s` score |
| Challenge code | `btg1:c:<code>` | `btg1-c-<code>` | `s` score, `c` song index |
| Build code | `btg1:b:<code>` | `btg1-b-<code>` | `d` district, `m` list of at most 600 `[tile index, tile]` pairs, and from 0.12.0 `k` code, `w` week number, `th` theme (0 to 7). From 1.0.0-rc.13 optionally `nd`, the maker's node as `[tile index, chain height]`. Until 1.0.0-rc.3 builds also carried a `btg1-gallery` tag; it is no longer sent or read |
| Reaction to a build | `btg1:x:<code>` | `btg1-x-<code>` | `r` reaction (1 to 4) |
| Vote for the next district | `btg1:v:d10` | `btg1-v-d10` | `o` option (1 to 3). Earlier votes used `d3` to `d9` |
| Deletion request | kind 5 | none | `a` tags naming the player's scores, vote and codes. Sent when a player is deleted. Relays may ignore it |
| Dance room state | `btg1:r:<code>` | `btg1-r-<code>` | `h` host flag, `g` game number, `st` lobby, play or done, `c` song, `s` score, and optionally `m` twist (0 to 3), `t` team goal (0 or 1), `e` emote (0 to 6), `ec` emote counter |

Room members republish their state about every nine seconds, and changes are batched to at most one
message every two and a half seconds, which stays under common relay rate limits. The client pauses
writing to a relay that answers `rate-limited` and stops writing to one that keeps refusing. A guest follows the first host it sees in the room and nobody else, and starts the song when that
host's state shows a higher game number in `play`.
Everyone plays the same deterministic chart locally, so network delay does not affect the dancing.

## Trust and safety

- Scores are reported by clients, so a leaderboard can be faked. Scores above the maximum possible for
  a song are ignored, and a row is shown only after its signature has been checked.
- Incoming data is validated field by field. Only preset names, looks and numbers are displayed.
- From 1.0.0-rc.4 the game checks event ids and signatures itself (`BTGNet.verifyEvent`) for everything
  that changes what a player sees or does: leaderboard rows, codes, room hosts and new room members.
  It no longer relies on the relay for this.
- Until 1.0.0-rc.14 that check could be skipped by a relay that sent a message already marked as
  checked. Both ways of doing so are closed and covered by a test.
- There is no open gallery. A build is reached only by its five-digit code. A build is an arrangement
  of blocks, and blocks can be arranged into shapes or letters, so players should only enter codes
  from people they know. Visiting a build is look-only.
- Codes are short and travel in the clear, so anyone watching a relay can see them. If two different
  keys have published under one code, the game shows both and lets the player choose, oldest first,
  instead of silently taking the newest.
- Dance rooms: a guest follows one host. If a second key claims to be host the guest is warned and
  no song starts. A room lists at most twelve other players. Team-goal coins need the player's own
  score to reach their share. A stranger who learns a room code can still fill the room or trigger
  the warning, which spoils that room; making a new room is the remedy.
- Reactions are counted once per sender key, which a determined person could inflate. The district
  vote is counted the same way and is a guide for the makers, not a binding result.
- Per connection the client processes at most 300 events a second and keeps bounded tables.
- Each player profile has its own random key, kept in the browser's local storage. Browsers without
  a secure random source mix timing and input events into the key instead, which is weaker.
- Only checked values are sent: name, look and companion are rebuilt from validated numbers on every
  message, so an edited save cannot publish text.

## Checked against the public relays (12 December 2026)

Each relay was sent game-shaped events from two fresh keys. "Paced" is six messages three seconds
apart from one key, the rate a dance room produces.

| Relay | Accepts | Returns stored | Delivers live | Replaces older | Paced | Verdict |
|---|---|---|---|---|---|---|
| relay.primal.net | yes | yes | yes, about 0.3 s | yes | 6 of 6 | default |
| relay.ditto.pub | yes | yes | yes, about 0.1 s | yes | 6 of 6 | default |
| relay.coinos.io | yes | yes | yes, about 0.3 s | yes | 6 of 6 | default |
| nos.lol | connection reset twice | not reached | not reached | not reached | not reached | removed from the defaults |

None of the three asked for login or payment, and their information documents state no such
requirement. The game itself was then run with two players in a desktop browser against these relays
in a separate test namespace: the leaderboard, a challenge code, a dance room (join, start, finish
and scores) and sharing and visiting a build all worked. The guest started the song a moment after
the host, as expected with real network delay.

The nos.lol resets happened through this project's test network, so they may not reflect the relay
itself. `tests/real-relay-check.js` repeats the relay check.

## Known limits

- NIP-78 says relays should serve kind 30078 only to its author after authentication. The relays above
  were reported to accept and return it openly in December 2026, but that can change.
- A device clock that is far off can make relays reject messages.
- It has not been run on a real PS4, where support for the connection type is still unconfirmed.
