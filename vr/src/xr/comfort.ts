import {
  BackSide, BufferAttribute, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, type Object3D,
} from 'three';

/** Who may own the fade: the dark queue, or a respawn waiting for the dark. Each releases only its own claim. */
export type FadeOwner = 'queue' | 'respawn';

const VIGNETTE_CLEAR = 0.11;
const VIGNETTE_DARK = 0.24;

/**
 * Comfort helpers attached to the camera: a vignette that narrows the view during smooth
 * movement, and a short fade to black around teleports. Both fade smoothly and never flash.
 */
export class Comfort {
  private readonly vignette: Mesh;
  private readonly vignetteMat: MeshBasicMaterial;
  private readonly fade: Mesh;
  private readonly fadeMat: MeshBasicMaterial;
  private vignetteLevel = 0;
  private fadeLevel = 0;
  private peak = 0;
  private fadeTarget = 0;
  private insideLevel = 0;
  /** Seconds the view must stay black whatever is asked (one frame after a move in the dark, longer after a snap to black). */
  private holdDark = 0;
  /** Who holds the fade: while anyone does, nothing else may clear it (reset keeps it). */
  private readonly claims = new Set<FadeOwner>();
  /** How long the view has been black with nobody owning the fade (seconds), for the watchdog. */
  private blackFor = 0;

  constructor(camera: Object3D) {
    // At 0.2 m from the eye: clear out to about 29 degrees, fully dark from about 50 degrees.
    const ring = new RingGeometry(VIGNETTE_CLEAR, 0.6, 48, 8);
    const pos = ring.getAttribute('position');
    const colors = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      colors[i * 4 + 3] = Math.min(1, (r - VIGNETTE_CLEAR) / (VIGNETTE_DARK - VIGNETTE_CLEAR));
    }
    ring.setAttribute('color', new BufferAttribute(colors, 4));
    this.vignetteMat = new MeshBasicMaterial({ color: '#000000', vertexColors: true, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
    this.vignette = new Mesh(ring, this.vignetteMat);
    this.vignette.position.z = -0.2;
    this.vignette.renderOrder = 1000;
    this.vignette.visible = false;
    this.vignette.frustumCulled = false;
    camera.add(this.vignette);

    this.fadeMat = new MeshBasicMaterial({ color: '#000000', side: BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false });
    this.fade = new Mesh(new SphereGeometry(0.15, 12, 8), this.fadeMat);
    this.fade.renderOrder = 1001;
    this.fade.visible = false;
    this.fade.frustumCulled = false;
    camera.add(this.fade);
  }

  /** True once the screen is fully dark, so a teleport can happen unseen. */
  get dark(): boolean {
    return this.fadeLevel >= 0.99;
  }

  fadeOut(): void {
    this.fadeTarget = 1;
  }

  /** Fades back in, unless someone still owns the fade (they fade in when they give it back). */
  fadeIn(): void {
    if (this.claims.size > 0) return;
    // A view that is black now stays black for one more frame: whatever was moved in the dark is
    // first drawn unseen, and only then does the view open (C3).
    if (this.fadeTarget === 1 && this.fadeLevel >= 0.99) this.holdDark = Math.max(this.holdDark, 1e-6);
    this.fadeTarget = 0;
  }

  /**
   * An owner takes the fade (true) or gives back its own claim (false); taking it twice is one
   * claim, and giving back a claim not held does nothing. While anyone owns it, reset() leaves the
   * fade alone (a menu opening cannot clear a fade that work is waiting for) and fadeIn() waits for
   * the last owner.
   */
  claim(owner: FadeOwner, on: boolean): void {
    if (on === this.claims.has(owner)) return;
    if (on) this.claims.add(owner);
    else this.claims.delete(owner);
    this.blackFor = 0;
  }

  get owned(): boolean {
    return this.claims.size > 0;
  }

  /** Black at once (this frame), held SNAP_HOLD so it reads as a short fade, not a blink. */
  snapBlack(): void {
    this.fadeTarget = 1;
    this.fadeLevel = 1;
    this.holdDark = Math.max(this.holdDark, SNAP_HOLD);
    this.apply();
  }

  /** Clears every fade at once (leaving VR, starting a battle, opening a menu), unless someone owns it. */
  reset(): void {
    if (this.claims.size > 0) {
      this.insideLevel = 0;
      this.vignetteLevel = 0;
      this.apply();
      return;
    }
    this.holdDark = 0;
    this.fadeTarget = 0;
    this.fadeLevel = 0;
    this.insideLevel = 0;
    this.vignetteLevel = 0;
    this.apply();
  }

  /** How strong the movement vignette is right now, 0 to 1 (for tests). */
  get vignetteStrength(): number {
    return this.vignetteLevel;
  }

  /** The darkest the fade has been since this was last asked, 0 to 1 (for tests). Asking clears it. */
  takePeak(): number {
    const p = this.peak;
    this.peak = 0;
    return p;
  }

  /** How dark the view is right now, 0 to 1 (for tests). */
  get darkness(): number {
    return Math.max(this.fadeLevel, this.insideLevel);
  }

  /**
   * moving: 0 when still, 1 at full smooth speed. inside: true while the head is inside a
   * wall or block (possible by walking in the room); the view then dims towards black.
   */
  update(dt: number, moving: number, vignetteOn: boolean, inside: boolean): void {
    const target = vignetteOn ? Math.min(1, moving) * 0.85 : 0;
    this.vignetteLevel += (target - this.vignetteLevel) * Math.min(1, dt * 8);
    const speed = this.fadeTarget > this.fadeLevel ? 12 : 7;
    if (this.holdDark > 0 && this.fadeTarget < this.fadeLevel) this.holdDark = Math.max(0, this.holdDark - Math.max(dt, 1e-6));
    else this.fadeLevel = approach(this.fadeLevel, this.fadeTarget, dt * speed);
    if (this.fadeLevel > this.peak) this.peak = this.fadeLevel;
    // The watchdog: black for WATCHDOG seconds with nobody owning the fade means something was
    // left undone; the view comes back rather than stay black (C3). An owner that holds it far
    // longer than any work takes (OWNED_LIMIT) is let go too.
    this.blackFor = this.fadeLevel >= 0.99 ? this.blackFor + dt : 0;
    if (this.blackFor > (this.claims.size > 0 ? OWNED_LIMIT : WATCHDOG)) {
      if (this.claims.size > 0) console.error('the fade was owned too long; giving the view back');
      this.claims.clear();
      this.blackFor = 0;
      this.fadeTarget = 0;
    }
    this.insideLevel = approach(this.insideLevel, inside ? INSIDE_DARK : 0, dt * 4);
    this.apply();
  }

  private apply(): void {
    this.vignetteMat.opacity = this.vignetteLevel;
    this.vignette.visible = this.vignetteLevel > 0.01;
    const dark = Math.max(this.fadeLevel, this.insideLevel);
    this.fadeMat.opacity = dark;
    this.fade.visible = dark > 0.001;
  }
}

/** Longest the view may stay black with nobody owning the fade (seconds); travel holds it 1.5 s at most. */
export const WATCHDOG = 2;
/** Longest an owner may hold the view black (seconds): the dark queue needs a fraction of a second. */
export const OWNED_LIMIT = 6;
/** How long a snap to black holds before fading back in (seconds). */
export const SNAP_HOLD = 0.15;

/** How dark the view gets with the head inside something: almost black, still showing a hint of the way out. */
const INSIDE_DARK = 0.92;

function approach(v: number, target: number, step: number): number {
  return v + Math.sign(target - v) * Math.min(Math.abs(target - v), step);
}
