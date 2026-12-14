import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectLang, format, translate } from '../../src/i18n/i18n';
import { en, et } from '../../src/i18n/strings';
import { applyBattleResult, goalKey, WIN_BLOCKS, WIN_COINS } from '../../src/game/progress';
import { defaultSave } from '../../src/save/schema';
import { DOWNTOWN_SONG, stepVoices, type Voice } from '../../src/game/song';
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
    const unused = keys.filter((k) => !new RegExp(`['"\`]${k}['"\`]`).test(src));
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
  it('moves the goal from Sam to the node and on', () => {
    const s = defaultSave('en');
    expect(goalKey(s)).toBe('goalSam');
    applyBattleResult(s, true, 1000);
    expect(goalKey(s)).toBe('goalNode');
    s.node.pending = 0;
    expect(goalKey(s)).toBe('goalFree');
  });

  it('gives the cap once, coins every win, and a block for the node', () => {
    const s = defaultSave('en');
    const blocks0 = s.blocks;
    expect(applyBattleResult(s, true, 500)).toEqual({ coins: WIN_COINS, blocks: WIN_BLOCKS, newCap: true, newBest: true });
    expect(applyBattleResult(s, true, 400)).toEqual({ coins: WIN_COINS, blocks: WIN_BLOCKS, newCap: false, newBest: false });
    expect(s.coins).toBe(2 * WIN_COINS);
    expect(s.blocks).toBe(blocks0 + 2 * WIN_BLOCKS);
    expect(s.node.pending).toBe(2);
    expect(s.items.neonCap).toBe(true);
  });

  it('gives nothing for a loss but remembers a best score', () => {
    const s = defaultSave('en');
    expect(applyBattleResult(s, false, 300)).toEqual({ coins: 0, blocks: 0, newCap: false, newBest: true });
    expect(s.best.r1).toBe(300);
    expect(s.wins.r1).toBe(0);
    expect(s.node.pending).toBe(0);
  });
});

describe('song pattern', () => {
  it('plays a kick on every beat and a snare on beats 2 and 4', () => {
    const out: Voice[] = [];
    const kicks = [0, 4, 8, 12].map((s) => stepVoices(DOWNTOWN_SONG, s, out).some((v) => v.kind === 'tone' && v.f0 === 150));
    expect(kicks).toEqual([true, true, true, true]);
    expect(stepVoices(DOWNTOWN_SONG, 4, out).some((v) => v.kind === 'noise' && v.highpass === 1500)).toBe(true);
    expect(stepVoices(DOWNTOWN_SONG, 1, out)).toEqual([]);
  });

  it('follows the bar roots for the bass', () => {
    const out: Voice[] = [];
    const bass = stepVoices(DOWNTOWN_SONG, 32, out).find((v) => v.kind === 'tone' && v.wave === 'sawtooth');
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
