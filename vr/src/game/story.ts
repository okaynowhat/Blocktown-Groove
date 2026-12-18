/**
 * Each district's story as rules, mirroring the 2D game: beat its three rivals, win its event
 * (Downtown's dance floor, the Shore's shell hunt, the Harbour's lantern run, the Hills' payment
 * rush), then its boss will dance once you own its first four pieces (has4, play.html line
 * 2346), and beating the boss wins its crown and opens the next district (distOpen, line 1873).
 * The objective order is the 2D objective() (play.html lines 2756 to 2765). Pure functions of a
 * profile.
 */
import { DISTRICT_ITEMS, OWNED_ITEMS, isDistrictItem, type ItemId } from './items';
import { DISTRICTS, bossNeeds, type DistrictSpec } from './districts';
import type { RivalSpec } from './rivals';
import type { Profile } from '../save/schema';

export type StoryStep =
  | { kind: 'rivals'; beaten: number }
  | { kind: 'event' }
  | { kind: 'boss' }
  /** This district is won and another is not: take Captain Coral's ferry to the first such one (objFerryTo). */
  | { kind: 'ferry'; to: DistrictSpec }
  | { kind: 'done' };

export function has(p: Profile, k: ItemId): boolean {
  return isDistrictItem(k) ? p.items[k] : p.owned[k];
}

/** Rivals (not the boss) of a district beaten in the story. Loops, not filters: the HUD asks every frame. */
export function rivalsBeaten(p: Profile, d: DistrictSpec): number {
  // Asked every frame by the HUD's goal stamp: an index loop, so no iterator objects are made.
  let n = 0;
  for (let i = 0; i < d.rivals.length; i++) {
    const r = d.rivals[i]!;
    if (r.kind === 'rival' && p.done[r.id]) n++;
  }
  return n;
}

/**
 * The story in a district, as the 2D objective() (play.html lines 2756 to 2765): its three rivals,
 * its event's piece, its boss, then the ferry to the first district whose boss is not beaten,
 * and nothing left to do only once all four bosses are beaten.
 */
export function storyStep(p: Profile, d: DistrictSpec): StoryStep {
  const beaten = rivalsBeaten(p, d);
  if (beaten < 3) return { kind: 'rivals', beaten };
  if (!p.items[d.eventItem]) return { kind: 'event' };
  if (!p.done[d.bossId]) return { kind: 'boss' };
  // 2D looks only at the next district, so it can say all is done with a later crown unwon:
  // VR points to the first district whose boss is not beaten yet.
  const next = DISTRICTS.find((x) => !p.done[x.bossId]);
  if (next) return { kind: 'ferry', to: next };
  return { kind: 'done' };
}

/** The boss dances only with the district's first four pieces owned (has4, play.html line 2346). */
export function bossReady(p: Profile, d: DistrictSpec): boolean {
  return bossNeeds(d).every((k) => has(p, k));
}

export type BattleGate = 'ok' | 'already' | 'needs';

/** Can a story battle start? A beaten rival or boss only dances again in freeplay (as in 2D). */
export function storyGate(p: Profile, r: RivalSpec): BattleGate {
  if (p.done[r.id]) return 'already';
  if (r.kind === 'boss' && !bossReady(p, DISTRICTS[r.district] ?? DISTRICTS[0]!)) return 'needs';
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

/** How many of the 61 pieces (fifty won in the districts, five bought, six from the academy) the player has. */
export function piecesOwned(p: Profile): number {
  // Asked every frame by the HUD: plain index loops, so no iterator objects are made.
  let n = 0;
  for (let i = 0; i < DISTRICT_ITEMS.length; i++) if (p.items[DISTRICT_ITEMS[i]!]) n++;
  for (let i = 0; i < OWNED_ITEMS.length; i++) if (p.owned[OWNED_ITEMS[i]!]) n++;
  return n;
}
