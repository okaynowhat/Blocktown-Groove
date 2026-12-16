import { describe, expect, it } from 'vitest';
import { debugAllowed, debugLocal } from '../../src/app/debug';
import { DOWNTOWN } from '../../src/game/districts';
import { ACADEMY_EN } from '../../src/i18n/academyStrings';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectLang, format, translate } from '../../src/i18n/i18n';
import { en, et } from '../../src/i18n/strings';
import { applyBattleResult, WIN_COINS } from '../../src/game/progress';
import { COIN_CAP, newProfile } from '../../src/save/schema';
import { rivalById } from '../../src/game/rivals';
import { stepVoices, type Voice } from '../../src/game/song';
import { makeRng } from '../../src/core/rng';

const srcDir = fileURLToPath(new URL('../../src/', import.meta.url));

describe('strings', () => {
  const keys = Object.keys(en) as (keyof typeof en)[];

  it('has every key in both languages, never empty', () => {
    expect(Object.keys(et).sort()).toEqual([...keys].sort());
    for (const k of keys) {
      expect(en[k].trim()).not.toBe('');
      expect(et[k].trim()).not.toBe('');
    }
  });

  it('uses the same placeholders in both languages', () => {
    const ph = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    for (const k of keys) expect(ph(et[k])).toBe(ph(en[k]));
  });

  it('uses the agreed Estonian words', () => {
    expect(et.myNode).toBe('Sinu sõlm');
    expect(et.blocks).toContain('Klotsid');
  });

  it('keeps the agreed safety wording', () => {
    expect(en.safety5).toBe('Meta Quest is for ages 10 and up. Players aged 10 to 12 need an account set up by a parent.');
    expect(et.safety5).toContain('lapsevanem');
  });

  it('has no unused strings', () => {
    const src = readdirSync(srcDir, { recursive: true }).filter((f) => String(f).endsWith('.ts'))
      .map((f) => readFileSync(join(srcDir, String(f)), 'utf8')).join('\n');
    // Keys are unquoted in strings.ts, so any quoted mention elsewhere is a use.
    // The academy's strings are reached through their 2D key patterns (a1s2, scamM3 and so on);
    // panels.test.ts checks that every one of them is shown on some page.
    const unused = keys.filter((k) => !(k in ACADEMY_EN) && !new RegExp(`['"\`]${k}['"\`]`).test(src));
    expect(unused).toEqual([]);
  });

  it('formats placeholders and leaves unknown ones alone', () => {
    expect(format('{0} and {1}', ['a', 2])).toBe('a and 2');
    expect(format('{3}', [])).toBe('{3}');
    expect(translate('et', 'coins', 5)).toBe('Mündid: 5');
  });

  it('picks Estonian only when the browser asks for it', () => {
    expect(detectLang(['et-EE', 'en'])).toBe('et');
    expect(detectLang(['en-GB', 'et'])).toBe('en');
    expect(detectLang(['de', 'et'])).toBe('et');
    expect(detectLang([])).toBe('en');
  });
});

describe('no em dashes anywhere in the VR sources', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const files: string[] = [];
  // Skip what git ignores (node_modules, dist, test-results) and the lock file.
  const ignored = new Set(readFileSync(join(root, '.gitignore'), 'utf8').split('\n').map((l) => l.trim().replace(/\/$/, '')).filter(Boolean));
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      if (ignored.has(f) || f === 'package-lock.json' || f.startsWith('.')) continue;
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|mjs|js|html|md|json|css)$/.test(f) || f === 'VERSION') files.push(p);
    }
  };
  walk(root);

  it('finds the source files', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it.each(files.map((f) => [f.slice(root.length)]))('%s has no em dash', (rel) => {
    expect(readFileSync(join(root, rel), 'utf8')).not.toContain(String.fromCharCode(0x2014));
  });
});

describe('progress', () => {
  const sam = rivalById('r1');

  it('gives the piece once (worn at once), coins every story win, a node block, and no build blocks', () => {
    const p = newProfile();
    const blocks0 = p.blocks;
    expect(applyBattleResult(p, sam, 'story', true, 500, 'S')).toEqual({ coins: WIN_COINS, item: 'cap', newBest: true, nodeBlock: true });
    expect(applyBattleResult(p, sam, 'story', true, 400, 'S')).toEqual({ coins: WIN_COINS, item: null, newBest: false, nodeBlock: true });
    expect(p.coins).toBe(2 * WIN_COINS);
    expect(p.blocks).toBe(blocks0);
    expect(p.node.pending).toBe(2);
    expect(p.items.cap).toBe(true);
    expect(p.wear.cap).toBe(true);
    expect(p.done.r1).toBe(true);
  });

  it('gives nothing for a loss but remembers a best score', () => {
    const p = newProfile();
    expect(applyBattleResult(p, sam, 'story', false, 300, 'C')).toEqual({ coins: 0, item: null, newBest: true, nodeBlock: false });
    expect(p.best.r1).toBe(300);
    expect(p.done.r1).toBe(false);
    expect(p.node.pending).toBe(0);
  });

  it('pays nothing in freeplay, but a grade B or better sends the node a block', () => {
    const p = newProfile();
    expect(applyBattleResult(p, sam, 'free', true, 900, 'B')).toEqual({ coins: 0, item: null, newBest: true, nodeBlock: true });
    expect(applyBattleResult(p, sam, 'free', true, 100, 'C').nodeBlock).toBe(false);
    expect(p.node.pending).toBe(1);
    expect(p.coins).toBe(0);
  });

  it('never lets coins pass the 21 million supply limit', () => {
    const p = newProfile();
    p.coins = COIN_CAP - 5;
    applyBattleResult(p, sam, 'story', true, 1, 'C');
    expect(p.coins).toBe(COIN_CAP);
  });
});

describe('song pattern', () => {
  it('plays a kick on every beat and a snare on beats 2 and 4', () => {
    const out: Voice[] = [];
    const kicks = [0, 4, 8, 12].map((s) => stepVoices(DOWNTOWN.song, s, out).some((v) => v.kind === 'tone' && v.f0 === 150));
    expect(kicks).toEqual([true, true, true, true]);
    expect(stepVoices(DOWNTOWN.song, 4, out).some((v) => v.kind === 'noise' && v.highpass === 1500)).toBe(true);
    expect(stepVoices(DOWNTOWN.song, 1, out)).toEqual([]);
  });

  it('follows the bar roots for the bass', () => {
    const out: Voice[] = [];
    const bass = stepVoices(DOWNTOWN.song, 32, out).find((v) => v.kind === 'tone' && v.wave === 'sawtooth');
    expect(bass && bass.kind === 'tone' ? bass.f0 : 0).toBeCloseTo(110);
  });
});

describe('rng', () => {
  it('gives numbers in [0, 1) and repeats with the same seed', () => {
    const a = makeRng(1);
    const b = makeRng(1);
    for (let i = 0; i < 1000; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('the test hook (0.6.0 review 3, finding 9)', () => {
  const at = (href: string) => new URL(href) as unknown as Location;
  it('is there with ?debug=1, on this machine or a file page', () => {
    expect(debugAllowed(at('https://example.org/vr/?debug=1'))).toBe(true);
    expect(debugAllowed(at('https://example.org/vr/'))).toBe(false);
    expect(debugAllowed(at('http://127.0.0.1:8080/'))).toBe(true);
  });

  it('may change the game (seat a car anywhere, set the clock, fail frames) only on this machine or a file page', () => {
    expect(debugLocal(at('https://example.org/vr/?debug=1'))).toBe(false);
    expect(debugLocal(at('http://localhost:8080/'))).toBe(true);
    expect(debugLocal(at('http://127.0.0.1:8080/?debug=1'))).toBe(true);
    expect(debugLocal(at('file:///home/x/vr/index.html'))).toBe(true);
  });
});
