/**
 * Online play's words: the 2D game's strings copied through scripts/make-online-strings.mjs (never
 * retranslated), and VR's own lines, calm and kind, in English and Estonian.
 */
import { describe, expect, it } from 'vitest';
import { ONLINE_EN, ONLINE_ET } from '../../src/i18n/onlineStrings';
import { en, et } from '../../src/i18n/strings';
import { ONLINE_KEYS } from '../../scripts/make-online-strings.mjs';
import { hasPlay, load2d } from '../parity2d.mjs';

/** VR's own online lines (the Estonian is the build agent's translation, for a native speaker to review). */
export const VR_ONLINE_KEYS = [
  'onVrSends', 'onVrNever', 'onVrPublic', 'onVrYes', 'onVrNo', 'onVrOffDone', 'onVrNoKey', 'onVrNoWorker', 'onVrFriends', 'onVrBackRoom', 'onVrLater',
  'goOffline', 'codeDel', 'codeShort', 'lbVrSend', 'lbVrSent', 'roomVrBoard', 'roomVrLost', 'roomVrGoal', 'roomVrFade', 'roomVrFun', 'roomVrCap', 'buildVrNone',
  'buildVrFlat', 'buildVrEdge', 'visitVrAsk', 'visitVrGoal',
] as const;

describe('the 2D online strings', () => {
  it('onlineStrings.ts lists exactly the generator\'s keys, in both languages', () => {
    expect(Object.keys(ONLINE_EN)).toEqual(ONLINE_KEYS);
    expect(Object.keys(ONLINE_ET)).toEqual(ONLINE_KEYS);
  });

  it.runIf(hasPlay)('read exactly as in play.html, in English and Estonian', () => {
    const L = load2d().L as Record<'en' | 'et', Record<string, string>>;
    for (const k of ONLINE_KEYS) {
      expect(ONLINE_EN[k as keyof typeof ONLINE_EN], k).toBe(L.en[k]);
      expect(ONLINE_ET[k as keyof typeof ONLINE_ET], k).toBe(L.et[k]);
    }
  });

  it('the notice says what is sent, that anyone can read it, and to ask a grown-up first', () => {
    expect(en.onNotice).toMatch(/anyone can read/);
    expect(en.onNotice).toMatch(/Ask a grown-up first/);
    expect(et.onNotice).toMatch(/igaüks/);
  });
});

describe('VR\'s own online lines', () => {
  const all = (t: Record<string, string>) => VR_ONLINE_KEYS.map((k) => [k, t[k]!] as const);

  it('exist in both languages and are not empty', () => {
    for (const k of VR_ONLINE_KEYS) {
      expect(en[k], k).toBeTruthy();
      expect(et[k], k).toBeTruthy();
    }
  });

  it('never hurry or pressure a child', () => {
    for (const [k, v] of all(en)) expect(v, k).not.toMatch(/hurry|quick|fast|now!|before it|don't miss|last chance|only today|!{2}/i);
    for (const [k, v] of all(et)) expect(v, k).not.toMatch(/kiirusta|kiiresti|viimane võimalus|ainult täna/i);
  });

  it('say plainly what VR sends and never sends, that codes are not secret, and to use codes from friends you know', () => {
    expect(en.onVrSends).toMatch(/name and look/);
    expect(en.onVrNever).toMatch(/voice/);
    expect(en.onVrNever).toMatch(/head or hand/);
    expect(en.onVrNever).toMatch(/room/);
    expect(en.onVrNever).toMatch(/headset/);
    expect(en.onVrFriends).toMatch(/a friend you know/);
    expect(en.onVrFriends).toMatch(/not secret/);
    expect(et.onVrFriends).toMatch(/pole salajased/);
    // M6: nothing suggests codes are private; the notice says others could find rooms and builds and see when you play.
    expect(en.onVrPublic).toMatch(/not secret/);
    expect(en.onVrPublic).toMatch(/anyone can see when you play online/);
    // M5: the 2D caution, word for word, ends the question before a visit.
    expect(en.visitVrAsk.endsWith(' If you are not sure, go back.')).toBe(true);
    expect(en.pickWarn.endsWith('If you are not sure, go back.')).toBe(true);
    expect(et.visitVrAsk.endsWith(et.pickWarn.slice(et.pickWarn.lastIndexOf('Kui ')))).toBe(true);
  });

  it('a lost connection is said calmly, and the dance goes on', () => {
    expect(en.roomVrLost).toBe('Connection lost. Your dance goes on.');
    expect(en.roomVrLost).not.toMatch(/error|fail|!/i);
  });

  it('use no en or em dashes', () => {
    for (const [k, v] of [...all(en), ...all(et)]) expect(v, k).not.toMatch(/[\u2013\u2014]/);
  });
});
