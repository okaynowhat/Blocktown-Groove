/** Pure teleport arc maths, kept free of three.js so it can be unit tested. */

export const ARC_SPEED = 8;
export const ARC_GRAVITY = 9.8;
export const ARC_STEP = 0.04;
export const ARC_MAX_POINTS = 48;

export interface ArcWorld {
  /** Height of whatever is solid at a point (0 for open ground). */
  solidHeight(x: number, z: number): number;
  /** Whether the player may stand at a point. */
  canStand(x: number, z: number): boolean;
}

export interface ArcResult {
  /** Number of points written to the points array (x, y, z triples). */
  count: number;
  valid: boolean;
  x: number;
  z: number;
}

export function emptyArc(): ArcResult {
  return { count: 0, valid: false, x: 0, z: 0 };
}

/**
 * Traces a parabola from a controller until it lands on the ground or hits something.
 * Points go into a preallocated array (3 floats each) so nothing is allocated per frame.
 */
export function traceArc(
  world: ArcWorld, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number,
  groundY: number, points: Float32Array, out: ArcResult,
): ArcResult {
  const vx = dx * ARC_SPEED;
  const vy = dy * ARC_SPEED;
  const vz = dz * ARC_SPEED;
  let px = ox;
  let py = oy;
  let pz = oz;
  out.valid = false;
  out.count = 0;
  write(points, 0, px, py, pz);
  for (let i = 1; i < ARC_MAX_POINTS; i++) {
    const t = i * ARC_STEP;
    const nx = ox + vx * t;
    const ny = oy + vy * t - 0.5 * ARC_GRAVITY * t * t;
    const nz = oz + vz * t;
    if (ny <= groundY) {
      const f = (py - groundY) / (py - ny);
      const lx = px + (nx - px) * f;
      const lz = pz + (nz - pz) * f;
      write(points, i, lx, groundY, lz);
      out.count = i + 1;
      out.x = lx;
      out.z = lz;
      out.valid = world.canStand(lx, lz);
      return out;
    }
    write(points, i, nx, ny, nz);
    out.count = i + 1;
    if (ny - groundY < world.solidHeight(nx, nz)) return out;
    px = nx; py = ny; pz = nz;
  }
  return out;
}

function write(points: Float32Array, i: number, x: number, y: number, z: number): void {
  points[i * 3] = x;
  points[i * 3 + 1] = y;
  points[i * 3 + 2] = z;
}
