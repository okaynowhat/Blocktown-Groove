import {
  CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { UI } from './theme';

export interface ButtonRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Align = 'left' | 'center' | 'right';

/** Button labels never get smaller than this many canvas pixels. */
export const MIN_BUTTON_FONT = 30;

/** Drawing helpers for a panel's canvas. Coordinates are canvas pixels. */
export class Painter {
  readonly buttons: ButtonRect[] = [];

  constructor(readonly ctx: CanvasRenderingContext2D, readonly w: number, readonly h: number) {}

  background(color: string = UI.bg, edge: string = UI.bgEdge): void {
    const c = this.ctx;
    c.clearRect(0, 0, this.w, this.h);
    roundRect(c, 4, 4, this.w - 8, this.h - 8, Math.min(40, this.h / 6));
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = edge;
    c.stroke();
  }

  /** Draws text, wrapping at maxWidth if given. Returns the y below the last line. */
  text(str: string, x: number, y: number, size: number, color: string = UI.text, align: Align = 'left', maxWidth = 0, weight = 'bold'): number {
    const c = this.ctx;
    c.font = `${weight} ${size}px ${UI.font}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'top';
    const lines = maxWidth > 0 ? wrap(c, str, maxWidth) : [str];
    const lh = Math.round(size * 1.25);
    for (const line of lines) {
      c.fillText(line, x, y);
      y += lh;
    }
    return y;
  }

  /** Like text(), but only measures: returns the y below the last line without drawing. */
  measure(str: string, y: number, size: number, maxWidth: number, weight = 'bold'): number {
    this.ctx.font = `${weight} ${size}px ${UI.font}`;
    return y + wrap(this.ctx, str, maxWidth).length * Math.round(size * 1.25);
  }

  /**
   * A button. With a swatch it shows that colour; a disabled button is drawn dimmed and cannot be
   * pressed (it is not registered).
   */
  button(id: string, label: string, x: number, y: number, w: number, h: number, kind: 'normal' | 'primary' | 'selected' = 'normal', opts: { swatch?: string; disabled?: boolean } = {}): void {
    const c = this.ctx;
    roundRect(c, x, y, w, h, Math.min(24, h / 3));
    c.fillStyle = opts.disabled ? UI.bg : kind === 'primary' ? UI.buttonPrimary : UI.button;
    c.fill();
    if (opts.swatch) {
      roundRect(c, x + 10, y + 10, w - 20, h - 20, Math.min(16, h / 4));
      c.fillStyle = opts.swatch;
      c.fill();
    }
    c.lineWidth = kind === 'selected' ? 6 : 3;
    c.strokeStyle = kind === 'selected' ? UI.selected : UI.bgEdge;
    c.stroke();
    // Long labels shrink to fit, but never below MIN_BUTTON_FONT (layouts must leave room).
    let size = Math.round(h * 0.42);
    c.font = `bold ${size}px ${UI.font}`;
    while (size > MIN_BUTTON_FONT && c.measureText(label).width > w - 20) {
      size -= 2;
      c.font = `bold ${size}px ${UI.font}`;
    }
    c.fillStyle = opts.disabled ? UI.soft : UI.text;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (label) c.fillText(label, x + w / 2, y + h / 2 + 1);
    if (!opts.disabled) this.buttons.push({ id, x, y, w, h });
  }

  bar(x: number, y: number, w: number, h: number, frac: number, color: string, mark = -1): void {
    const c = this.ctx;
    roundRect(c, x, y, w, h, h / 2);
    c.fillStyle = '#00000066';
    c.fill();
    const f = Math.max(0, Math.min(1, frac));
    if (f > 0) {
      roundRect(c, x, y, Math.max(h, w * f), h, h / 2);
      c.fillStyle = color;
      c.fill();
    }
    if (mark >= 0) {
      c.fillStyle = UI.text;
      c.fillRect(x + w * mark - 2, y - 6, 4, h + 12);
    }
  }
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function wrap(c: CanvasRenderingContext2D, str: string, maxWidth: number): string[] {
  const words = str.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (line && c.measureText(test).width > maxWidth) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const highlightMaterial = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false, fog: false, toneMapped: false });

const invM = new Matrix4();
const lo = new Vector3();
const ld = new Vector3();

/**
 * A flat world-space panel whose face is a canvas. Content is drawn only when it
 * changes, then uploaded once. Buttons drawn on it can be hit by a pointer ray.
 */
export interface PanelOptions {
  /** Mipmapped texture, for panels seen from far away (name labels); costs more per redraw. */
  mipmaps?: boolean;
  /**
   * Texture pixels per layout pixel (default 1). Below 1 the painters still lay out at pxPerM but
   * the canvas, and every upload, is smaller.
   */
  texScale?: number;
  /** The most the panel grows with the text size (default the largest text size, 1.4). */
  maxScale?: number;
}

export class Panel {
  /**
   * How much larger every panel is drawn (the text size setting, 0.9.0): 1, 1.2 or 1.4. A panel grows
   * as a whole (its mesh is scaled), so its text grows with it and its layout, checked at every size,
   * never changes. A panel inside another panel (the score board's parts) grows with its parent.
   */
  static scale = 1;
  private static readonly live = new Set<Panel>();

  /** Sets the size of every panel, now and from now on. */
  static setScale(s: number): void {
    Panel.scale = s;
    for (const p of Panel.live) p.applyScale();
  }

  readonly mesh: Mesh;
  /** A soft quad over the hovered button, so hovering never redraws the canvas. */
  private readonly highlight: Mesh;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: CanvasTexture;
  private buttons: ButtonRect[] = [];
  private hovered: string | null = null;
  private painter: ((p: Painter) => void) | null = null;
  /** How many times the canvas has been uploaded (for tests and the debug readout). */
  uploads = 0;
  /** Layout size in pixels (what painters see); the canvas is this times texScale. */
  private readonly layoutW: number;
  private readonly layoutH: number;
  private readonly texScale: number;

  constructor(readonly widthM: number, readonly heightM: number, pxPerM = 800, opts: PanelOptions = {}) {
    this.canvas = document.createElement('canvas');
    this.layoutW = Math.round(widthM * pxPerM);
    this.layoutH = Math.round(heightM * pxPerM);
    this.texScale = opts.texScale ?? 1;
    this.maxScale = opts.maxScale ?? 1.4;
    Object.assign(this.baseBox, { w: widthM, h: heightM });
    this.canvas.width = Math.round(this.layoutW * this.texScale);
    this.canvas.height = Math.round(this.layoutH * this.texScale);
    // A CPU-side canvas: uploading it to a texture then needs no read-back from the GPU.
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D canvas is not available');
    this.ctx = ctx;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.minFilter = opts.mipmaps ? LinearMipmapLinearFilter : LinearFilter;
    this.texture.generateMipmaps = !!opts.mipmaps;
    this.texture.anisotropy = opts.mipmaps ? 4 : 1;
    const mat = new MeshBasicMaterial({ map: this.texture, alphaTest: 0.5, fog: false, toneMapped: false });
    this.mesh = new Mesh(new PlaneGeometry(widthM, heightM), mat);
    this.mesh.name = 'panel';
    this.highlight = new Mesh(new PlaneGeometry(1, 1), highlightMaterial);
    this.highlight.position.z = 0.003;
    this.highlight.visible = false;
    this.mesh.add(this.highlight);
    Panel.live.add(this);
    this.applyScale();
  }

  /**
   * The most this panel grows with the text size (1.4 by default). A panel too large to grow all the
   * way and still be placed comfortably (placement.ts fitPose) is held smaller (PANEL_MAX_SCALE).
   */
  readonly maxScale: number;
  private readonly box = { w: 0, h: 0 };

  /** The text size asked of this panel: the setting, held to its maxScale. */
  get wantedScale(): number {
    return Math.min(Panel.scale, this.maxScale);
  }

  /** The size placement found room for (placement.ts Placer): at most wantedScale, at least 1. */
  private fitScale = Number.POSITIVE_INFINITY;

  /** The text size this panel is drawn at: the setting, held to its maxScale and to where it was placed. */
  get scaleNow(): number {
    return Math.min(this.wantedScale, this.fitScale);
  }

  /** Placement found room for this size (1 is 100 percent). */
  setFitScale(s: number): void {
    if (s === this.fitScale) return;
    this.fitScale = s;
    this.applyScale();
  }

  /** The panel's size at 100 percent (metres), for placing it. */
  readonly baseBox: { readonly w: number; readonly h: number } = { w: 0, h: 0 };

  /**
   * The panel's size in the world now (metres), for placing it: the one place where placement
   * learns the text size (a Box for placement.ts). The same object every call (no garbage).
   */
  worldBox(): { readonly w: number; readonly h: number } {
    const s = this.mesh.scale.x;
    this.box.w = this.widthM * s;
    this.box.h = this.heightM * s;
    return this.box;
  }

  /** Grows the panel to the text size, unless it is part of another panel (which grows instead). */
  applyScale(): void {
    let up = this.mesh.parent;
    while (up) {
      if (up.name === 'panel') {
        this.mesh.scale.setScalar(1);
        return;
      }
      up = up.parent;
    }
    this.mesh.scale.setScalar(this.scaleNow);
  }

  get visible(): boolean {
    return this.mesh.visible;
  }

  set visible(v: boolean) {
    this.mesh.visible = v;
  }

  /** Replaces the content and redraws. */
  draw(fn: (p: Painter) => void): void {
    this.painter = fn;
    this.redraw();
  }

  redraw(): void {
    this.applyScale();
    if (!this.painter) return;
    this.ctx.setTransform(this.texScale, 0, 0, this.texScale, 0, 0);
    const p = new Painter(this.ctx, this.layoutW, this.layoutH);
    this.painter(p);
    this.buttons = p.buttons;
    this.texture.needsUpdate = true;
    this.uploads++;
    this.placeHighlight();
  }

  /** Frees the panel's GPU resources and takes it out of the scene (when its district is left). */
  dispose(): void {
    Panel.live.delete(this);
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.texture.dispose();
    this.highlight.geometry.dispose();
    this.painter = null;
  }

  setHover(id: string | null): void {
    if (id === this.hovered) return;
    this.hovered = id;
    this.placeHighlight();
  }

  /** Centre of a button in world space (for tests that aim a controller at it). */
  buttonWorld(id: string, out: Vector3): Vector3 | null {
    const b = this.buttons.find((r) => r.id === id);
    if (!b) return null;
    out.set(((b.x + b.w / 2) / this.layoutW - 0.5) * this.widthM, (0.5 - (b.y + b.h / 2) / this.layoutH) * this.heightM, 0);
    this.mesh.updateWorldMatrix(true, false);
    return this.mesh.localToWorld(out);
  }

  private placeHighlight(): void {
    const b = this.hovered ? this.buttons.find((r) => r.id === this.hovered) : undefined;
    this.highlight.visible = !!b;
    if (!b) return;
    const sx = this.widthM / this.layoutW;
    const sy = this.heightM / this.layoutH;
    this.highlight.scale.set(b.w * sx, b.h * sy, 1);
    this.highlight.position.x = (b.x + b.w / 2) * sx - this.widthM / 2;
    this.highlight.position.y = this.heightM / 2 - (b.y + b.h / 2) * sy;
  }

  /**
   * Intersects a world-space ray with the panel. Returns the distance, or -1 on a miss;
   * the button under the hit point (if any) is written to hit.button.
   */
  raycast(origin: Vector3, dir: Vector3, hit: { button: string | null }): number {
    hit.button = null;
    if (!this.mesh.visible || !isShown(this.mesh)) return -1;
    invM.copy(this.mesh.matrixWorld).invert();
    lo.copy(origin).applyMatrix4(invM);
    ld.copy(dir).transformDirection(invM);
    if (Math.abs(ld.z) < 1e-6) return -1;
    const t = -lo.z / ld.z;
    if (t <= 0) return -1;
    const x = lo.x + ld.x * t;
    const y = lo.y + ld.y * t;
    if (Math.abs(x) > this.widthM / 2 || Math.abs(y) > this.heightM / 2) return -1;
    const px = (x / this.widthM + 0.5) * this.layoutW;
    const py = (0.5 - y / this.heightM) * this.layoutH;
    for (const b of this.buttons) {
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) hit.button = b.id;
    }
    // In metres in the world (a panel may be grown by the text size).
    lo.set(x, y, 0).applyMatrix4(this.mesh.matrixWorld);
    return lo.distanceTo(origin);
  }
}

function isShown(o: { visible: boolean; parent: unknown }): boolean {
  let cur: { visible: boolean; parent: unknown } | null = o;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent as { visible: boolean; parent: unknown } | null;
  }
  return true;
}
