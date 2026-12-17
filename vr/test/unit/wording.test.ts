/**
 * VR-own lines that must stay true for ten districts and the VR game (0.7.0 review, findings 6, 7,
 * 8 and 10): no line promises something VR does differently, no host hurries the player before a
 * job is taken, and the Estonian uses one word for Kelp Kim's snacks (the 2D game's "suupisted").
 */
import { describe, expect, it } from 'vitest';
import { en as EN, et as ET } from '../../src/i18n/strings';
import { GUIDE_ABOUT } from '../../src/app/guidePanels';
import { DISTRICTS } from '../../src/game/districts';
import { DISTRICT_EN, DISTRICT_ET } from '../../src/i18n/districtStrings';

const en: Record<string, string> = { ...DISTRICT_EN, ...EN };
const et: Record<string, string> = { ...DISTRICT_ET, ...ET };

describe('VR-own wording for ten districts', () => {
  it('the last goal line is right for every district, not four', () => {
    expect(en.doneAll).not.toMatch(/four/i);
    expect(et.doneAll).not.toMatch(/nelja/i);
    expect(en.doneAll).toMatch(/every district/);
  });

  it('no guide card promises a numbered academy course (every Professor Block teaches every course in VR)', () => {
    expect(GUIDE_ABOUT).toHaveLength(DISTRICTS.length);
    for (const k of GUIDE_ABOUT) {
      expect(typeof en[k], k).toBe('string');
      expect(en[k], k).not.toMatch(/Course \d/);
      expect(et[k], k).not.toMatch(/\d\. kursus/);
    }
  });

  it('no delivery host hurries the player before the job is taken', () => {
    for (const k of ['patTalk', 'giaTalk', 'cocoTalk', 'zoeTalk', 'niaTalk', 'abeTalk', 'melTalk', 'gusTalk', 'kimTalk', 'ritaTalk']) {
      expect(en[k], k).not.toMatch(/hurry/i);
      expect(et[k], k).not.toMatch(/kiirusta/i);
    }
  });

  it('the hosts of 0.7.0 (six deliveries, six events) put no time on the player before it is accepted', () => {
    const hosts = ['niaTalk', 'abeTalk', 'melTalk', 'gusTalk', 'kimTalk', 'ritaTalk', 'sueTalk', 'raeTalk', 'rosaTalk', 'coraTalk', 'daraTalk', 'tessTalk'];
    for (const k of hosts) {
      expect(en[k], k).not.toMatch(/hurry|quick|fast|soon|before|in time|while .* hot|melt|soggy|warm up|go cold|seconds?\b|\d+ s\b/i);
      expect(et[k], k).not.toMatch(/kiirusta|kiiresti|varsti|enne kui|õigeks ajaks|sula|ligune|läbimärj|jahtu|soojaks|sekund/i);
    }
  });

  it('the Estonian snacks are "suupisted" everywhere (as in the 2D strings), and Glow Gwen says "Särame!"', () => {
    for (const [k, v] of Object.entries(ET as Record<string, string>)) expect(v, k).not.toMatch(/snäk/i);
    expect(et.kimTalk).toMatch(/suupiste/);
    expect(et.gwenTalk).toMatch(/Särame!/);
  });
});
