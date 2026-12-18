# Deploying Blocktown Groove VR

How to build the app, how it reaches GitHub Pages, how a release is made, and how to host it somewhere else. The app is plain static files: no server code, no network requests, nothing loaded from other sites.

Live address: https://okaynowhat.github.io/Blocktown-Groove/vr/ (the 2D game is at https://okaynowhat.github.io/Blocktown-Groove/). It is published from the repository okaynowhat/Blocktown-Groove.

Reminder: the app has been tested only in headless desktop Chromium and the IWER emulator, never on a real Meta Quest. Deploying it does not change that; see [TESTING.md](TESTING.md).

## 1. Building

Needs Node.js 22.12 or newer.

```sh
cd vr
npm ci            # install the pinned dependencies from package-lock.json
npm run check     # typecheck, unit tests, then the build
```

`npm run build` alone writes the app to `vr/dist/` (the folder is recreated each time and is ignored by git). The version is read from `vr/VERSION` and compiled into the page.

For development, `npm run dev` rebuilds on every change and serves `dist/` at http://localhost:8080/ (set `PORT` to change it). The dev build is not minified and its script is called `app.js`, not hashed.

### What is in `dist/`

| File | What it is |
|---|---|
| `index.html` | The page: all CSS inline, a content security policy, the version in `<meta name="version">`, and one script tag. |
| `net-<10 hex digits>.js` | The online worker (0.8.0): it signs and checks signatures for online play and has no network code. The app finds it by its hashed name, so it must be served from the same origin as the page (the content security policy has `worker-src 'self'`). |
| `app-<10 hex digits>.js` | The whole app and three.js as one minified script (about 1,074 KiB at 0.9.0, 1,046 KiB at 0.8.0, 981 KiB at 0.7.0, 925 KiB at 0.6.0, 891 KiB at 0.5.0, 840 KiB at 0.4.0). The name is a hash of the contents, so it changes whenever the code changes. The licence texts of bundled code are at the end of the file. |

There is nothing else: no images, fonts, audio files, service worker or manifest.

### Why it works under any path and from `file://`

- The script is referenced by a relative URL (`app-xxxxxxxxxx.js`, no leading slash), so the folder can be anywhere: the site root, `/vr/`, `/games/blocktown/`.
- It is a classic script (an IIFE bundle), not an ES module. Browsers refuse to load modules from `file://`; a classic script is fine.
- The app makes no requests while online play is off (the default): no `fetch`, no external fonts, images, analytics or scripts. The only network connections it can ever make are WebSockets to the three relays of the 2D game's online play, and only while online play is on for the player being played. The content security policy in `vr/src/index.html` enforces this: `default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src wss://relay.primal.net wss://relay.ditto.pub wss://relay.coinos.io; base-uri 'none'; form-action 'none'`. The end-to-end tests load the built page from `file://` and check that it starts with no console errors, and the desktop test checks that nothing is requested from another origin.
- Saves use `localStorage`, which is per origin; see section 6 about moving between hosts.

Three limits: online play needs the worker file, which a `file://` page cannot start, so it is refused there (everything else works). VR needs a secure context, so "Enter VR" is not offered on a `file://` page (it plays on the screen only). And the address of the app must end with a slash (`.../vr/`). Without the slash, a plain static host serves `index.html` but the relative script URL then points one folder up and the page fails to load. GitHub Pages redirects `/vr` to `/vr/` for you; other hosts may not.

## 2. GitHub Pages

The workflow is `.github/workflows/pages.yml`. It runs on every push to `main` and can be started by hand ("Run workflow"). It has three jobs:

| Job | What it does |
|---|---|
| `check` | The 2D game's checks (version consistency, old-browser syntax). Read-only. |
| `vr-build` | In `vr/`: `npm ci --ignore-scripts --no-audit --no-fund` and `npm run check`. Uploads `vr/dist` as the artifact `vr-dist` (kept 7 days). Read-only. |
| `deploy` | Waits for both jobs above. Copies the 2D site files into `_site/`, downloads `vr-dist` into `_site/vr/`, and publishes `_site` with the official Pages actions. It installs and builds nothing. |

Consequences worth knowing:

- Every push to `main` redeploys the VR app, not only a release.
- A failing VR check blocks the deploy of the whole site, including the 2D game. The reverse is also true.
- The repository's Pages setting must use "GitHub Actions" as its source.
- The VR app is at `/vr/` because of the line that downloads the artifact into `_site/vr`.

## 3. Releases

The VR app has its own version (semantic versioning; 0.1.0 was the first release, 0.2.0 "Downtown complete" the second, 0.3.0 "Downtown places" the third, 0.4.0 "Block Academy" the fourth, 0.5.0 "Districts two to four" the fifth, 0.6.0 "Vehicles (experimental, computer only)" the sixth and 0.7.0 "Districts five to ten" the seventh and 0.8.0 "Online" the eighth and 0.9.0 "Hand tracking, accessibility and performance" the ninth), independent of the 2D game's. Tags are `vr-v<version>`.

To make a release:

1. Choose the new version, for example `0.9.1`.
2. Change it in all of these, in one commit:
   - `vr/VERSION`
   - `vr/package.json` (`"version"`); `npm version 0.9.1 --no-git-tag-version` in `vr/` also updates `vr/package-lock.json`, which carries the version in two places. The release workflow does not check the lock file, so keep it in step.
   - `vr/CHANGELOG.md`: move the entries from `## [Unreleased]` under a new heading `## [0.9.1] - <date>`, in exactly that form.
3. Merge to `main`.

The workflow `.github/workflows/vr-release.yml` then runs, because `vr/VERSION` changed. It can also be started by hand. Job `build` (read-only):

- reads `vr/VERSION` and fails unless it is a semantic version, `vr/package.json` has `"version": "<that version>"` and `vr/CHANGELOG.md` has a line starting `## [<that version>]`;
- installs with `npm ci --ignore-scripts --no-audit --no-fund` and runs `npm run check`;
- checks the version appears in `vr/dist`, zips the contents of `vr/dist` (so `index.html` is at the top of the zip) as `blocktown-groove-vr-<version>.zip`, and cuts the changelog section for this version as the release notes.

Job `release` (the only one that can write to the repository) then creates the annotated tag `vr-v<version>` if it does not exist, and, if there is no release for it yet, a GitHub release titled "Blocktown Groove VR <version>" with the zip and the notes. Versions below 1.0.0 and versions with a suffix such as `-rc.1` are marked as pre-releases. Running it again does nothing if the tag and release exist.

Two things follow: a version number can be released only once (fix a mistake with the next version number), and the release is built from the commit that was on `main` when the workflow ran. The Pages deploy happens separately from the same push.

## 4. Hosting somewhere else

### Requirements

- **HTTPS**, or `localhost`. WebXR works only in a secure context. Over plain `http://` from another machine the page loads but the browser has no VR, so only "Play on this screen" works.
- **Any static file host.** There is no server code. A web server, a CDN, an object storage bucket with static website hosting, a folder on a school server: all fine.
- **For online play: the policy must name the relays, and the worker must be on the same origin.** Keep `connect-src` in `index.html` as shipped (the three `wss://` relays), do not add a stricter header that blocks WebSockets to them, and serve the `net-*.js` file next to the page with a JavaScript MIME type. Use `https://` for online play, as for VR; it is refused on a `file://` page because the worker cannot start there. (Online play was only tested from `http://127.0.0.1` against a test relay; nothing else was tried.) A host that adds its own `Content-Security-Policy` header must allow the same: `worker-src 'self'` and the three relay hosts in `connect-src`. Without them the game still plays offline; the Online page says it cannot connect.
- **A correct JavaScript MIME type** for the `.js` files (`text/javascript` or `application/javascript`) and `text/html` for the page. Most hosts do this by default; a host that sends `application/octet-stream` and `X-Content-Type-Options: nosniff` will break the page.
- **The address ends in a slash**, or the host redirects to it (section 1).
- **Not inside an iframe**, unless the iframe allows `xr-spatial-tracking`. This has not been tested here.
- **Cache headers** (suggested): the script's file name contains a hash of its contents, so it can be cached for a long time; `index.html` must not be, so a new version is picked up.

| File | Suggested `Cache-Control` |
|---|---|
| `app-<hash>.js` | `public, max-age=31536000, immutable` |
| `net-<hash>.js` | `public, max-age=31536000, immutable` |
| `index.html` | `no-cache` (the browser checks every time and gets a quick "not modified") |

The security policy is inside the page, so no extra security headers are needed. GitHub Pages sets its own cache headers, which cannot be changed.

### A. Any static host or bucket

1. Download `blocktown-groove-vr-<version>.zip` from the GitHub release (Releases page of the repository, tag `vr-v<version>`), or build it yourself and zip the contents of `vr/dist`.
2. Unzip it into an empty folder. You should see `index.html` and one `app-*.js` file directly in it.
3. Upload both files to a folder on your host, for example `vr/`, keeping the names. For a bucket with static hosting, upload them under a prefix and enable the host's static website (or CDN) feature, with HTTPS.
4. Set the cache headers above if your host lets you.
5. Open `https://your-host/vr/` (with the slash) in a browser, and in the Meta Quest Browser.

### B. A minimal nginx example

This is an example and has not been tested here. It assumes the zip was unzipped into `/var/www/site/vr/`, that TLS is already set up, and that nginx's default `mime.types` is included (it maps `.js` to a JavaScript type).

```nginx
server {
    listen 443 ssl;
    server_name example.org;
    # ssl_certificate and ssl_certificate_key as for your other sites

    root /var/www/site;

    # The app needs the trailing slash.
    location = /vr { return 301 /vr/; }

    location /vr/ {
        index index.html;
        add_header Cache-Control "no-cache";
    }

    # The script's name is a content hash, so it can be cached for a year.
    location ~ ^/vr/app-[0-9a-f]{10}\.js$ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
}
```

### C. Testing on your own computer, and from a headset

On the computer, either of these serves the built folder (run `npm run build` first):

```sh
npx serve dist                                  # http://localhost:3000/  (needs to download the package once)
python3 -m http.server 8080 --directory dist    # http://localhost:8080/
```

`npm run dev` also works and serves on port 8080.

Reaching it from a headset on the same network:

- `http://<your-computer's-address>:8080/` loads the page in the Meta Quest Browser, but it is not a secure context, so VR will not be offered. That is enough to check that the page loads.
- For VR, use `localhost` on the headset. Turn on developer mode for the headset, connect it to the computer with a USB cable, accept the debugging prompt on the headset, then run `adb reverse tcp:8080 tcp:8080` on the computer and open `http://localhost:8080/` in the Meta Quest Browser. The browser treats `localhost` as secure. Chrome's remote debugging page (`chrome://inspect`) has a port forwarding option that does the same job; it has not been tried here.
- Or put the files on an HTTPS host (section A). For a certificate you make yourself, whether the headset's browser accepts it for WebXR is untested here.

## 5. Moving the app to its own repository

Nothing in the app depends on its place in this repository except the pieces listed here. Steps:

1. Copy the contents of `vr/` to the root of the new repository, including `package-lock.json`, `VERSION`, `CHANGELOG.md`, `docs/` and `.gitignore`.
2. Put the workflows in `.github/workflows/` of the new repository and change them as in the table. Copy only `vr-release.yml`; the new repository needs its own Pages workflow that builds in the repository root and publishes `dist/` (the part of `pages.yml` that does this is `vr-build` plus a deploy of the artifact at the site root).
3. Fix the parity tests (see below).
4. In this repository, remove the VR build and the "Add the VR app under /vr/" step from `pages.yml`, and point the links to the new address.

Lines that mention `vr/` (or the `vr` folder) in the two workflows, and what to do with them in the new repository:

| File and line | Text | Change |
|---|---|---|
| `.github/workflows/pages.yml` line 43 | comment: `vr/package-lock.json` | Delete with the job (in this repository) |
| `.github/workflows/pages.yml` line 56 | `working-directory: vr` | In the new repository's own Pages workflow, remove it. In this repository, delete the job (lines 42 to 65) |
| `.github/workflows/pages.yml` line 63 | `path: vr/dist` | New repository: `path: dist`. This repository: delete |
| `.github/workflows/pages.yml` lines 85 to 89 | step "Add the VR app under /vr/", `path: _site/vr` | Delete from this repository (and `vr-build` from `needs` on line 69) |
| `.github/workflows/vr-release.yml` line 3 | comment `vr/VERSION` | Update the comment |
| `.github/workflows/vr-release.yml` line 9 | `paths: [vr/VERSION]` | `paths: [VERSION]` |
| `.github/workflows/vr-release.yml` line 34 | `< vr/VERSION` | `< VERSION` |
| `.github/workflows/vr-release.yml` line 35 | message text `vr/VERSION` | `VERSION` (cosmetic) |
| `.github/workflows/vr-release.yml` lines 36 and 37 | `vr/package.json`, `vr/CHANGELOG.md` | `package.json`, `CHANGELOG.md` (also the message texts) |
| `.github/workflows/vr-release.yml` line 43 | `working-directory: vr` | Delete the line |
| `.github/workflows/vr-release.yml` lines 51 and 52 | `vr/dist` | `dist` |
| `.github/workflows/vr-release.yml` line 53 | `... vr/CHANGELOG.md` | `CHANGELOG.md` |

The names `vr-release`, `vr-release.yml`, the tag prefix `vr-v` and the zip name `blocktown-groove-vr-<version>.zip` do not point at a folder and can stay; the tag prefix can be dropped if you want, but then change line 83 (`tag="vr-v$V"`) too.

Other things that break when the folder moves:

- `vr/test/parity2d.mjs` line 8 finds `play.html` two folders up from `vr/test/`, which is the repository root today. In the new repository that path leaves the repository, `play.html` is not found, and the live comparisons with the 2D game (the map, the charts, the music step by step, the shared strings and the check that the snapshot is current; the six places' scripted visits are replayed from the snapshot and keep running) are skipped with a printed notice. The tests against the committed snapshot `vr/test/fixtures/downtown-parity.json` still run, so parity is not lost, but the snapshot is then only as current as its last update (`node scripts/make-parity-fixture.mjs` regenerates it from `play.html`). For the live comparison, point `parity2d.mjs` at a copy of `play.html` (a pinned checkout of the 2D repository in CI, or a committed copy) and keep it up to date.
- `vr/README.md` links to `../README.md` and mentions `../play.html`; links in other files that go up a folder need new targets. The `test/fixtures` folder moves with the app.
- The root `index.html` and `README.md` of this repository link to `vr/`; the live address changes with the new repository's Pages address.
- Saves live in `localStorage`, which belongs to an origin. On a new address, players start with an empty save (see section 6).

## 6. Rollback

Pick the case that fits.

**You host it yourself.** Download the zip of the previous release (Releases page, tag `vr-v<older version>`; for example `vr-v0.8.0` if 0.9.0 must be withdrawn), unzip it over the same folder, and upload it. Because the script's file name is a hash, the old and new scripts can sit side by side; the page decides which one is used, so switching `index.html` back is what matters. Delete the newer `app-*.js` afterwards.

**GitHub Pages.** Either revert the bad commit on `main` (`git revert <commit>`, push) and let `pages.yml` redeploy, or open Actions, choose an earlier successful "Deploy to GitHub Pages" run and re-run all of its jobs, which rebuilds that commit. The second route has not been tried here. The site can take a few minutes to show the change, and browsers that kept `index.html` may need a reload.

**A bad release.** A tag, once made, stays, and the release workflow skips versions whose tag exists. Do not try to re-release the same number. Fix forward: revert or repair the code, then release the next version (for example 0.1.2) with a new changelog entry. If you must withdraw a release, edit it on the GitHub Releases page; deleting a tag is a manual step done by the repository owner.

**Saves and rollback.** Version 0.9.0 keeps `fmt: 7`; its only new saved values are optional per-player settings, so rolling back from 0.9.0 to 0.8.0 is safe (0.8.0 ignores them and drops them on its next save, which puts them back to their defaults). A save is `fmt: 7` since 0.8.0 (0.7.0 wrote `fmt: 6`, 0.5.0 and 0.6.0 `fmt: 5`, 0.4.0 `fmt: 4`, 0.3.0 `fmt: 3`, 0.2.0 `fmt: 2`, 0.1.0 `fmt: 1`). Once a save has been played in 0.8.0 it does not go back: if you roll back from 0.8.0 to 0.7.0 or older, that older app reads a `fmt: 7` save as newer, leaves it exactly as it is, starts a new game that is not saved, and tells the player (see [ARCHITECTURE.md](ARCHITECTURE.md) section 9). The 0.8.0 save, with every player's progress, online switch and signing key, is safe and comes back when 0.8.0 or a newer version is served again, but progress made in the older version meanwhile is not kept. The signing key matters because a player's published scores and builds are tied to it. The other way round is safe: 0.8.0 converts a 0.7.0, 0.6.0 or older save after copying the original to a backup key. Do not change the save format without a migration, and mention format changes in the changelog.
