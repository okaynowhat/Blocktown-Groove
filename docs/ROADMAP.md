# Roadmap ideas

Proposed after looking at what comparable games for this age group do (December 2026). Findings came
from search summaries and should be re-checked before relying on them. Sources are listed at the end.

## Proposed next features, in priority order

1. **Daily and weekly quests with no penalty for missing a day.** The standard loop in browser games such as Bloxd.io; rewards are coins. No streaks.
2. **Song story "weeks" and a Freeplay list.** The structure that made Friday Night Funkin' work; our districts and rivals map onto it directly.
3. **Accuracy grades and a skill rating from best scores.** As in osu!, this rewards skill, not time played.
4. **Party modifiers in dance rooms** (speed up, mirrored arrows, hidden arrows). Just Dance uses mid-song twists to keep group play fresh.
5. **Pets or companions that are earned, never bought.** The strongest collection hook on Roblox for this age.
6. **Preset emotes and quick phrases in rooms.** The safe-chat pattern used by kid-focused games.
7. **Build gallery with themed contests and preset reactions.** Extends build codes.
8. **Player vote on the next district or mode.** Cheap engagement without chat.
9. **More small modes on existing systems** (car tag, build race, co-op team score in rooms). Mode variety is a main draw of .io games.
10. **Seasonal outfit track that is free and whose rewards return later.** Keeps events fresh without fear-of-missing-out pressure.
11. **Break reminder and a plain-language parents page.** In line with children's design codes.

## Deliberately avoided

Paid random rewards, expiring exclusives, countdown offers, streaks that punish a missed day,
pay-to-win, free-text chat, typed usernames, adverts and analytics trackers.

## Technical follow-ups

- Run the online features against the public relays and on a real PS4, and record the results.
- Honour relay `rate-limited` replies with back-off, and show relay errors to the player.
- Optional: verify signatures of incoming events, or run a dedicated relay for the game.
- If real-time shared movement is ever wanted, use relays only to find friends and WebRTC for the data, with a relay-only fallback.

## Sources

- Bloxd.io modes and history: https://bloxd-io.fandom.com/wiki/Gamemodes , https://bloxd-io.fandom.com/wiki/Bloxd.io_History/2026
- Smash Karts retention on Poki: https://www.digitalcitizen.life/tall-teams-smash-karts-reaches-573-second-average-playtime/
- Roblox top experiences: https://games.gg/roblox/guides/most-popular-roblox-games-15-most-visited-experiences/
- Friday Night Funkin': https://fridaynightfunkin.wiki.gg/wiki/Friday_Night_Funkin%27
- Just Dance 2026 party mode: https://www.ubisoft.com/en-us/game/just-dance/2026/news-updates/5NJUNzf4Y05YKoZ7y4SixM
- osu! performance points: https://osu.ppy.sh/wiki/en/Performance_points
- Ofcom Children's Media Lives 2026: https://www.ofcom.org.uk/siteassets/resources/documents/research-and-data/media-literacy-research/children/children-media-lives-2026/childrens-media-lives-2026-summary-report.pdf
- UK ICO Children's Code tips for game designers: https://ico.org.uk/for-organisations/childrens-code-hub/top-tips-for-games-designers-how-to-comply-with-the-children-s-code
- Epic cabined accounts: https://www.epicgames.com/site/en-US/cabinedaccounts
- COPPA FAQ: https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- GDPR in Estonia (consent age 13): https://www.whitecase.com/insight-our-thinking/gdpr-guide-national-implementation-estonia
- Nostr games and peer-to-peer patterns: https://github.com/aljazceru/awesome-nostr , https://github.com/dmotz/trystero
- NIP-01 and NIP-78: https://github.com/nostr-protocol/nips/blob/master/01.md , https://github.com/nostr-protocol/nips/blob/master/78.md
- Relays accepting kind 30078: https://github.com/mwolf-net/nostr-relays
