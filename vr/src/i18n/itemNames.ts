import type { ItemId } from '../game/items';
import type { StringKey } from './strings';

/** The string key of each outfit piece's name (the 2D game's i_ keys). */
export const ITEM_NAME: Record<ItemId, StringKey> = {
  cap: 'i_cap', shades: 'i_shades', jacket: 'i_jacket', shoes: 'i_shoes', crown: 'i_crown',
  phones: 'i_phones', cape: 'i_cape', pack: 'i_pack', party: 'i_party', visor: 'i_visor',
  hoodie: 'i_hoodie', gown: 'i_gown', medal: 'i_medal', sash: 'i_sash', laurel: 'i_laurel', starcape: 'i_starcape',
};
