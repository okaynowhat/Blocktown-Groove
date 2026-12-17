import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { MAP_H, MAP_W, TILE } from './map';

const COUNT = 160;
/** They rise from the ground to this height (metres), then start again at the bottom. */
const TOP = 6;
const m4 = new Matrix4();
const q = new Quaternion();
const v = new Vector3();
const sc = new Vector3();

/**
 * Volcano Valley's embers and Coral Deep's bubbles: small, slow things rising over the whole
 * district (the 2D overlays, play.html lines 2837 and 2838). They stand in the world, not in front
 * of the eyes: nothing follows the player and nothing tints the view. Embers are steady warm
 * specks; bubbles are see-through. Both rise at a walking-calm 0.2 to 0.35 m/s and fade in near
 * the ground and out at the top by shrinking (never by blinking). One draw call.
 */
export class Drift {
  readonly mesh: InstancedMesh;
  private readonly mat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false });
  private mode: 'ember' | 'sea' | null = null;
  /** Its own clock (seconds): it runs only while update() is called, so it stops under a menu (C9) and goes on without a jump. */
  clock = 0;
  /** Each one's place, size and speed (made once). */
  private readonly seeds = new Float32Array(COUNT * 4);

  constructor() {
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 0), this.mat, COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'drift';
    for (let i = 0; i < COUNT; i++) {
      const h = (i * 2654435761) >>> 0;
      this.seeds[i * 4] = ((h % 1000) / 1000) * MAP_W * TILE;
      this.seeds[i * 4 + 1] = (((h >>> 10) % 1000) / 1000) * MAP_H * TILE;
      this.seeds[i * 4 + 2] = ((h >>> 20) % 1000) / 1000;
      this.seeds[i * 4 + 3] = 0.2 + (((h >>> 5) % 100) / 100) * 0.15;
    }
  }

  /** The district's mood: embers, bubbles or nothing. */
  setMood(mood: string | null): void {
    this.mode = mood === 'ember' || mood === 'sea' ? mood : null;
    // Placed before it shows, so no frame draws the instances where they were made (all at the origin, full size).
    if (this.mode) this.place();
    this.mesh.visible = this.mode !== null;
    if (this.mode === 'ember') {
      this.mat.color.set(EMBER);
      this.mat.opacity = 0.85;
    } else if (this.mode === 'sea') {
      this.mat.color.set(BUBBLE);
      this.mat.opacity = 0.35;
    }
  }

  /** Every frame of play with no menu open: advances by dt seconds. */
  update(dt: number): void {
    if (!this.mode) return;
    this.clock += Math.min(dt, 0.1);
    this.place();
  }

  /** Puts every particle where the clock says. */
  private place(): void {
    const t = this.clock;
    const r0 = this.mode === 'ember' ? 0.04 : 0.09;
    for (let i = 0; i < COUNT; i++) {
      const x = this.seeds[i * 4]!;
      const z = this.seeds[i * 4 + 1]!;
      const phase = this.seeds[i * 4 + 2]!;
      const speed = this.seeds[i * 4 + 3]!;
      const y = ((t * speed + phase * TOP) % TOP);
      const fade = Math.min(1, y / 0.8, (TOP - y) / 0.8);
      v.set(x + 0.3 * Math.sin(t * 0.4 + i), y, z);
      sc.setScalar(r0 * (1 + (i % 3) * 0.3) * fade);
      this.mesh.setMatrixAt(i, m4.compose(v, q, sc));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const EMBER = new Color('#ff9a3c');
const BUBBLE = new Color('#cfefff');
