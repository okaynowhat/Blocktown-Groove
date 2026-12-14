import { Color, DoubleSide, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { makeRng } from '../core/rng';
import { BUILDING_COLORS } from './palette';

const COUNT = 120;
const SECONDS = 10;
const m4 = new Matrix4();
const q = new Quaternion();
const v = new Vector3();
const s = new Vector3(1, 1, 1);
const axis = new Vector3(0.3, 1, 0.2).normalize();
const hidden = new Matrix4().makeScale(0, 0, 0);

/**
 * A calm celebration: paper squares drift down slowly over the plaza for ten seconds. One
 * instanced draw call; colours never change and nothing flashes (C8). The view does not move.
 */
export class Confetti {
  readonly mesh: InstancedMesh;
  private t = SECONDS;
  private readonly start: Float32Array = new Float32Array(COUNT * 4);
  private cx = 0;
  private cz = 0;

  constructor() {
    this.mesh = new InstancedMesh(new PlaneGeometry(0.09, 0.09), new MeshBasicMaterial({ side: DoubleSide, fog: false }), COUNT);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    const c = new Color();
    for (let i = 0; i < COUNT; i++) this.mesh.setColorAt(i, c.set(BUILDING_COLORS[i % BUILDING_COLORS.length] ?? '#ffffff'));
    this.mesh.visible = false;
  }

  get running(): boolean {
    return this.mesh.visible;
  }

  /** Starts a fall centred on (x, z). */
  burst(x: number, z: number): void {
    const rnd = makeRng(Math.floor(x * 31 + z * 17));
    this.cx = x;
    this.cz = z;
    for (let i = 0; i < COUNT; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 6;
      this.start[i * 4] = Math.cos(a) * r;
      this.start[i * 4 + 1] = 4 + rnd() * 4;
      this.start[i * 4 + 2] = Math.sin(a) * r;
      this.start[i * 4 + 3] = 0.5 + rnd() * 0.4;
    }
    this.t = 0;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    this.t += dt;
    if (this.t >= SECONDS) {
      this.mesh.visible = false;
      return;
    }
    for (let i = 0; i < COUNT; i++) {
      const sp = this.start[i * 4 + 3]!;
      const y = this.start[i * 4 + 1]! - sp * this.t;
      if (y < 0.02) {
        this.mesh.setMatrixAt(i, hidden);
        continue;
      }
      const sway = Math.sin(this.t * 1.5 + i) * 0.3;
      v.set(this.cx + this.start[i * 4]! + sway, y, this.cz + this.start[i * 4 + 2]!);
      q.setFromAxisAngle(axis, this.t * 2 + i);
      this.mesh.setMatrixAt(i, m4.compose(v, q, s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
