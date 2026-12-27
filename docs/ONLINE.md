# Online play: how it works

Online play uses the [Nostr](https://github.com/nostr-protocol/nips) protocol straight from the browser.
There is no game server. It is off by default.

## Switching it on

Online play is a switch for each player, under MENU, then Online. It starts off. Switching it on
opens a page that says what is sent and to whom, with two buttons: "Stay offline", which is the
chosen one, and "A grown-up said yes". Only the second button switches online play on, for that
player only, and it can be switched off again in the same place. The game cannot know who presses
the button. Nothing connects while the switch is off, with one exception that also asks first: the
deletion request described under "Deleting a player".

## Relays

Defaults: `wss://relay.primal.net`, `wss://relay.ditto.pub`, `wss://relay.coinos.io`.
Override with `play.html?relay=wss://one.example,wss://two.example` (comma separated, at most four,
`wss://` only), for example to use a relay you run yourself. On the published site a link like this
connects to nothing by itself. Switching online play on then opens the same grown-up page as normal
online play ("Stay offline" first, "A grown-up said yes" second). The page prints the host and port
of each server and nothing else from the link, so a link cannot put words of its own on the page.
A host name in a link may be at most 40 characters long with at most 20 characters between two
dots; an address with a longer name is left out, so the name itself has little room for a sentence.
The line "Only agree if a grown-up you trust set this up" comes before the list, and the notice says
that the data goes to these servers and that the people who run them can read it.
The yes holds for that visit and that player only: it is asked again after a reload or a change of
player, and it never switches online play on in the save. One thing is kept: once the player has
published something through the link, its addresses are stored in the save (`rl`), so that a later
deletion request can reach them. The page says so. A player who already has online play on can
choose "Use the usual servers" instead, which drops the link until the page is loaded again, or
"Switch online play off", which switches the saved setting off for good.
Plain `ws://localhost` relays and `?ns=` are accepted only when the game runs from a local copy,
where a relay link works without the extra page.

From 4.0.1 the saved switch counts only together with a mark (`oc`) that the yes was given on the
grown-up page of 4.0.1 or later. In 4.0.0 a relay link could switch a player on for good with one
button. Such a player cannot be told apart from one whose grown-up agreed on the normal page, so
every player who was switched on before 4.0.1 starts offline once after the update, and the normal
grown-up page is shown when online play is switched on again.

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
| Deletion request | kind 5 | none | `a` tags naming the player's scores, votes (`d3` to `d10`) and the newest 200 codes, and one `k` tag with `30078`. Sent to every relay the player used, after someone agrees on the screen. See "Deleting a player". Relays may ignore it |
| Dance room state | `btg1:r:<code>` | `btg1-r-<code>` | `h` host flag, `g` game number, `st` lobby, play or done, `c` song, `s` score, and optionally `m` twist (0 to 3), `t` team goal (0 or 1), `e` emote (0 to 6), `ec` emote counter |

Room members republish their state about every nine seconds, and changes are batched to at most one
message every two and a half seconds, which stays under common relay rate limits. The client pauses
writing to a relay that answers `rate-limited` and stops writing to one that keeps refusing. A guest follows the first host it sees in the room and nobody else, and starts the song when that
host's state shows a higher game number in `play`.
Everyone plays the same deterministic chart locally, so network delay does not affect the dancing.

## Codes, check digits and stamps

A build code or challenge code is published under five random digits, exactly as before (the `d`
tag, the `t` tag and the `k` field all carry five digits). From 4.0.1 the sharer's screen shows
eight digits: the five, then three check digits worked out from the kind of code, the five digits
and the sharer's public key ([FORMATS.md](FORMATS.md) has the sum). Nothing new travels; a visitor
works the same three digits out for every key that answers and keeps only the keys that match. So a
stranger who simply publishes under the same five digits is ignored. Three digits can be matched by
trying a few hundred keys, so a full code is never taken as proof by itself: what tells two players
apart is the stamp, and a key seen for the first time is always shown with its stamp before
anything is entered.

A search ends when every connected relay has sent its end-of-stored mark and no signature check is
waiting, or after eight seconds. It does not end on the first relay's mark, so a build that only a
slower relay holds is still found.

- **Full code, one match, every relay answered:** a build shows one page with the sharer's name,
  look and stamp and the line "Ask your friend: is this their stamp?"; "Visit" is the chosen
  button. A challenge goes to its own page, which shows the same before any song starts. In both
  cases the key is remembered for the code only when the player presses the button to go on, never
  for looking.
- **Short code** (five digits: from a 4.0.0 player, from the VR game, which shows five digits
  only, or from someone who read out only the first five): the game cannot tell who made it. It
  shows a caution with the sharer's stamp, and Back is the chosen button.
- **A relay did not answer** (it is down, or sent no end mark in time): the same caution, titled
  "Not every server answered", because the friend's entry may be on that relay. A visit made this
  way is not remembered as "the key behind this code". Known limit: while one relay of the list is
  down, every visit to a build this device has not remembered shows this caution again, also for a
  correct code from a real friend. That is safe but tiring, and a caution seen too often is pressed
  past. Whether a relay that never connected should count as missing is an open decision.
- **Two answers with the same stamp:** they could not be told apart, so they are not listed. The
  game says "Too many answers" and asks for a new code.
- **More than one match:** up to four are listed in random order, each with its stamp. The list is
  never sorted by the time a message claims. Back is the chosen button.
- **A code used before:** the game remembers on the device which key was behind each of the last 30
  codes. That key is listed first and marked. If the code now answers only with another key, the
  game says so before anything else.
- **Too many answers:** when a relay answer may have been cut short, or more keys answer than can
  be checked, the game says "Too many answers" and lists nobody. It never falls back to "Nothing
  found" or to a list of strangers.

The stamp is six small badges (eight shapes, eight colours, 36 bits) worked out from the public key
alone, so one player always has the same stamp. It is slow to work out on purpose: 2048 rounds of
SHA-256, a few milliseconds on a desktop and perhaps a tenth of a second on an old console, done
once per key and remembered. Making a key with a chosen stamp therefore takes about 2 to the power
36 slow tries (about 140 million million hashes), and with the check digits of a full code about a
thousand times more. That is out of reach for a casual stranger. It is not out of reach for someone
who spends days of graphics-card time on one child's short code, so the advice stays: only use
codes from people you know, and compare stamps.

The share screen says that an older game or the VR game needs only the first five numbers. A
4.0.0 or VR player sees no stamp on their own share screen, so when two players answer such a code
the pick page adds: "No stamp from your friend? Go back and ask for a new code from the newest
game." A 4.0.0 visitor who types the first five digits of a new code reaches the build as before,
without the new protection. The VR edition does not show check digits or stamps yet.

## Deleting a player

Until 4.0.0 this document said that a deletion request is sent when a player is deleted. That was
not what happened. The request went to one relay only, the first to connect, and to none at all
when online play had been switched off before the player was deleted, when a relay link was open
and not agreed to, or (reported, not confirmed by a second check) when the save came from
1.0.0-rc.14 or earlier. In each case the key was erased with the player, so nobody could ask again.
Data published by players deleted that way may still be on the relays, and the game has no way to
ask for its removal now. From 4.0.1 the steps are these.

A player who never published anything (no key in the save) is deleted on the spot. For anyone else
the game opens a page first, whether or not online play is switched on now:

1. The page names the relays this player used and offers "Keep the player", "Ask the servers, then delete" and "Delete on this
   device only". Nothing connects before a button is pressed.
2. On "Ask" the game opens one fresh connection per relay, sends the same deletion request to each
   and waits up to eight seconds for the answers.
3. Four outcomes are shown per relay: took the request, said no, no answer, could not connect.
4. Only when every relay took the request is the player erased. Otherwise the player and the key
   stay, and the page offers "Try again" (asks only the relays that have not taken it yet), "Delete
   anyway" and "Keep the player".

Which relays are asked: from 4.0.1 the save keeps the addresses the player published to (`rl`).
A save without the list (4.0.0 or older) is asked on the three defaults, plus the relays of a link
agreed to in the current visit. When such a save first publishes on 4.0.1, the list starts with the
three defaults, whatever relays are in use at that moment, because that is where the older data is.
The defaults always fit in the list and are asked first. Relays from links are kept up to eight; if
one more cannot be kept, the save notes it (`rlx`) and the page says "Some servers used before are
not in this list." A relay from a link is asked again on later visits without the link, because the
player's data went there; a relay that is gone shows as "could not connect" and "Delete anyway"
remains.

"Took the request" is not proof of deletion: a relay may keep the data, and copies made by others
are not touched. Codes older than the newest 200 are not named in the request. Deleting on the
device only removes the key, so no request can be sent later. In a browser that cannot open the
connection the page says so and offers only "Keep the player" and "Delete on this device only".
Backup copies that the game makes of a save it could not read may still hold a deleted player's key
and progress; 4.0.1 does not change that. The VR edition sends no request.

## Trust and safety

- Scores are reported by clients, so a leaderboard can be faked. Scores above the maximum possible for
  a song are ignored, and a row is shown only after its signature has been checked. From 4.0.1
  these checks go through the same queue as rooms and searches. An unchecked score never replaces a
  checked one, a score from one relay never pushes out the same player's score from another relay,
  and a score dated more than a minute ahead is not taken.
- Incoming data is validated field by field. Only preset names, looks and numbers are displayed.
- From 1.0.0-rc.4 the game checks event ids and signatures itself (`BTGNet.verifyEvent`) for everything
  that changes what a player sees or does: leaderboard rows, codes, room hosts and new room members.
  It no longer relies on the relay for this.
- Until 1.0.0-rc.14 that check could be skipped by a relay that sent a message already marked as
  checked. Both ways of doing so are closed and covered by a test.
- There is no open gallery. A build is reached only by its code. A build is an arrangement
  of blocks, and blocks can be arranged into shapes or letters, so players should only enter codes
  from people they know. Visiting a build is look-only.
- Codes are short and travel in the clear, so anyone watching a relay can see them. Until 4.0.0 a
  stranger who published under the same code could be listed first (the list was sorted by the time
  each message claimed), looked the same as the friend, and could push the friend out of the list.
  From 4.0.1 nothing about the list can be steered by a sender and a key seen for the first time
  is shown with its stamp before anything is entered; see
  "Codes, check digits and stamps".
- Dance rooms: a guest follows one host. If a second key claims to be host the guest is warned and
  no song starts. A room lists at most twelve other players. Team-goal coins need the player's own
  score to reach their share. A stranger who learns a room code can still fill the room or trigger
  the warning, which spoils that room; making a new room is the remedy. A room message dated more
  than a minute ahead is ignored. A message whose signature has not been checked changes only what
  is drawn for a player already in the list; it never replaces that player's last checked message,
  so it cannot keep a guest from following the host.
- Reactions are counted once per sender key, which a determined person could inflate. The district
  vote is counted the same way and is a guide for the makers, not a binding result. Neither goes
  through the signature queue: the game does not check their signatures itself.
- Per connection the client reads at most 300 frames a second of any kind (events, notices,
  anything else) and keeps bounded tables; frames over that are dropped unread. From
  4.0.1 a message is first tested cheaply, with no hashing: it must belong to an open subscription,
  have the right shape and size, match the filter that was asked for, and not exceed the filter's
  `limit` before the relay's end-of-stored mark. Duplicates are told apart by id and signature
  together, so a forged copy cannot hide the real message.
- Signature checks for rooms, leaderboards and code searches wait in one queue (at most 16 per
  relay, 48 in all, one per key and relay) and run one at a time from the game loop, never during a
  song, with a pause between checks of at least five times what one check costs on that device (two
  times while a code search is on the screen, so a search does not drag). Relays take turns.
- A relay is dropped for the rest of the session after three bad signatures, twenty messages within
  a minute whose kind or tag does not fit the filter, or five seconds in a row above 300 frames a
  second. A correctly signed message that is merely too long for its place (a room message over 400
  characters) is ignored and is no strike: an honest relay passes on what anyone signs, so counting
  it would let any stranger knock players offline. The player is told, the
  other relays stay in use, and switching online play off and on brings it back.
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
- The table above is from 12 December 2026. The changes of 4.0.1 were run only against the local
  test relay (`tests/relay.js`) and small servers inside the tests, in one desktop browser. They
  have not been run against the public relays or other relay software.
- While one relay of the list is down, a first visit to a friend's build by a correct full code
  shows "Not every server answered" every time and is not remembered. See "Codes, check digits and
  stamps". Whether to relax this is an open decision.
- Check digits and stamps make a swap harder. They prove nothing by themselves, they help only if
  the two friends compare the stamp, and nobody has yet watched whether children do.
- A relay can still hold data back, be slow, or pass on old data that its real author signed. A
  relay dropped for bad messages stays dropped until online play is switched off and on.
- In a dance room an unchecked message can still change what is drawn for a player who is already
  in the list, until that player's next checked message. It cannot steer the room.
- The VR edition carries the same network module, so the cheap tests and the limits per relay apply
  there too. It shows five-digit codes without check digits or stamps and sends no deletion
  request.
