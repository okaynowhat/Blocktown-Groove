# Blocktown Groove device review

Use one commit per record. Link the completed record to [#8](https://github.com/okaynowhat/Blocktown-Groove/issues/8) and [#9](https://github.com/okaynowhat/Blocktown-Groove/issues/9) for The Last Ferry or [#18](https://github.com/okaynowhat/Blocktown-Groove/issues/18) for Radio. Keep the original browser data and test in a separate profile. No names, room codes, keys or player save files belong in a public report.

## 1. Capture the accelerated run

In a clean Git checkout on a computer with hardware WebGL2 and Node 22.12 or newer, run the following from the root. The installer uses the pinned browser dependency. If using a local Chromium executable, set `CHROMIUM` to its absolute path and omit the browser installation line. Prefer the pinned browser: a system Chromium 150 stopped at the desktop group because it rejects the empty page the test opens.

```sh
git rev-parse HEAD
npm ci --prefix vr --ignore-scripts
npm ci --prefix tests/browser --ignore-scripts
(cd tests/browser && ./node_modules/.bin/playwright install chromium)
node tests/verify-webxr.mjs
```

The [runner](../tests/verify-webxr.mjs) builds WebXR, clears test filters, requests GPU rendering and records the browser and renderer in both the gameplay and allocation sessions. It creates a new directory under `vr/test-results` and prints its path. Keep the original log and screenshots locally. Review `report.json` before sharing it. A nonzero exit, missing report, software renderer or changed checkout leaves the check open. Compare CPU, frame times, draw calls and allocation with the [existing budgets](../vr/test/e2e/run.mjs). Record skipped checks separately. A pass here covers the emulator only.

## 2. Record physical devices

Use the same review commit for the 2D files and the built WebXR files under `vr/dist`. WebXR requires a suitable secure origin on the headset. Use a private test host for the reviewed files. Record browser and OS versions, input, language, reading distance, frame pacing, audio delay, observed problems and retest outcome. For rooms use a controlled relay with test profiles. Keep headset driving disabled.

Commit ________ • Date ________ • GPU report ________ • Previous build used for saves ________

| Device and input | Route | Pass, fail or pending | Observations and retest |
| --- | --- | --- | --- |
| PS4 Pro, pointer only | Start with Sam, earn the cap, follow a pin, light a stage, complete delivery and save the poster. Restart the browser and inspect progress. | Pending | |
| PS4 Pro, controller only | Repeat that route. Check navigation, steering, sound, pause, consent and mixed-room recovery. | Pending | |
| Phone, portrait | Start fresh, change text size, try Tap and Lanes, test touch reach and safe areas. Leave during a song and resume. | Pending | |
| Same phone, landscape | Rotate during play. Follow the ferry route, switch profiles and round-trip a travel file into an empty slot. | Pending | |
| Quest 2 | Run the [headset checklist](../vr/docs/TESTING.md). Include seated height, reach, low detail, tracking loss, captions and network recovery. | Pending | |
| Newer Quest, specify model | Repeat the same checklist. Compare controller and hand tracking, readability, frame times and comfort. | Pending | |

Stop a headset session if uncomfortable. Record the last completed step. Keep untested steps pending. Record any failure with exact steps, expected and actual results, fix commit and a repeat on the original device.

## 3. Observe first visits

Use five consenting first-time players and fresh saves. Ask each person to start a dance without giving directions. Time from the first interactive screen to the first playable dance. Note where guidance was needed. After a win ask what they earned and where they would go next. Observe a family profile switch and whether a builder recognises the stage at the show. No telemetry.

| Session | Seconds to dance | Unaided within 90 s | Prize and destination understood | Help or blocker | Radio only, resumed set unaided |
| --- | --- | --- | --- | --- | --- |
| A | | Pending | | | |
| B | | Pending | | | |
| C | | Pending | | | |
| D | | Pending | | | |
| E | | Pending | | | |

For [Block Party](BLOCK_PARTY.md) the start target is at least four of five. Record observed family and builder outcomes separately. On the Radio branch also reload after song one and ask each player to continue. Confirm that the completed turn remains and the next song is available. Record results for that build separately.

## 4. Review the evidence

- [x] Attach the reviewed GPU results and document any expected skips. Done for 2.0.0: [report](WEBXR_GPU_RESULTS.json) and [notes](FERRY_CHECKS.md#hardware-gpu-run-and-release--26-december). Repeat for later builds.
- [ ] Complete the device rows and link the two headset records.
- [ ] Count unaided starts and record observed player blockers.
- [ ] Repeat failures on the same devices after fixes.
- [ ] Review the branch and release decision separately from the tests.
