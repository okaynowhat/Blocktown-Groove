/**
 * Outfit pieces, from the 2D game: Downtown's five pieces (play.html line 254, DIST[0].items) are
 * won in the city; the five shop items and their prices are play.html line 762 (SHOP). Colours are
 * the 2D icon colours (ICOL, line 763). Checked against play.html by test/unit/content.test.ts.
 */
export const DISTRICT_ITEMS = ['cap', 'shades', 'jacket', 'shoes', 'crown'] as const;
export type DistrictItemId = (typeof DISTRICT_ITEMS)[number];

export const SHOP_ITEMS = [
  { id: 'phones', price: 30 },
  { id: 'cape', price: 50 },
  { id: 'pack', price: 40 },
  { id: 'party', price: 25 },
  { id: 'visor', price: 60 },
] as const;
export type ShopItemId = (typeof SHOP_ITEMS)[number]['id'];

export type ItemId = DistrictItemId | ShopItemId;
export const ALL_ITEMS: readonly ItemId[] = [...DISTRICT_ITEMS, ...SHOP_ITEMS.map((s) => s.id)];

export function isItemId(v: unknown): v is ItemId {
  return typeof v === 'string' && (ALL_ITEMS as readonly string[]).includes(v);
}

export function priceOf(id: ItemId): number | null {
  return SHOP_ITEMS.find((s) => s.id === id)?.price ?? null;
}

/** Main colour of each piece (the 2D icon colours). */
export const ITEM_COLORS: Record<ItemId, string> = {
  cap: '#19d3da', shades: '#15131c', jacket: '#12a39a', shoes: '#ffcf33', crown: '#ffb300',
  phones: '#ff4d6d', cape: '#7c3aed', pack: '#ff8a3d', party: '#ff6fb5', visor: '#00e5ff',
};

export function isDistrictItem(k: ItemId): k is DistrictItemId {
  return (DISTRICT_ITEMS as readonly string[]).includes(k);
}
