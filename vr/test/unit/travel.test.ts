import { expect, it } from 'vitest';
import { newProfile } from '../../src/save/schema';
import { travelFile, travelPlayer } from '../../src/save/travel';

it('copies a dancer, campaign and Academy without sharing online identity or scores', () => {
  const p = newProfile(2);
  p.coins = 123; p.done.r1 = true; p.items.cap = true; p.acad[0] = 127;
  p.settings.online = true; p.best.r1 = 123; p.sk = 'fixture-identity';
  const text = travelFile(p);
  expect(text).not.toContain(p.sk);
  const copy = travelPlayer(JSON.stringify({ ...JSON.parse(text), sk: p.sk, settings: p.settings, town: {} }));
  expect(copy).toMatchObject({ ni: 2, done: { r1: true }, items: { cap: true }, coins: 123,
    owned: { hoodie: true }, sk: null, settings: { online: false }, best: { r1: 0 } });
});
it('rejects unknown IDs, broken files and oversized trips', () => {
  const p = JSON.parse(travelFile(newProfile()));
  for (const text of ['{', ' '.repeat(65537), JSON.stringify({...p, done:['unknown']}),JSON.stringify({...p, ni:999})])
    expect(travelPlayer(text)).toBeNull();
});

it('requires complete trips and rejects invalid values instead of repairing them as old saves', () => {
  const trip = JSON.parse(travelFile(newProfile()));
  for (const key of ['ni', 'd', 'look', 'coins', 'blocks']) {
    expect(travelPlayer(JSON.stringify({ ...trip, [key]: undefined }))).toBeNull();
  }
  for (const invalid of [{ look: {} }, { coins: 1e15 }, { blocks: 1e15 }, { courses: [128, 0, 0, 0, 0, 0] }]) {
    expect(travelPlayer(JSON.stringify({ ...trip, ...invalid }))).toBeNull();
  }
});

it('restores a won outfit piece on import without paying the reward again', () => {
  const p = newProfile();
  p.done.r1 = true;
  p.coins = 20;
  expect(travelPlayer(travelFile(p))).toMatchObject({ coins: 20, items: { cap: true } });
});
