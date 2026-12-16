/**
 * Outfit pieces, from the 2D game: each district's five pieces (DIST[i].items, play.html lines 254,
 * 273, 290 and 308) are won there; the five shop items and their prices are play.html line 762
 * (SHOP). Colours are the 2D icon colours (ICOL, line 763). Checked against play.html by
 * test/unit/content.test.ts and districts.test.ts.
 */
export const DOWNTOWN_ITEMS = ['cap', 'shades', 'jacket', 'shoes', 'crown'] as const;
export const SHORE_ITEMS = ['straw', 'lei', 'palm', 'sandals', 'shell'] as const;
export const FROST_ITEMS = ['beanie', 'scarf', 'parka', 'skates', 'icecrown'] as const;
export const HILLS_ITEMS = ['miner', 'keyneck', 'vest', 'boots', 'blockcrown'] as const;
/** Every piece won in a district, district by district (Downtown, Sunset Shore, Frosty Harbour, Lightning Hills). */
export const DISTRICT_ITEMS = [...DOWNTOWN_ITEMS, ...SHORE_ITEMS, ...FROST_ITEMS, ...HILLS_ITEMS] as const;
export type DistrictItemId = (typeof DISTRICT_ITEMS)[number];

export const SHOP_ITEMS = [
  { id: 'phones', price: 30 },
  { id: 'cape', price: 50 },
  { id: 'pack', price: 40 },
  { id: 'party', price: 25 },
  { id: 'visor', price: 60 },
] as const;
export type ShopItemId = (typeof SHOP_ITEMS)[number]['id'];

/** The pieces a finished Block Academy course gives, in course order (play.html line 1711). */
export const ACADEMY_PIECES = ['hoodie', 'gown', 'medal', 'sash', 'laurel', 'starcape'] as const;
export type AcademyPieceId = (typeof ACADEMY_PIECES)[number];

/** Pieces kept in the player's "owned" list: bought ones and the academy's. */
export type OwnedItemId = ShopItemId | AcademyPieceId;
export type ItemId = DistrictItemId | OwnedItemId;
export const OWNED_ITEMS: readonly OwnedItemId[] = [...SHOP_ITEMS.map((s) => s.id), ...ACADEMY_PIECES];
export const ALL_ITEMS: readonly ItemId[] = [...DISTRICT_ITEMS, ...OWNED_ITEMS];

/**
 * Pieces some characters wear that a player cannot get in VR yet: Baron Frost's Storm Cape is a
 * 2D season reward (wItems, play.html line 3022).
 */
export type ShownOnlyId = 'stormcape';
/** Anything a figure can wear. */
export type WornId = ItemId | ShownOnlyId;

export function isItemId(v: unknown): v is ItemId {
  return typeof v === 'string' && (ALL_ITEMS as readonly string[]).includes(v);
}

export function priceOf(id: ItemId): number | null {
  return SHOP_ITEMS.find((s) => s.id === id)?.price ?? null;
}

/** Main colour of each piece (the 2D icon colours). */
export const ITEM_COLORS: Record<WornId, string> = {
  cap: '#19d3da', shades: '#15131c', jacket: '#12a39a', shoes: '#ffcf33', crown: '#ffb300',
  straw: '#e8c36a', lei: '#ff6fb5', palm: '#2f9e44', sandals: '#4dabf7', shell: '#ff8fab',
  beanie: '#e4572e', scarf: '#d62828', parka: '#4dabf7', skates: '#cfd3dc', icecrown: '#9fd0f2',
  miner: '#ffd43b', keyneck: '#cfd3dc', vest: '#3a3d4d', boots: '#f7931a', blockcrown: '#f7931a',
  stormcape: '#1f3a6e',
  phones: '#ff4d6d', cape: '#7c3aed', pack: '#ff8a3d', party: '#ff6fb5', visor: '#00e5ff',
  hoodie: '#f7931a', gown: '#22252e', medal: '#ffd43b', sash: '#f7931a', laurel: '#2f9e44', starcape: '#1b1f3a',
};

export function isAcademyPiece(k: ItemId): k is AcademyPieceId {
  return (ACADEMY_PIECES as readonly string[]).includes(k);
}

export function isDistrictItem(k: ItemId): k is DistrictItemId {
  return (DISTRICT_ITEMS as readonly string[]).includes(k);
}
