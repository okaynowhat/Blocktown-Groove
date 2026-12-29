# Roadmap

This plan turns the December 2026 competitor research into releases. Each release is small enough to
ship and test on its own, follows semantic versioning, and gets a changelog entry and a "What's new"
screen. The research came from search summaries, so the findings are leads, not proof. Sources are at
the end.

## Principles for every release

- **Runs on the weakest target.** Plain ES5, Canvas 2D, pointer-only play must work, automatic detail reduction stays on.
- **Safe for children.** No free text, no typed names, no adverts, no trackers, online off by default.
- **No pressure mechanics.** No paid random rewards, expiring exclusives, countdown offers, punishing streaks or pay-to-win.
- **Both languages.** Every new string ships in English and Estonian.
- **Release checklist.** Old-browser syntax check, console-like pointer run, simulated controller run, slow-processor run, two-player run against the local relay, changelog entry, version bump in `VERSION` and `play.html`.

## Overview

| Version | Theme | Main finding it answers | Size |
|---|---|---|---|
| 0.8.1 | Hardening | Online play is unproven on real relays and on the PS4 | Relay handling shipped in 0.9.0, real relays confirmed in 1.0.0-rc.1, PS4 run still open |
| 0.9.0 | Daily Groove | Daily challenges and skill-based scoring drive return visits | Shipped |
| 0.10.0 | Party Rooms | Playing with friends is the strongest retention driver | Shipped |
| 0.11.0 | Companions | Earned pets are the top collection hook for this age | Shipped |
| 0.12.0 | Builders | Sharing creations keeps sandbox players engaged | Shipped |
| 0.13.0 | More Modes | Mode variety is the main draw of browser games | Shipped (vote open, winner not yet announced) |
| 0.14.0 | Seasons and Care | Events keep a game fresh; children's design codes ask for break nudges | Shipped |
| 1.0.0-rc.1 | Release candidate | Third district, Block Academy, frozen formats, online play confirmed on real relays | Shipped |
| 1.0.0-rc.2 | Release candidate 2 | Fourth district, Lightning Hills, and academy Course 2 | Shipped |
| 1.0.0-rc.4 | Release candidate 4 | Hardening after an adversarial review | Shipped |
| 1.0.0-rc.6 | Release candidate 6 | Fifth district, Neon Night, and exit to the home page | Shipped |
| 1.0.0-rc.7 | Release candidate 7 | Sixth district, Cloud Harbour, and academy Course 3 | Shipped |
| 1.0.0-rc.8 | Release candidate 8 | Seventh district, Desert Circuit, and paged menus | Shipped |
| 1.0.0-rc.9 | Release candidate 9 | Eighth district, Volcano Valley, and academy Course 4 | Shipped |
| 1.0.0-rc.10 | Release candidate 10 | Ninth district, Coral Deep, and academy Course 5 | Shipped |
| 1.0.0-rc.11 | Release candidate 11 | Tenth district, Star Station, and academy Course 6 | Shipped |
| 1.0.0-rc.12 | Release candidate 12 | Bitcoin ideas in ordinary play: the player's node, delivery fees, the coin limit | Shipped |
| 1.0.0-rc.13 | Release candidate 13 | Six places in Downtown, the halving festival and node neighbours | Shipped |
| 1.0.0-rc.14 | Release candidate 14 | Security fix: the game's signature check could be skipped by a dishonest relay | Shipped |
| 1.0.0 | Stable | Promote the release candidate | Shipped from rc.16 without the PS4 Pro run, which stays open |
| 2.0.0 | The Last Ferry | Ten connected chapters, a touring stage, map pins, Tap and Lanes, protected travel copies. See [THE_LAST_FERRY.md](THE_LAST_FERRY.md) | Shipped with device and first-time player sessions unverified |
| 3.0.0 | Blocktown Radio | A three-song set, ten listener requests, a light desk, family broadcast, coaching, set cards and a closing show. See [BLOCKTOWN_RADIO.md](BLOCKTOWN_RADIO.md) | Shipped with device and first-time player sessions unverified |
| 4.0.0 | The Night Line | Five tram lines with a route workshop, shared turns and the First Light finale. See [THE_NIGHT_LINE.md](THE_NIGHT_LINE.md) | Shipped with the pilot playtest, device and first-time player sessions unverified |
| 4.0.1 | Online fixes | Check digits and stamps for build and challenge codes, relay links through the grown-up page, limits on what a relay can make the game do, and a deletion request that reaches every relay. See [ONLINE.md](ONLINE.md) | Shipped, checked on a local test relay only. Public relays, devices and child sessions unverified |
| 4.1.0 | Honest and gated | The pages say only what has been tried, a late press after a song chooses nothing, one gate decides whether a version may go out, and the Low findings of the 4.0.0 review are sorted. See [LOW_FINDINGS.md](LOW_FINDINGS.md) | Shipped, checked in one desktop browser on one machine. The workflows have not run on GitHub with these changes. Devices and child sessions unverified |
| 4.2.0 | Safe saves and tune-up | Sam's Locker, one tab per dancer and the Tune-up Bench. See [FORMATS.md](FORMATS.md) and [CARNIVAL_WEEK.md](CARNIVAL_WEEK.md) | Shipped, checked in one desktop browser on one machine. The workflows have not run on GitHub with these changes. Devices and child sessions unverified |
| 4.3 to 5.0.0 | Carnival Week | A first evening on a real PS4 Pro (Gate A), then a parade float to build and drive. See [CARNIVAL_WEEK.md](CARNIVAL_WEEK.md) and [GATE_A.md](GATE_A.md) | Planned. No dates, and parts may change or be left out |

Sizes are relative: small is about a day of focused work, medium two to three, large four or more.

## 0.8.1 Hardening

**Goal:** know that what already exists works outside the test bench.

- Run every online flow against the public relays and record which relays accept and return the messages.
- Handle relay replies: show "saved" or the refusal reason, and back off when a relay says `rate-limited`.
- Drop relays that fail repeatedly during a session and show a clear message when none is reachable.
- Play through both districts on a real PS4 Pro and write down controller behaviour, sound and speed.
- Fix what those two test passes find.

**Done when:** a results table is in `docs/ONLINE.md`, the relay list reflects it, and a PS4 test note is in the repository.
**Needs:** a person with a PS4 Pro and an open network connection.

## 0.9.0 Daily Groove

**Goal:** a reason to come back tomorrow that never punishes a missed day.

- **Quests:** three daily and one weekly, drawn from a fixed pool (win a battle, deliver twice, place 20 blocks, full combo on any song). Rewards are coins and blocks. Unfinished quests simply rotate out.
- **Accuracy grades:** every battle ends with a grade from C to S, and each song keeps its best grade.
- **Groove rating:** one number built from the player's best scores across all songs, shown on the profile card and leaderboard.
- **Freeplay:** a song list reachable from the pause menu without going online, with grade and best score per song.

**Done when:** quests rotate by date without a server, grades and rating survive a reload, and Freeplay works with online switched off.
**Risk:** date-based rotation depends on the device clock; use the local date only for choosing quests, never for removing rewards.

## 0.10.0 Party Rooms

**Goal:** make dance rooms something a group replays.

- **Modifiers** chosen by the host: faster arrows, mirrored lanes, arrows that fade before the line.
- **Preset emotes and quick phrases** in the lobby and after a song, picked from a short fixed list.
- **Team goal:** an optional co-op mode where the room's combined score must pass a target.
- **Rematch flow:** results screen with medals and a one-press rematch for the host.

**Done when:** two simulated players complete a modified song, exchange emotes and finish a team goal against the local relay, with message rates still under ten a minute per player.
**Depends on:** 0.8.1, because it adds message types.

## 0.11.0 Companions

**Goal:** a collection that is earned through play.

- Six small original companions that follow the player in the city and dance during battles.
- Each is unlocked by a clear achievement (an S grade, ten deliveries, finishing a district, a weekly quest).
- A collection screen in the wardrobe showing owned companions and how to earn the rest.
- The active companion appears on the profile card and in dance rooms.

**Done when:** every companion can be earned in a test run and none can be bought.
**Risk:** more moving sprites on screen; companions are skipped at the lowest detail level.

## 0.12.0 Builders

**Goal:** give builders an audience.

- **Gallery:** a list of recently shared builds to visit, alongside entering a code.
- **Themed contest:** a weekly building theme from a fixed list, with visitors leaving one of four preset reactions.
- **New blocks:** coloured blocks, glass and lamps, bought with coins. (Ramps were planned and not built.)
- **Photo mode:** hide the interface and frame a screenshot.

**Done when:** a build shared by one simulated player appears in another's gallery, reactions are counted once per player, and new blocks save and load.
**Risk:** an open gallery shows strangers' builds. The gallery ships behind the online switch and can be limited to code-only if abused. (It was: 1.0.0-rc.4 removed the open gallery after a security review showed builds can spell words.)

## 0.13.0 More Modes

**Goal:** variety built on systems that already exist.

- **Car tag:** one driver is "it"; tagged by touch, timed rounds, against bots offline or friends in a room.
- **Build race:** copy a small pattern faster than the others.
- **District vote:** players vote on the theme of the third district from three options, counted through the relays.
- The winning district is designed and announced in this release and built for 1.0.0 or later.

**Done when:** both modes are playable offline against bots, and the vote shows a tally.
**Risk:** car tag between real players needs position updates. It ships bot-only first; real-time play would need peer-to-peer connections, which is a separate decision.

## 0.14.0 Seasons and Care

**Goal:** freshness without fear of missing out, and care features parents expect.

- **Season track:** a free line of cosmetic rewards earned by playing, changing every few weeks. Past seasons stay available to finish later.
- **Break reminder:** a gentle prompt after a long session, adjustable or off in settings.
- **Settings screen:** volume, arrow speed, colour-blind arrow shapes, break reminder.
- **Parents page:** a plain-language page on the site about what the game stores and sends.

**Done when:** an old season can still be completed, and all settings persist per player.

## 1.0.0-rc.1 Release candidate (shipped)

- Third district, Frosty Harbour, chosen by the project owner instead of waiting for the vote.
- Block Academy: two courses of seven lessons on how Bitcoin works. See [BITCOIN_ACADEMY.md](BITCOIN_ACADEMY.md).
- Wardrobe tabs, Freeplay unlocks, a display cache for speed, and frozen formats. See [FORMATS.md](FORMATS.md).
- Online play confirmed on three public relays. See [ONLINE.md](ONLINE.md).

## 1.0.0 Stable (shipped)

- The rc.16 build promoted unchanged on 26 December 2026.
- Still open: play it on a PS4 Pro (controller, pointer, sound, speed and online play), on a phone and on a Quest headset, and fix what that finds in a later release.

## Next: Carnival Week (4.3 to 5.0.0)

The stages from here are those of the [Carnival Week plan](CARNIVAL_WEEK.md). It is a plan without dates. In short:

- **4.2 Safe saves and tune-up (built).** Sam's Locker (the dancer's last good copies, and a second open tab announced at once, which closes review items M4 and M5) and the Tune-up Bench (a few minutes to try buttons and sound timing on this screen).
- **Gate A.** One evening on a real PS4 Pro with a child, following the one page checklist in [GATE_A.md](GATE_A.md), then a phone. No new feature after 4.2 starts without its written results.
- **4.3 Garage pilot.** Fixes from Gate A and the Float Garage in Downtown only.
- **4.4 First round.** Last Float Dancing and the Horn Box.
- **4.5 Ideas in play.** The Parade Van and the two Midway stalls, with one glossary in both languages.
- **4.6 Together.** Two on one pad, the Carnival Card and a new start screen.
- **5.0.0.** A frozen candidate, a second independent review, a native Estonian read and two weeks of real play.

The older list below still holds where it does not disagree with that plan. The VR items in it wait: the plan freezes the VR edition until a headset exists.

## After 4.0

- Run the device and first-time player sessions that 1.0.0 to 4.0.0 shipped without ([issue 31](https://github.com/okaynowhat/Blocktown-Groove/issues/31)), starting with the Night Line pilot playtest, and fix what they find.
- Quest 2 and newer Quest sessions before headset driving is enabled or WebXR leaves alpha.
- Open from 4.0.1: decide whether a relay that never connected should still count as missing in a code search (see the known limits in [ONLINE.md](ONLINE.md)), run the online fixes against the public relays, and have the new Estonian text reviewed.
- Open from 4.1.0: see the workflows run once on GitHub, look at the repository settings for `main` and the Pages environment, and decide on the Low findings that were accepted ([LOW_FINDINGS.md](LOW_FINDINGS.md)).
- Night Line follow-ups that were left out of 4.0.0: station art for each line, the animated passenger ride in First Light and an optional stationary WebXR line map.

## After 1.0

- An eleventh district guided by the vote (Clockwork Town, Rooftop Gardens or Jungle Falls). Districts five to ten (1.0.0-rc.6 to rc.11) were vote options picked by the makers, because the vote has never run with real players.
- A third academy course for older players and a "spot the scam" practice mode.
- Party room extras and more small modes as players ask for them.

## Deliberately not planned

Paid currency, loot boxes, typed names, free-text chat, friend lists, adverts, analytics trackers and
accounts. Real-time shared movement stays out until a peer-to-peer approach has been tried on the
target console. All characters, music and art stay original to this game.

## Sources

- Bloxd.io modes and history: https://bloxd-io.fandom.com/wiki/Gamemodes , https://bloxd-io.fandom.com/wiki/Bloxd.io_History/2026
- Smash Karts retention on Poki: https://www.digitalcitizen.life/tall-teams-smash-karts-reaches-573-second-average-playtime/
- Roblox top experiences: https://games.gg/roblox/guides/most-popular-roblox-games-15-most-visited-experiences/
- Friday Night Funkin': https://fridaynightfunkin.wiki.gg/wiki/Friday_Night_Funkin%27
- Just Dance 2026 party mode: https://www.ubisoft.com/en-us/game/just-dance/2026/news-updates/5NJUNzf4Y05YKoZ7y4SixM
- osu! performance points: https://osu.ppy.sh/wiki/en/Performance_points
- Ofcom Children's Media Lives 2026: https://www.ofcom.org.uk/siteassets/resources/documents/research-and-data/media-literacy-research/children/children-media-lives-2026/childrens-media-lives-2026-summary-report.pdf
- UK ICO Children's Code tips for game designers: https://ico.org.uk/for-organisations/childrens-code-hub/top-tips-for-games-designers-how-to-comply-with-the-children-s-code
- Battle passes and fear of missing out: https://arxiv.org/pdf/2305.07392
- Proposed EU Digital Fairness Act: https://www.osborneclarke.com/insights/proposed-eu-digital-fairness-act-targets-addictive-design-dark-patterns-and-unfair
- Epic cabined accounts: https://www.epicgames.com/site/en-US/cabinedaccounts
- COPPA FAQ: https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- GDPR in Estonia (consent age 13): https://www.whitecase.com/insight-our-thinking/gdpr-guide-national-implementation-estonia
- Nostr games and peer-to-peer patterns: https://github.com/aljazceru/awesome-nostr , https://github.com/dmotz/trystero
- NIP-01 and NIP-78: https://github.com/nostr-protocol/nips/blob/master/01.md , https://github.com/nostr-protocol/nips/blob/master/78.md
- Relays accepting kind 30078: https://github.com/mwolf-net/nostr-relays
