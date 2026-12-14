import { BufferAttribute, BufferGeometry, Color } from 'three';

/**
 * Per-face brightness baked into vertex colours, so unlit materials still read as solid
 * blocks. Light comes from above and the south-west.
 */
export const SHADE = { top: 1, bottom: 0.55, east: 0.78, west: 0.88, south: 0.94, north: 0.7 } as const;

const tmp = new Color();

/** Collects coloured boxes and quads into one indexed geometry (one draw call). */
export class GeometryBuilder {
  private pos: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  /** A quad from four corners in counter-clockwise order (seen from the front). */
  quad(
    ax: number, ay: number, az: number, bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number, dx: number, dy: number, dz: number,
    color: Color, shade: number,
  ): void {
    const base = this.vertexCount;
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    const r = color.r * shade;
    const g = color.g * shade;
    const b = color.b * shade;
    for (let i = 0; i < 4; i++) this.col.push(r, g, b);
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** Axis-aligned box. Faces listed in `skip` (for example 'bottom') are left out. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: Color | string, skip: readonly (keyof typeof SHADE)[] = ['bottom']): void {
    const c = typeof color === 'string' ? tmp.set(color) : color;
    if (!skip.includes('top')) this.quad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, c, SHADE.top);
    if (!skip.includes('bottom')) this.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, c, SHADE.bottom);
    if (!skip.includes('south')) this.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, c, SHADE.south);
    if (!skip.includes('north')) this.quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, c, SHADE.north);
    if (!skip.includes('east')) this.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, c, SHADE.east);
    if (!skip.includes('west')) this.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, c, SHADE.west);
  }

  /** Horizontal rectangle facing up. */
  flat(x0: number, z0: number, x1: number, z1: number, y: number, color: Color | string, shade: number = SHADE.top): void {
    const c = typeof color === 'string' ? tmp.set(color) : color;
    this.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, c, shade);
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    const n = this.vertexCount;
    g.setIndex(new BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}
