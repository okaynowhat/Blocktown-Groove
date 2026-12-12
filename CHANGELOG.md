# Changelog

All notable changes to Blocktown Groove are recorded here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). While the version is below 1.0.0 the game is still
untested on a real PS4, and save data or online message formats may change between minor versions.

## [Unreleased]

### Added
- Release workflow: tags and publishes a GitHub release for the version in the `VERSION` file.
- Phased roadmap in `docs/ROADMAP.md`.

## [0.8.0] - 2026-12-12

### Added
- Online play over the Nostr protocol, off by default and switched on under MENU, then Online.
- Leaderboards and practice mode for all eight songs.
- Dance rooms: create a room, share the five-digit code, and everyone dances the same song while scores are compared.
- Challenge codes: publish your best score on a song for a friend to beat.
- Build codes: share the blocks you placed in a district and visit a friend's build.
- Points in every dance battle, with a personal best per song.
- A "What's new" screen shown once after each update, and the version number on the title screen.
- `net.js`: SHA-256, BIP-340 Schnorr signing and a small Nostr client in plain ES5, with no BigInt.
- "What's new" and "For parents" sections on the landing page.

### Changed
- The pause menu has a new Online entry.

### Security and privacy
- Incoming online data is validated strictly and only preset names, looks and numbers are ever shown. There is no free text.
- Each player gets a random signing key that stays in the browser's storage.

## [0.7.0] - 2026-12-12

### Added
- Pause menu (P, Esc, Options or the MENU button) with resume, rules, language and switch player.
- Automatic pause when the browser tab is hidden.
- Delete a player from the player screen, with confirmation.
- Placed and broken blocks are saved per player and district.

## [0.6.0] - 2026-12-12

### Added
- Second district, Sunset Shore, reached by ferry after winning the Groove Crown: three rivals and a boss with double arrows, a shell hunt, ice cream deliveries, its own song and five outfit pieces.
- Sharp rendering at the screen's own resolution, with automatic reduction of resolution and effects on slow devices.
- New city art: building walls and shadows, kerbs, crossings, trees, palms, foam, detailed cars, confetti.

### Changed
- Districts are data driven. The wardrobe lists both districts' prizes.

## [0.5.0] - 2026-12-12

### Added
- Estonian translation of the whole game, with a language switch.
- Three player profiles per device.
- Character creator and the wardrobe at Stylist Sky with five purchasable extras.

### Changed
- Rival prizes are now the neon cap, star shades and comet jacket.

## [0.4.0] - 2026-12-12

### Changed
- Redesigned in-game interface: floating HUD cards, icon buttons, prompts, minimap frame and new title, help, battle and result screens.

## [0.3.0] - 2026-12-11

### Added
- Estonian on the landing page.
- GitHub Pages deployment workflow.

### Changed
- Redesigned landing page.

## [0.2.0] - 2026-12-11

### Added
- Landing page with goal, rules and controls.
- In-game How to Play screen.

## [0.1.0] - 2026-12-11

### Added
- First playable version: a blocky city with building, driving, pizza deliveries, rhythm dance battles and the Shrinking Dance Floor.

[0.8.0]: https://github.com/okaynowhat/Blocktown-Groove/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/okaynowhat/Blocktown-Groove/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/okaynowhat/Blocktown-Groove/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/okaynowhat/Blocktown-Groove/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/okaynowhat/Blocktown-Groove/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/okaynowhat/Blocktown-Groove/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/okaynowhat/Blocktown-Groove/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/okaynowhat/Blocktown-Groove/releases/tag/v0.1.0
