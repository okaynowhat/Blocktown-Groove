// Regenerates test/fixtures/online-parity.json: the 2D game's online code run through the scripted
// cases in test/onlineScenarios.mjs (messages sent, messages accepted or refused, a dance room as a
// guest sees it, the team goal and the medals). Run after the 2D game changes its online code:
// node scripts/make-online-fixture.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { online2d } from '../test/parity2d.mjs';
import { run2dOnline } from '../test/onlineScenarios.mjs';

const out = fileURLToPath(new URL('../test/fixtures/online-parity.json', import.meta.url));
writeFileSync(out, `${JSON.stringify({ source: 'play.html (2D game), run by vr/test/onlineScenarios.mjs', ...run2dOnline(online2d()) }, null, 1)}\n`);
console.log(`wrote ${out}`);
