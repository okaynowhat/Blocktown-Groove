import {
  BackSide, BufferAttribute, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, type Object3D,
} from 'three';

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

  fadeIn(): void {
    this.fadeTarget = 0;
  }

  /** Clears every fade at once (leaving VR, starting a battle, opening a menu). */
  reset(): void {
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
    this.fadeLevel = approach(this.fadeLevel, this.fadeTarget, dt * speed);
    if (this.fadeLevel > this.peak) this.peak = this.fadeLevel;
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

/** How dark the view gets with the head inside something: almost black, still showing a hint of the way out. */
const INSIDE_DARK = 0.92;

function approach(v: number, target: number, step: number): number {
  return v + Math.sign(target - v) * Math.min(Math.abs(target - v), step);
}
