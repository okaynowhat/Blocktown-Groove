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
}

export class Panel {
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
    // The distance is in local units; panels are never scaled, so it is metres.
    return t;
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
