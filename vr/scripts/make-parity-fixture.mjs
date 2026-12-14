// Regenerates test/fixtures/downtown-parity.json from ../play.html (the 2D game).
// Run after the 2D game changes a rule the VR port shares: node scripts/make-parity-fixture.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { load2d, snapshot } from '../test/parity2d.mjs';

const out = fileURLToPath(new URL('../test/fixtures/downtown-parity.json', import.meta.url));
writeFileSync(out, `${JSON.stringify(snapshot(load2d()), null, 1)}\n`);
console.log(`wrote ${out}`);
