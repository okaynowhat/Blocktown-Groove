/**
 * Downtown's story as rules, mirroring the 2D game: beat the three rivals, win DJ Zone's event
 * (the gold shoes), then the boss will dance once you own the four pieces (has4, play.html line
 * 2346), and beating the boss wins the crown. The objective order is the 2D objective()
 * (play.html lines 2756 to 2762). Pure functions of a profile.
 */
import { DISTRICT_ITEMS, OWNED_ITEMS, isDistrictItem, type ItemId } from './items';
import { BOSS_NEEDS, RIVALS, type RivalSpec } from './rivals';
import type { Profile } from '../save/schema';

export type StoryStep =
  | { kind: 'rivals'; beaten: number }
  | { kind: 'event' }
  | { kind: 'boss' }
  | { kind: 'done' };

/** The item DJ Zone's event gives (DIST[0].eventItem, play.html line 254). */
export const EVENT_ITEM = 'shoes' as const;

export function has(p: Profile, k: ItemId): boolean {
  return isDistrictItem(k) ? p.items[k] : p.owned[k];
}

/** Rivals (not the boss) beaten in the story. Loops, not filters: the HUD asks every frame. */
export function rivalsBeaten(p: Profile): number {
  let n = 0;
  for (const r of RIVALS) if (r.kind === 'rival' && p.done[r.id]) n++;
  return n;
}

export function storyStep(p: Profile): StoryStep {
  const beaten = rivalsBeaten(p);
  if (beaten < 3) return { kind: 'rivals', beaten };
  if (!p.items[EVENT_ITEM]) return { kind: 'event' };
  if (!p.done.boss) return { kind: 'boss' };
  return { kind: 'done' };
}

/** The boss dances only with all four pieces owned. */
export function bossReady(p: Profile): boolean {
  return BOSS_NEEDS.every((k) => has(p, k));
}

export type BattleGate = 'ok' | 'already' | 'needs';

/** Can a story battle start? A beaten rival or boss only dances again in freeplay (as in 2D). */
export function storyGate(p: Profile, r: RivalSpec): BattleGate {
  if (p.done[r.id]) return 'already';
  if (r.kind === 'boss' && !bossReady(p)) return 'needs';
  return 'ok';
}

/** Freeplay offers a rival's song once that rival is beaten (lbAct in play.html, line 1021: songLocked). */
export function freeplayOpen(p: Profile, r: RivalSpec): boolean {
  return p.done[r.id];
}

/** Outfit pieces worn now, as the 2D wornOf() (play.html line 879): had, and not switched off. */
export function wornItems(p: Profile): ItemId[] {
  const out: ItemId[] = [];
  for (const k of DISTRICT_ITEMS) if (p.items[k] && p.wear[k]) out.push(k);
  for (const k of OWNED_ITEMS) if (p.owned[k] && p.wear[k]) out.push(k);
  return out;
}

/** How many of the sixteen pieces (five won in the city, five bought, six from the academy) the player has. */
export function piecesOwned(p: Profile): number {
  let n = 0;
  for (const k of DISTRICT_ITEMS) if (p.items[k]) n++;
  for (const k of OWNED_ITEMS) if (p.owned[k]) n++;
  return n;
}
