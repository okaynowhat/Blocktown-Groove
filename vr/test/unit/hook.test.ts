/**
 * The public test hook (?debug=1 on a host) only reads (0.6.0 review 4, LOW 8): everything that
 * changes the game, or clears a counter, is in the local-only part (localhost or a file page).
 */
import { describe, expect, it } from 'vitest';
import { buildHook } from '../../src/app/hook';
import type { Game } from '../../src/app/game';

/** A stand-in for the game: every property is itself, and calling it returns itself (the hook is only built, never used). */
function fakeGame(): Game {
  const fake: object = new Proxy(function stub() {}, { get: () => fake, apply: () => fake });
  return fake as Game;
}

const PUBLIC = [
  'access', 'battleNotes', 'blockedAt', 'boardSeen', 'buttonInRig', 'buttonOnScreen', 'canPlaceAt', 'cars', 'chestWords', 'dancers',
  'dieInRig', 'goInRig', 'inView', 'keyHookInRig', 'keyOffer', 'memory', 'online', 'padsInRig', 'panelAt', 'people', 'placePanelSeen',
  'snapshot', 'stats', 'talkText', 'toRig',
];

const LOCAL_ONLY = [
  'act', 'blockAhead', 'breakDue', 'breakWorker', 'caption', 'darkPeak', 'deliverySeconds', 'drawList', 'driveFor', 'driveSeen', 'enterVr', 'failSpawn', 'failSteps', 'fixedStep', 'goNear',
  'huntSeconds', 'litJumps', 'look', 'open', 'placeCar', 'refuseBattles', 'speedHint', 'setDay', 'warp', 'warpTo',
];

describe('the test hook', () => {
  it('with ?debug=1 on a host it has only the members that read', () => {
    expect(Object.keys(buildHook(fakeGame(), false)).sort()).toEqual(PUBLIC);
  });

  it('on this machine or a file page it also has the members that change the game', () => {
    expect(Object.keys(buildHook(fakeGame(), true)).sort()).toEqual([...PUBLIC, ...LOCAL_ONLY].sort());
  });
});
