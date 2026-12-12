# Tests

Run `npm install` in this folder first.

- `npm run es5`: checks that `play.html`, `index.html` and `net.js` use only ES5 syntax.
- `npm run crypto`: checks SHA-256 and Schnorr signing in `net.js` against the official BIP-340
  vectors and a reference library. Download the vectors first:
  `curl -o bip340-vectors.csv https://raw.githubusercontent.com/bitcoin/bips/master/bip-0340/test-vectors.csv`
- `npm run relay`: starts a small local Nostr relay on port 7777 that verifies every event. Open
  `play.html?relay=ws://localhost:7777` in two browser windows to try online play locally.
