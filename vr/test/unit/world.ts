/** Shared test helpers for the district layouts. */
import { DOWNTOWN, DISTRICTS, npcIn, type DistrictSpec } from '../../src/game/districts';
import type { NpcKind, NpcSpec } from '../../src/game/rivals';
import { NODE_HOME, buildLayout, type Layout, type TilePos } from '../../src/world/layout';
import { staticBlocked, type BlockedFn } from '../../src/world/walk';

/** A layout whose node stands where it is (so tests need not check for null). */
export type NodeLayout = Layout & { node: TilePos };

/** Downtown with the player's node at its first place, as a new player sees it. */
export function downtownLayout(): NodeLayout {
  return buildLayout(DOWNTOWN, NODE_HOME) as NodeLayout;
}

/** Any district, with no node standing in it. */
export function districtLayout(d: DistrictSpec | number): Layout {
  return buildLayout(typeof d === 'number' ? DISTRICTS[d]! : d, null);
}

/** The static blockers of a layout as a function of a point (metres). */
export function staticFn(l: Layout): BlockedFn {
  return (x, z) => staticBlocked(l, x, z);
}

/** A character of a district that the test knows is there. */
export function npc(d: DistrictSpec, kind: NpcKind): NpcSpec {
  const n = npcIn(d, kind);
  if (!n) throw new Error(`${d.id} has no ${kind}`);
  return n;
}
