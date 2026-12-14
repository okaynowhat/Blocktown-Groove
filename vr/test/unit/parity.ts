import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Loads functions straight out of the 2D game's play.html so the ports can be compared with it. */
const PLAY = fileURLToPath(new URL('../../../play.html', import.meta.url));

export const hasPlay = existsSync(PLAY);

if (!hasPlay) {
  // A standalone copy of vr/ has no 2D game next to it. The fixture checks still run.
  console.warn(`NOTICE: ${PLAY} not found, so the live comparisons with the 2D game are skipped; the committed fixture test/fixtures/downtown-parity.json is still checked.`);
}

/** Snapshot of the 2D game's Downtown grid and Sideways Sam's chart (generated from play.html). */
export interface ParityFixture {
  width: number;
  height: number;
  rows: string[];
  /** [half-beat index, lane] per note. */
  samChart: [number, number][];
}

export const fixture = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/downtown-parity.json', import.meta.url)), 'utf8')) as ParityFixture;

function extract(src: string, start: string): string {
  const i = src.indexOf(start);
  if (i < 0) throw new Error(`not found: ${start}`);
  let depth = 0;
  for (let j = src.indexOf('{', i); j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(i, j + 1);
  }
  throw new Error(`unbalanced: ${start}`);
}

export interface Original {
  genDown(): number[];
  genNotes(n: { name: string; dens: number; len: number }): { t: number; lane: number }[];
}

export function loadOriginal(): Original {
  const src = readFileSync(PLAY, 'utf8');
  const code = [
    'var MW=60,MH=44,BPM=112,BEAT=60/BPM;',
    extract(src, 'function RNG('),
    extract(src, 'function genDown('),
    extract(src, 'function genNotes('),
    'return {genDown:genDown,genNotes:genNotes};',
  ].join('\n');
  return new Function(code)() as Original;
}
