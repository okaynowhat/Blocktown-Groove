import { CELL } from './blocks';
import { TILE } from './map';

export type RayHitKind = 'none' | 'block' | 'ground' | 'obstacle';

/** Result of a building ray. Reused between calls to avoid per-frame garbage. */
export interface RayHit {
  kind: RayHitKind;
  /** The cell that was hit (a block, or the ground cell under the hit point). */
  cell: [number, number, number];
  /** Face normal of the hit, pointing back towards the ray origin. */
  normal: [number, number, number];
  distance: number;
}

export function emptyHit(): RayHit {
  return { kind: 'none', cell: [0, 0, 0], normal: [0, 0, 0], distance: 0 };
}

export interface RayWorld {
  hasBlock(x: number, y: number, z: number): boolean;
  /** Static obstacle height in metres for a tile. */
  obstacle(tx: number, ty: number): number;
}

/**
 * Walks the 1 m cell grid along a ray (Amanatides and Woo) and reports the first
 * placed block, static obstacle or patch of ground it reaches within maxDist.
 */
export function castBlockRay(
  world: RayWorld, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  maxDist: number, out: RayHit,
): RayHit {
  out.kind = 'none';
  let x = Math.floor(ox / CELL);
  let y = Math.floor(oy / CELL);
  let z = Math.floor(oz / CELL);
  const stepX = dx > 0 ? 1 : -1;
  const stepY = dy > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tDeltaX = dx !== 0 ? Math.abs(CELL / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(CELL / dy) : Infinity;
  const tDeltaZ = dz !== 0 ? Math.abs(CELL / dz) : Infinity;
  let tMaxX = dx !== 0 ? ((dx > 0 ? (x + 1) * CELL - ox : ox - x * CELL) / Math.abs(dx)) : Infinity;
  let tMaxY = dy !== 0 ? ((dy > 0 ? (y + 1) * CELL - oy : oy - y * CELL) / Math.abs(dy)) : Infinity;
  let tMaxZ = dz !== 0 ? ((dz > 0 ? (z + 1) * CELL - oz : oz - z * CELL) / Math.abs(dz)) : Infinity;
  let t = 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  while (t <= maxDist) {
    if (y < 0) return setHit(out, 'ground', x, 0, z, 0, 1, 0, t);
    if (world.hasBlock(x, y, z)) return setHit(out, 'block', x, y, z, nx, ny, nz, t);
    const h = world.obstacle(Math.floor((x * CELL) / TILE), Math.floor((z * CELL) / TILE));
    if (y * CELL < h) return setHit(out, 'obstacle', x, y, z, nx, ny, nz, t);
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
    } else {
      z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
    }
  }
  return out;
}

function setHit(out: RayHit, kind: RayHitKind, x: number, y: number, z: number, nx: number, ny: number, nz: number, t: number): RayHit {
  out.kind = kind;
  out.cell[0] = x; out.cell[1] = y; out.cell[2] = z;
  out.normal[0] = nx; out.normal[1] = ny; out.normal[2] = nz;
  out.distance = t;
  return out;
}
