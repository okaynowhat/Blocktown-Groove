/**
 * The 2D character creator's palettes and preset names (play.html lines 757 to 761: SKINS,
 * HAIRC, SHIRTS, PANTS, NAMES). Players choose from these; nothing is typed.
 * Checked against play.html by test/unit/content.test.ts.
 */
import type { Look } from './rivals';

export const SKINS = ['#f1c27d', '#ffdbac', '#e0ac69', '#c68642', '#8d5524', '#5c3a21'] as const;
export const HAIR_COLORS = ['#2b1b12', '#6b3e1e', '#d9a441', '#c0392b', '#f2f2f2', '#4dabf7', '#b06cff', '#ff6fb5'] as const;
export const SHIRTS = ['#3b6fd9', '#e4572e', '#2fbf8a', '#ffd43b', '#b06cff', '#ff6fb5', '#f2f2f2', '#22252e'] as const;
export const PANTS = ['#222a44', '#3a3a3a', '#5b4636', '#1f5f8b', '#6a2c70', '#c9c4b8'] as const;
export const NAMES = ['Dash', 'Pixel', 'Nova', 'Ziggy', 'Blaze', 'Luna', 'Rocket', 'Echo', 'Miko', 'Jazz', 'Turbo', 'Kiki', 'Bolt', 'Sunny', 'Rio', 'Koda'] as const;

/** The parts of a look the creator changes, in the 2D creator's row order (CROWS, line 890). */
export const LOOK_PARTS = ['skin', 'hair', 'hairc', 'shirt', 'pants'] as const;
export type LookPart = (typeof LOOK_PARTS)[number];

export const PART_SIZES: Record<LookPart, number> = {
  skin: SKINS.length, hair: 4, hairc: HAIR_COLORS.length, shirt: SHIRTS.length, pants: PANTS.length,
};

export interface LookIndexes {
  skin: number;
  hair: number;
  hairc: number;
  shirt: number;
  pants: number;
}

/** Colours for a chosen look, as the 2D lookOf() (line 878), falling back to the first entry. */
export function lookOf(l: LookIndexes): Look {
  const hair = l.hair === 0 || l.hair === 2 || l.hair === 3 ? l.hair : 1;
  return {
    skin: SKINS[l.skin] ?? SKINS[0],
    shirt: SHIRTS[l.shirt] ?? SHIRTS[0],
    pants: PANTS[l.pants] ?? PANTS[0],
    hair,
    hairColor: HAIR_COLORS[l.hairc] ?? HAIR_COLORS[0],
  };
}

/** One step through a part's options, wrapping round (the 2D cChange, line 926). */
export function stepPart(l: LookIndexes, part: LookPart, d: 1 | -1): void {
  const n = PART_SIZES[part];
  l[part] = (l[part] + d + n) % n;
}

export function stepName(ni: number, d: 1 | -1): number {
  return (ni + d + NAMES.length) % NAMES.length;
}
