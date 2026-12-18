import {
  Color, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Shape, ShapeGeometry,
  Vector3, BufferAttribute, BufferGeometry,
} from 'three';
import type { Twist } from './rivals';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import type { NoteState } from './judge';
import { DESKTOP_PADS, VR_PADS } from './padLayout';
import { BEAT } from './chart';

const BUBBLES = 5;

/** The fractional part, always 0 to 1 (also for negative numbers, such as battle time before the first bar). */
export function mod1(x: number): number {
  return ((x % 1) + 1) % 1;
}
/** Battle bubbles grow and shrink over this part of their rise (0 to 1). */
const BUBBLE_FADE = 0.15;
/** Sand and bubbles stay at least this far beyond the farthest pad (metres), never between the eye and the pads. */
export const TWIST_CLEAR = 0.35;

/**
 * A point along the track beyond the pads: u = 0 is TWIST_CLEAR past the farthest pad, u = 1 is
 * 0.1 m short of where the arrows appear. Works for every track length (2 to 4 m) in VR and on desktop.
 */
export function trackZ(far: number, trackLength: number, u: number): number {
  return far - TWIST_CLEAR - u * (trackLength - TWIST_CLEAR - 0.1);
}

/** The farthest pad's z (the pads of the VR arc are not all at one depth). */
export function farPad(l: PadLayout): number {
  return Math.min(...l.pads.map((p) => p.z));
}
const warm = new Color('#ffb070');

/** Lane colours (left, down, up, right); arrows also differ in direction, so colour is never the only cue. */
export const LANE_COLORS = ['#ff6fb5', '#4dabf7', '#51cf66', '#ffd43b'] as const;
/** Rotation (radians about the view axis) that turns an up-pointing arrow into each lane's arrow. */
export const LANE_ROT = [Math.PI / 2, Math.PI, 0, -Math.PI / 2] as const;
/** High-contrast arrows (0.9.0): every lane's arrow is white; its direction alone tells the lane (C14). */
export const CONTRAST_ARROW = '#ffffff';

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
const white = new Color('#ffffff');
const padColor = new Color();

/** The 3D battle track: four pads, lane rails and the flying arrows (one instanced draw call). */
export class BattleView {
  readonly group = new Group();
  private arrows: InstancedMesh | null = null;
  /** One white material for the four pads; each pad's colour is its instance colour. */
  private readonly padMat = new MeshBasicMaterial({ color: '#ffffff', fog: false });
  private pads: InstancedMesh | null = null;
  private marks: InstancedMesh | null = null;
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
  /**
   * The twists of districts five to ten, each kept calm (DESIGN.md, C8): the arrows have their own
   * material so Neon Night can dim them slowly (never below 70 %, a 2 s cycle, the 2D arrows blink)
   * and Volcano Valley can tint them warm on its rumbling beats (the 2D arrows shake); Cloud
   * Harbour's arrows sway a little sideways and settle before the pads; Star Station's turn once
   * on the way and arrive upright; Desert Circuit's sand is a translucent band drifting along the
   * track (the 2D band is nearly opaque); Coral Deep's bubbles are see-through and rise slowly.
   */
  private twist: Twist | null = null;
  private padFar = 0;
  private padLeft = 0;
  private padSpan = 0;
  private readonly arrowMat = new MeshBasicMaterial({ vertexColors: true, fog: false });
  private sand: Mesh | null = null;
  private bubbles: InstancedMesh | null = null;
  private readonly sandMat = new MeshBasicMaterial({ color: '#e2c480', transparent: true, opacity: 0.3, depthWrite: false, fog: false });
  private readonly bubbleMat = new MeshBasicMaterial({ color: '#8fd8f5', transparent: true, opacity: 0.35, depthWrite: false, fog: false });

  constructor() {
    this.group.visible = false;
  }

  build(layout: PadLayout, noteCount: number, gust = false, twist: Twist | null = null): void {
    this.clear();
    this.layout = layout;
    this.twist = twist;
    this.padFar = farPad(layout);
    this.padLeft = Math.min(...layout.pads.map((p) => p.x));
    this.padSpan = Math.max(...layout.pads.map((p) => p.x)) - this.padLeft;
    this.arrowMat.color.set('#ffffff');
    this.padObjs = new Group();
    const arrowGeo = arrowGeometry(layout.padSize * 0.75);
    this.markGeo = arrowGeo;
    // The four pads are one draw and their four arrows another (instances, two draws in place of eight
    // per eye). A pad's glow is its instance colour.
    const g = new GeometryBuilder();
    const h = layout.padSize / 2;
    g.box(-h, -h, -0.02, h, h, 0.02, '#ffffff', []);
    const n = layout.pads.length;
    const pads = new InstancedMesh(g.build(), this.padMat, n);
    const marks = new InstancedMesh(arrowGeo, this.markMat, n);
    pads.name = 'pads';
    marks.name = 'pad-arrows';
    pads.frustumCulled = false;
    marks.frustumCulled = false;
    layout.pads.forEach((p, lane) => {
      pads.setMatrixAt(lane, m4.makeTranslation(p.x, p.y, p.z));
      pads.setColorAt(lane, this.base[lane] ?? white);
      q.setFromAxisAngle(zAxis, LANE_ROT[lane] ?? 0);
      v.set(p.x, p.y, p.z + 0.025);
      sc.set(1, 1, 1);
      marks.setMatrixAt(lane, m4.compose(v, q, sc));
    });
    this.pads = pads;
    this.marks = marks;
    this.padObjs.add(pads, marks);
    this.group.add(this.padObjs);
    this.rails = this.buildRails(layout);
    this.group.add(this.rails);
    this.arrows = new InstancedMesh(arrowGeometry(layout.padSize * 0.9), this.arrowMat, Math.max(1, noteCount));
    this.arrows.instanceMatrix.setUsage(DynamicDrawUsage);
    this.arrows.frustumCulled = false;
    const c = new Color();
    for (let i = 0; i < noteCount; i++) {
      this.arrows.setMatrixAt(i, hidden);
      this.arrows.setColorAt(i, c.set(LANE_COLORS[0]));
    }
    this.group.add(this.arrows);
    if (gust) this.buildSnow(layout);
    if (twist === 'storm') this.buildSand(layout);
    if (twist === 'bubble') this.buildBubbles();
  }

  /** A band of sand across all four lanes, as wide as the track, that the arrows pass through. */
  private buildSand(layout: PadLayout): void {
    const xs = layout.pads.map((p) => p.x);
    const w = Math.max(...xs) - Math.min(...xs) + layout.padSize * 1.4;
    this.sand = new Mesh(new PlaneGeometry(w, layout.padSize * 1.6), this.sandMat);
    this.sand.position.set((Math.max(...xs) + Math.min(...xs)) / 2, layout.pads[0]?.y ?? 1, trackZ(this.padFar, layout.trackLength, 0.5));
    this.group.add(this.sand);
  }

  /** Five see-through bubbles over the track. */
  private buildBubbles(): void {
    this.bubbles = new InstancedMesh(new IcosahedronGeometry(1, 1), this.bubbleMat, BUBBLES);
    this.bubbles.frustumCulled = false;
    this.group.add(this.bubbles);
  }

  /**
   * A room's fading twist in VR: the arrows are a little dimmer for the whole song (steady, never
   * below 85 percent). With a district twist that already changes their brightness or tint (strobe,
   * quake) it adds nothing, so the arrows never get darker than C35 allows.
   */
  setDim(k: number): void {
    if (this.twist === 'strobe' || this.twist === 'quake') return;
    this.arrowMat.color.setScalar(Math.max(0.85, Math.min(1, k)));
  }

  /** Moves Desert Circuit's sand and Coral Deep's bubbles, and sets the arrows' brightness or tint. */
  private updateTwist(t: number, l: PadLayout): void {
    switch (this.twist) {
      case 'strobe':
        // 70 to 100 % over four beats (about 0.5 Hz): never a flash, never too dim to read.
        this.arrowMat.color.setScalar(0.85 + 0.15 * Math.cos((2 * Math.PI * t) / (4 * BEAT)));
        break;
      case 'quake': {
        // Beats 6 and 7 of every eight: a warm tint that eases in and out over the two beats.
        const beat = (((t / BEAT) % 8) + 8) % 8;
        const k = beat >= 6 ? Math.sin(((beat - 6) / 2) * Math.PI) : 0;
        this.arrowMat.color.set('#ffffff').lerp(warm, 0.4 * k);
        break;
      }
      case 'storm':
        // Drifts along the track and back (the 2D 1.15 rad/s), never onto the pads.
        if (this.sand) this.sand.position.z = trackZ(this.padFar, l.trackLength, 0.5 + 0.4 * Math.sin(t * 1.15));
        break;
      case 'bubble':
        if (this.bubbles) this.placeBubbles(t, l);
        break;
      default:
        break;
    }
  }

  private placeBubbles(t: number, l: PadLayout): void {
    const b = this.bubbles!;
    const x0 = this.padLeft;
    const span = this.padSpan;
    const y0 = (l.pads[0]?.y ?? 1) - 0.5;
    for (let i = 0; i < BUBBLES; i++) {
      // Rising at 0.12 m/s over a metre, each at its own place along the track; a slow sideways wander.
      // (Battle time is negative during the lead-in: a positive remainder keeps rise in 0 to 1.)
      const rise = mod1(t * 0.12 + i * 0.29);
      const r = 0.07 + (i % 3) * 0.025;
      v.set(x0 + ((i * 0.37) % 1) * span + 0.05 * Math.sin(t * 0.8 + i), y0 + rise, trackZ(this.padFar, l.trackLength, 0.1 + ((i * 0.43) % 0.8)));
      // Grows in at the bottom and shrinks away at the top: nothing appears or vanishes at full size.
      sc.setScalar(r * Math.min(1, rise / BUBBLE_FADE, (1 - rise) / BUBBLE_FADE));
      b.setMatrixAt(i, m4.compose(v, q.identity(), sc));
    }
    b.instanceMatrix.needsUpdate = true;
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
  /** What the track shows besides pads and arrows (for the test hook): the twist and its weather. */
  extras(): { twist: Twist | null; snow: boolean; sand: boolean; bubbles: boolean; contrast: boolean } {
    return { twist: this.twist, snow: this.snow !== null, sand: this.sand !== null, bubbles: this.bubbles !== null, contrast: this.contrast };
  }

  /** High-contrast arrows: white in every lane (set before colorArrows). */
  contrast = false;

  colorArrows(notes: readonly NoteState[]): void {
    if (!this.arrows) return;
    const c = new Color();
    notes.forEach((n, i) => this.arrows?.setColorAt(i, c.set(this.contrast ? CONTRAST_ARROW : LANE_COLORS[n.lane])));
    if (this.arrows.instanceColor) this.arrows.instanceColor.needsUpdate = true;
  }

  /** Positions every arrow for battle time t. Arrows reach their pad exactly at their note time. */
  update(notes: readonly NoteState[], t: number, speed: number, dt: number): void {
    const a = this.arrows;
    const l = this.layout;
    if (!a || !l) return;
    if (this.twist) this.updateTwist(t, l);
    if (this.snow) {
      const beat = (((t / BEAT) % 16) + 16) % 16;
      // Rises and falls smoothly over beats 10 to 14 (about two seconds), drifting slowly down and sideways.
      this.snowMat.opacity = beat >= 10 && beat < 14 ? 0.75 * Math.sin(((beat - 10) / 4) * Math.PI) : 0;
      this.snow.visible = this.snowMat.opacity > 0.01;
      this.snow.position.set(0.12 * Math.sin(t * 0.7), -0.3 * mod1((t * 0.15) / 0.3), 0);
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
      // Cloud Harbour: up to 6 cm sideways, gone over the last 40 % of the track.
      const sway = this.twist === 'sway' ? 0.06 * Math.sin(t * 2.6 + n.t * 1.7) * Math.min(1, Math.max(0, (ahead / l.trackLength - 0.4) / 0.3)) : 0;
      // Star Station: one turn on the way in, upright for the last 15 % of the track.
      const spin = this.twist === 'spin' ? 2 * Math.PI * Math.min(1, Math.max(0, (ahead / l.trackLength - 0.15) / 0.85)) : 0;
      v.set(pad.x + sway, pad.y, pad.z - ahead);
      q.setFromAxisAngle(zAxis, (LANE_ROT[n.lane] ?? 0) + spin);
      sc.set(grow, grow, grow);
      a.setMatrixAt(i, m4.compose(v, q, sc));
    }
    a.instanceMatrix.needsUpdate = true;
    for (let lane = 0; lane < 4; lane++) {
      const g = this.padGlow[lane] ?? 0;
      if (g <= 0) continue;
      const ng = Math.max(0, g - dt * 4);
      this.padGlow[lane] = ng;
      this.pads?.setColorAt(lane, padColor.copy(this.base[lane]!).lerp(this.bright[lane]!, ng));
      if (this.pads?.instanceColor) this.pads.instanceColor.needsUpdate = true;
    }
  }

  /** A soft glow on a pad that fades over a quarter second (no flashing). */
  glow(lane: number): void {
    this.padGlow[lane] = 1;
  }

  private clear(): void {
    this.pads?.dispose();
    this.pads = null;
    // The arrows on the pads: their instance buffers too (their shape is markGeo, freed below).
    this.marks?.dispose();
    this.marks = null;
    this.padGlow.fill(0);
    if (this.arrows) {
      this.arrows.geometry.dispose();
      this.arrows.dispose();
    }
    this.rails?.geometry.dispose();
    this.snow?.geometry.dispose();
    this.snow = null;
    this.sand?.geometry.dispose();
    this.sand = null;
    if (this.bubbles) {
      this.bubbles.geometry.dispose();
      this.bubbles.dispose();
    }
    this.bubbles = null;
    this.twist = null;
    this.markGeo?.dispose();
    this.padObjs?.traverse((o) => { if (o instanceof Mesh && o.geometry !== this.markGeo) o.geometry.dispose(); });
    this.group.clear();
    this.arrows = null;
    this.rails = null;
    this.padObjs = null;
  }
}
