import { DISTRICTS } from '../game/districts';
import { ACADEMY_PIECES, DISTRICT_ITEMS } from '../game/items';
import { RIVALS } from '../game/rivals';
import { newProfile, validateProfile, type Profile } from './schema';

/** A portable subset only. No signing key, network opt-in, scores, builds or device chest. */
export function travelFile(p: Profile): string {
  return JSON.stringify({
    format: 'btg-trip-1', ni: p.ni, look: p.look, coins: p.coins, blocks: p.blocks, d: p.d,
    done: RIVALS.filter(r => p.done[r.id]).map(r => r.id),
    items: DISTRICT_ITEMS.filter(k => p.items[k]), courses: p.acad,
  });
}

/** Read IDs from our own catalogues, never use supplied strings as object keys. */
export function travelPlayer(text: string): Profile | null {
  if (text.length > 65536) return null;
  try {
    const v = JSON.parse(text);
    if (!v || v.format !== 'btg-trip-1' || !Array.isArray(v.items) || !Array.isArray(v.done)
        || !Array.isArray(v.courses) || v.courses.length !== 6) return null;
    // Save migration can fill in missing fields and clamp counts. A travel file must be complete.
    if (!v.look || !['skin', 'hair', 'hairc', 'shirt', 'pants'].every(k => Number.isInteger(v.look[k]))) return null;
    const player = newProfile();
    for (const r of RIVALS) player.done[r.id] = v.done.includes(r.id);
    for (const k of DISTRICT_ITEMS) player.items[k] = v.items.includes(k);
    if (Object.values(player.done).filter(Boolean).length !== v.done.length ||
        Object.values(player.items).filter(Boolean).length !== v.items.length) return null;
    // A won dance without its outfit prize can lock the next battle.
    for (const r of RIVALS) if (player.done[r.id]) player.items[r.item] = true;
    for (const d of DISTRICTS) player.crownSeen[d.id] = player.done[d.bossId];
    for (const [i, k] of ACADEMY_PIECES.entries()) player.owned[k] = v.courses[i] === 127;
    const issues: string[] = [];
    const result = validateProfile({ ...player, ni: v.ni, look: v.look, coins: v.coins, blocks: v.blocks,
      d: v.d, acad: v.courses }, issues);
    if (issues.length || result.ni !== v.ni || result.d !== v.d || result.coins !== v.coins ||
        result.blocks !== v.blocks || result.acad.some((n, i) => n !== v.courses[i])) return null;
    return result;
  } catch { return null; }
}
