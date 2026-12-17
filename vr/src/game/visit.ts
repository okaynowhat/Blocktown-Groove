import { MAX_PLACED } from '../world/blocks';
import { MAP_W } from '../world/map';
import type { BuildMsg, Cell } from '../net/messages';

/** 2D tiles that are blocks: the wooden block and the six coloured ones. Grass and rubble are not. */
const BLOCK_TILES: readonly number[] = [4, 13, 14, 15, 16, 17, 18];

/**
 * The cells a visited build shows in VR. A build made in VR carries its own cells (`vb`). A build
 * from the 2D game has only tiles: each block tile becomes one layer of blocks over its 2 m by 2 m
 * square (four cells), up to the 2,000 a district can hold. What the 2D game broke (a building or a
 * tree turned to rubble or grass) cannot be shown in VR and is left out. The game then applies its
 * own placement rules (no blocks inside buildings, on kept-clear tiles or floating).
 */
export function visitCells(b: BuildMsg): Cell[] {
  if (b.vb) return b.vb.slice(0, MAX_PLACED);
  const out: Cell[] = [];
  for (const [i, t] of b.m) {
    if (!BLOCK_TILES.includes(t)) continue;
    const tx = i % MAP_W;
    const ty = Math.floor(i / MAP_W);
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      if (out.length >= MAX_PLACED) return out;
      out.push([tx * 2 + dx, 0, ty * 2 + dz]);
    }
  }
  return out;
}

/** Tiles of a 2D build that VR cannot show (something broken in the city): for the visit's note. */
export function brokenTiles(b: BuildMsg): number {
  return b.vb ? 0 : b.m.filter(([, t]) => !BLOCK_TILES.includes(t)).length;
}
