import { describe, expect, it } from 'vitest';
import { MAP_W, genDowntown } from '../../src/world/map';
import { BEAT, generateChart } from '../../src/game/chart';
import { SIDEWAYS_SAM } from '../../src/game/rivals';
import { fixture, hasPlay, loadOriginal } from './parity';

const rows = (map: ArrayLike<number>) => Array.from({ length: map.length / MAP_W }, (_, y) => Array.from(map).slice(y * MAP_W, (y + 1) * MAP_W).join(''));
const chart = () => generateChart(SIDEWAYS_SAM).map((n) => [Math.round((n.t * 2) / BEAT), n.lane]);

describe('parity with the 2D game, through the committed fixture (D3)', () => {
  it('the VR Downtown grid matches the fixture', () => {
    expect(rows(genDowntown())).toEqual(fixture.rows);
  });

  it('Sideways Sam\'s VR chart matches the fixture', () => {
    expect(chart()).toEqual(fixture.samChart);
  });

  it.runIf(hasPlay)('the fixture still matches play.html', () => {
    const o = loadOriginal();
    expect(rows(o.genDown())).toEqual(fixture.rows);
    expect(o.genNotes({ name: SIDEWAYS_SAM.name, dens: SIDEWAYS_SAM.dens, len: SIDEWAYS_SAM.len }).map((n) => [Math.round((n.t * 2) / BEAT), n.lane])).toEqual(fixture.samChart);
  });
});
