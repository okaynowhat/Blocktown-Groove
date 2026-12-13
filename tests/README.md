# Tests

Run `npm install` in this folder first.

- `npm run es5`: checks that `play.html`, `index.html` and `net.js` use only ES5 syntax.
- `npm run crypto`: checks SHA-256 and Schnorr signing in `net.js` against the official BIP-340
  vectors and a reference library. Download the vectors first:
  `curl -o bip340-vectors.csv https://raw.githubusercontent.com/bitcoin/bips/master/bip-0340/test-vectors.csv`
- `npm run relay`: starts a small local Nostr relay on port 7777 that verifies every event. Open
  `play.html?relay=ws://localhost:7777` in two browser windows to try online play locally.
- `npm run backoff`: checks that the client backs off when a relay answers rate-limited or keeps refusing.
- `npm run real-relays`: publishes a few test events to the default public relays in a test namespace and
  reports acceptance, read-back, live delivery, replacement and pacing. Needs an open network connection.

## If the site deploy fails with "Deployment failed, try again later"

The Pages deployment is identified by the commit hash. When the first attempt for a commit fails on
GitHub's side, re-running the same commit can keep failing. Push any new commit and let the deploy
run again.
