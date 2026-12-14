/**
 * Stylist Sky's wardrobe and shop, as the 2D shopAct() (play.html line 3027): a piece you have
 * is switched on or off; a shop piece you do not have is bought if you can pay, and worn at
 * once; a Downtown piece you have not won is locked.
 */
import type { Profile } from '../save/schema';
import { isDistrictItem, priceOf, type ItemId } from './items';
import { has } from './story';

export type ShopResult = 'wear' | 'unwear' | 'bought' | 'notEnough' | 'locked';

export function shopAct(p: Profile, k: ItemId): ShopResult {
  if (has(p, k)) {
    p.wear[k] = !p.wear[k];
    return p.wear[k] ? 'wear' : 'unwear';
  }
  const price = priceOf(k);
  if (isDistrictItem(k) || price === null) return 'locked';
  if (p.coins < price) return 'notEnough';
  p.coins -= price;
  p.owned[k] = true;
  p.wear[k] = true;
  return 'bought';
}
