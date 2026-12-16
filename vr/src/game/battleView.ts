import {
  Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry,
  Vector3, BufferAttribute, BufferGeometry,
} from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import type { NoteState } from './judge';
import { DESKTOP_PADS, VR_PADS } from './padLayout';
import { BEAT } from './chart';

/** Lane colours (left, down, up, right); arrows also differ in direction, so colour is never the only cue. */
export const LANE_COLORS = ['#ff6fb5', '#4dabf7', '#51cf66', '#ffd43b'] as const;
/** Rotation (radians about the view axis) that turns an up-pointing arrow into each lane's arrow. */
const LANE_ROT = [Math.PI / 2, Math.PI, 0, -Math.PI / 2] as const;

export interface PadLayout {
  /** Pad centres in battle-local space (metres). The player stands at the origin facing -Z. */
  pads: Vector3[];
  padSize: number;
  /** How far before its pad an arrow first appears. */
  trackLength: number;
}

/** Pads from the layout constants, placed relative to the eye height when the battle starts. */
export function padLayout(mode: 'xr' | 'desktop', headY: number, trackLength: number): PadLayout {
  const spec = mode === 'xr' ? VR_PADS : DESKTOP_PADS;
  return {
    pads: spec.pads.map(([x, y, z]) => new Vector3(x, headY + y, z)),
    padSize: spec.padSize,
    trackLength,
  };
}

function arrowGeometry(size: number): BufferGeometry {
  const s = new Shape();
  const w = size / 2;
  s.moveTo(0, w);
  s.lineTo(w, 0);
  s.lineTo(w * 0.4, 0);
  s.lineTo(w * 0.4, -w);
  s.lineTo(-w * 0.4, -w);
  s.lineTo(-w * 0.4, 0);
  s.lineTo(-w, 0);
  s.closePath();
  const face = new ShapeGeometry(s);
  const outline = new ShapeGeometry(s);
  outline.scale(1.25, 1.25, 1);
  outline.translate(0, 0, -0.004);
  return mergeWithShade([face, outline], [1, 0.12]);
}

function mergeWithShade(parts: BufferGeometry[], shades: number[]): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  parts.forEach((p, k) => {
    const base = pos.length / 3;
    const pa = p.getAttribute('position');
    for (let i = 0; i < pa.count; i++) {
      pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
      const s = shades[k] ?? 1;
      col.push(s, s, s);
    }
    const ix = p.getIndex();
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i));
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

const m4 = new Matrix4();
const q = new Quaternion();
const v = new Vector3();
const sc = new Vector3();
const zAxis = new Vector3(0, 0, 1);
const hidden = new Matrix4().makeScale(0, 0, 0);

/** The 3D battle track: four pads, lane rails and the flying arrows (one instanced draw call). */
export class BattleView {
  readonly group = new Group();
  private arrows: InstancedMesh | null = null;
  private readonly padMats: MeshBasicMaterial[] = [];
  private readonly padGlow = [0, 0, 0, 0];
  private rails: Mesh | null = null;
  private padObjs: Group | null = null;
  private layout: PadLayout | null = null;
  private markGeo: BufferGeometry | null = null;
  private readonly markMat = new MeshBasicMaterial({ vertexColors: true, fog: false });
  private readonly base = LANE_COLORS.map((c) => new Color(c).multiplyScalar(0.55));
  private readonly bright = LANE_COLORS.map((c) => new Color(c).lerp(new Color('#ffffff'), 0.5));
  /**
   * Frosty Harbour's snow gusts, made calm: the 2D game covers the arrows with a white flash on
   * beats 10 to 14 of every 16 (play.html line 3252). Here a few flakes drift past beside the
   * track over those beats, fading in and out over two seconds, and never cover an arrow or a
   * pad (C8: no flashing; the arrows stay readable).
   */
  private snow: Mesh | null = null;
  private readonly snowMat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, fog: false });

  constructor() {
    this.group.visible = false;
  }

  build(layout: PadLayout, noteCount: number, gust = false): void {
    this.clear();
    this.layout = layout;
    this.padObjs = new Group();
    const arrowGeo = arrowGeometry(layout.padSize * 0.75);
    this.markGeo = arrowGeo;
    layout.pads.forEach((p, lane) => {
      const mat = new MeshBasicMaterial({ color: this.base[lane] ?? 0xffffff, fog: false });
      this.padMats.push(mat);
      const g = new GeometryBuilder();
      const h = layout.padSize / 2;
      g.box(-h, -h, -0.02, h, h, 0.02, '#ffffff', []);
      const pad = new Mesh(g.build(), mat);
      pad.position.copy(p);
      const mark = new Mesh(arrowGeo, this.markMat);
      mark.position.set(0, 0, 0.025);
      mark.rotation.z = LANE_ROT[lane] ?? 0;
      pad.add(mark);
      this.padObjs?.add(pad);
    });
    this.group.add(this.padObjs);
    this.rails = this.buildRails(layout);
    this.group.add(this.rails);
    this.arrows = new InstancedMesh(arrowGeometry(layout.padSize * 0.9), this.markMat, Math.max(1, noteCount));
    this.arrows.instanceMatrix.setUsage(DynamicDrawUsage);
    this.arrows.frustumCulled = false;
    const c = new Color();
    for (let i = 0; i < noteCount; i++) {
      this.arrows.setMatrixAt(i, hidden);
      this.arrows.setColorAt(i, c.set(LANE_COLORS[0]));
    }
    this.group.add(this.arrows);
    if (gust) this.buildSnow(layout);
  }

  /** Flakes in two bands outside the outermost lanes, from the pads to the far end of the track. */
  private buildSnow(layout: PadLayout): void {
    const xs = layout.pads.map((p) => p.x);
    const edge = Math.max(...xs.map(Math.abs)) + layout.padSize / 2 + 0.35;
    const y0 = (layout.pads[0]?.y ?? 1) - 0.4;
    const z0 = layout.pads[0]?.z ?? -0.4;
    const g = new GeometryBuilder();
    for (let i = 0; i < 48; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (edge + ((i * 37) % 70) / 100);
      const y = y0 + ((i * 53) % 160) / 100;
      const z = z0 - ((i * 29) % 100) / 100 * layout.trackLength;
      const r = 0.025 + (i % 3) * 0.01;
      g.box(x - r, y - r, z - r, x + r, y + r, z + r, '#ffffff', []);
    }
    this.snow = new Mesh(g.build(), this.snowMat);
    this.group.add(this.snow);
  }

  private buildRails(layout: PadLayout): Mesh {
    const g = new GeometryBuilder();
    layout.pads.forEach((p, lane) => {
      const col = new Color(LANE_COLORS[lane]).multiplyScalar(0.45);
      const w = 0.012;
      const y = p.y - layout.padSize / 2 - 0.01;
      g.box(p.x - w, y - w, p.z - layout.trackLength, p.x + w, y + w, p.z - 0.02, col, []);
    });
    return new Mesh(g.build(), blockyMaterial);
  }

  /** Sets lane colours on the instanced arrows once the chart is known. */
  colorArrows(notes: readonly NoteState[]): void {
    if (!this.arrows) return;
    const c = new Color();
    notes.forEach((n, i) => this.arrows?.setColorAt(i, c.set(LANE_COLORS[n.lane])));
    if (this.arrows.instanceColor) this.arrows.instanceColor.needsUpdate = true;
  }

  /** Positions every arrow for battle time t. Arrows reach their pad exactly at their note time. */
  update(notes: readonly NoteState[], t: number, speed: number, dt: number): void {
    const a = this.arrows;
    const l = this.layout;
    if (!a || !l) return;
    if (this.snow) {
      const beat = (((t / BEAT) % 16) + 16) % 16;
      // Rises and falls smoothly over beats 10 to 14 (about two seconds), drifting slowly down and sideways.
      this.snowMat.opacity = beat >= 10 && beat < 14 ? 0.75 * Math.sin(((beat - 10) / 4) * Math.PI) : 0;
      this.snow.visible = this.snowMat.opacity > 0.01;
      this.snow.position.set(0.12 * Math.sin(t * 0.7), -((t * 0.15) % 0.3), 0);
    }
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i]!;
      const ahead = (n.t - t) * speed;
      const pad = l.pads[n.lane];
      if (n.state !== 0 || ahead > l.trackLength || ahead < -0.25 || !pad) {
        a.setMatrixAt(i, hidden);
        continue;
      }
      // Grow in over the first half metre so arrows never pop into view.
      const grow = Math.min(1, (l.trackLength - ahead) / 0.5);
      v.set(pad.x, pad.y, pad.z - ahead);
      q.setFromAxisAngle(zAxis, LANE_ROT[n.lane] ?? 0);
      sc.set(grow, grow, grow);
      a.setMatrixAt(i, m4.compose(v, q, sc));
    }
    a.instanceMatrix.needsUpdate = true;
    for (let lane = 0; lane < 4; lane++) {
      const g = this.padGlow[lane] ?? 0;
      if (g <= 0) continue;
      const ng = Math.max(0, g - dt * 4);
      this.padGlow[lane] = ng;
      this.padMats[lane]?.color.copy(this.base[lane]!).lerp(this.bright[lane]!, ng);
    }
  }

  /** A soft glow on a pad that fades over a quarter second (no flashing). */
  glow(lane: number): void {
    this.padGlow[lane] = 1;
  }

  private clear(): void {
    for (const m of this.padMats) m.dispose();
    this.padMats.length = 0;
    this.padGlow.fill(0);
    if (this.arrows) {
      this.arrows.geometry.dispose();
      this.arrows.dispose();
    }
    this.rails?.geometry.dispose();
    this.snow?.geometry.dispose();
    this.snow = null;
    this.markGeo?.dispose();
    this.padObjs?.traverse((o) => { if (o instanceof Mesh && o.geometry !== this.markGeo) o.geometry.dispose(); });
    this.group.clear();
    this.arrows = null;
    this.rails = null;
    this.padObjs = null;
  }
}
