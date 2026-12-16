import type { WornId } from '../game/items';
import type { StringKey } from './strings';

/** The string key of each outfit piece's name (the 2D game's i_ keys). */
export const ITEM_NAME: Record<WornId, StringKey> = {
  cap: 'i_cap', shades: 'i_shades', jacket: 'i_jacket', shoes: 'i_shoes', crown: 'i_crown',
  straw: 'i_straw', lei: 'i_lei', palm: 'i_palm', sandals: 'i_sandals', shell: 'i_shell',
  beanie: 'i_beanie', scarf: 'i_scarf', parka: 'i_parka', skates: 'i_skates', icecrown: 'i_icecrown',
  miner: 'i_miner', keyneck: 'i_keyneck', vest: 'i_vest', boots: 'i_boots', blockcrown: 'i_blockcrown',
  phones: 'i_phones', cape: 'i_cape', pack: 'i_pack', party: 'i_party', visor: 'i_visor',
  hoodie: 'i_hoodie', gown: 'i_gown', medal: 'i_medal', sash: 'i_sash', laurel: 'i_laurel', starcape: 'i_starcape',
  stormcape: 'i_stormcape',
};
