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
  glowcap: 'i_glowcap', specs: 'i_specs', lightj: 'i_lightj', glowkicks: 'i_glowkicks', neoncrown: 'i_neoncrown',
  aviator: 'i_aviator', goggles: 'i_goggles', flightj: 'i_flightj', windboots: 'i_windboots', skycrown: 'i_skycrown',
  rhelmet: 'i_rhelmet', dscarf: 'i_dscarf', racesuit: 'i_racesuit', dshoes: 'i_dshoes', suncrown: 'i_suncrown',
  lavahat: 'i_lavahat', heatgog: 'i_heatgog', ashcoat: 'i_ashcoat', lavaboots: 'i_lavaboots', firecrown: 'i_firecrown',
  divecap: 'i_divecap', divemask: 'i_divemask', wetsuit: 'i_wetsuit', fins: 'i_fins', pearlcrown: 'i_pearlcrown',
  spacehelm: 'i_spacehelm', starvisor: 'i_starvisor', spacesuit: 'i_spacesuit', moonboots: 'i_moonboots', starcrown: 'i_starcrown',
};
