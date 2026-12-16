import { Color, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, type BufferGeometry } from 'three';
import { GeometryBuilder } from '../render/geometry';
import type { CarState } from '../game/drive';
import { CAR } from '../game/drive';

/** Most parked cars a district has (Downtown: six, DIST[0].cars). */
export const MAX_CARS = 6;

const WHITE = '#ffffff';
/** The 2D car's window and tyre colours (drawCar, play.html line 2773); the body takes the car's colour. */
const GLASS = '#3a557f';
const TYRE = '#2a2a30';

/**
 * One parked car in its own axes (front towards -Z), white where the car's colour goes: the
 * instance colour tints it, and the dark glass and tyres stay dark.
 */
function carGeometry(): BufferGeometry {
  const g = new GeometryBuilder();
  const w = CAR.width / 2;
  const l = CAR.length / 2;
  g.box(-w, 0.25, -l, w, 0.8, l, WHITE);
  g.box(-w + 0.08, 0.8, -0.45, w - 0.08, 1.3, 0.75, GLASS);
  g.box(-w + 0.08, 1.3, -0.45, w - 0.08, 1.38, 0.75, WHITE);
  for (const x of [-w - 0.02, w - 0.22]) for (const z of [-l + 0.3, l - 0.75]) g.box(x, 0, z, x + 0.24, 0.5, z + 0.45, TYRE);
  return g.build();
}

/** Every parked car of the district on show in one draw call, each tinted with its 2D colour. */
export class ParkedCars {
  readonly mesh: InstancedMesh;
  private readonly tmp = new Object3D();
  private readonly hidden = new Matrix4().makeScale(0, 0, 0);
  private readonly tint = new Color();

  constructor() {
    this.mesh = new InstancedMesh(carGeometry(), new MeshBasicMaterial({ vertexColors: true }), MAX_CARS);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.name = 'parked-cars';
  }

  /** Shows these cars (their poses and colours); the one being driven, and any not standing now, are left out. */
  show(cars: readonly CarState[], colors: readonly string[], driven: number | null, standing: readonly boolean[]): void {
    const n = Math.min(cars.length, MAX_CARS);
    this.mesh.count = n;
    for (let i = 0; i < n; i++) {
      const c = cars[i]!;
      if (i === driven || !standing[i]) {
        this.mesh.setMatrixAt(i, this.hidden);
      } else {
        this.tmp.position.set(c.x, 0, c.z);
        this.tmp.rotation.set(0, c.yaw, 0);
        this.tmp.updateMatrix();
        this.mesh.setMatrixAt(i, this.tmp.matrix);
      }
      this.mesh.setColorAt(i, this.tint.set(colors[i % colors.length] ?? WHITE));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = n > 0;
  }

  hide(): void {
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
}

/**
 * The cockpit around a seated driver, in the driver's own axes with the eye at the origin and the
 * front towards -Z: a dashboard and bonnet below the view, a pillar at each side, the roof's front
 * edge above, and the door tops beside the player. It frames the view with things that move with
 * the player, a steady reference while the street goes by (the comfort frame of ROADMAP 0.6.0).
 * Everything is a plain box: no roll, no pitch, no bob.
 */
export function cockpitGeometry(): BufferGeometry {
  const g = new GeometryBuilder();
  const dash = '#262233';
  const trim = '#3b3550';
  const body = WHITE;
  // Bonnet and dashboard, below the line of sight (37 degrees down at the dash's edge). Everything
  // stays inside the car's outline (CAR.length by CAR.width round the seat), which is what stops for things.
  g.box(-0.72, -0.62, -1.28, 0.72, -0.52, -0.62, body);
  g.box(-0.7, -0.62, -0.78, 0.7, -0.44, -0.48, dash);
  // Steering wheel: a small flat square ring low in front of the chest; the dashboard card is to its right.
  g.box(-0.13, -0.56, -0.46, 0.13, -0.52, -0.42, trim);
  g.box(-0.13, -0.34, -0.46, 0.13, -0.3, -0.42, trim);
  g.box(-0.13, -0.56, -0.46, -0.09, -0.3, -0.42, trim);
  g.box(0.09, -0.56, -0.46, 0.13, -0.3, -0.42, trim);
  // Front pillars, 0.7 m to each side and 0.6 m ahead (about 49 degrees out).
  g.box(-0.74, -0.46, -0.66, -0.66, 0.38, -0.58, body, []);
  g.box(0.66, -0.46, -0.66, 0.74, 0.38, -0.58, body, []);
  // Roof: its front edge 0.36 m above the eye and 0.5 m ahead, and side rails back over the head.
  g.box(-0.74, 0.36, -0.66, 0.74, 0.44, -0.4, body, []);
  g.box(-0.74, 0.36, -0.4, -0.66, 0.44, 0.7, body, []);
  g.box(0.66, 0.36, -0.4, 0.74, 0.44, 0.7, body, []);
  // Door tops at elbow height and the doors below them, beside the player.
  g.box(-0.75, -0.36, -0.62, -0.65, -0.28, 0.7, trim);
  g.box(0.65, -0.36, -0.62, 0.75, -0.28, 0.7, trim);
  g.box(-0.75, -0.95, -0.62, -0.67, -0.36, 0.7, body);
  g.box(0.67, -0.95, -0.62, 0.75, -0.36, 0.7, body);
  // Rear pillars behind the shoulders.
  g.box(-0.74, -0.28, 0.62, -0.66, 0.38, 0.7, body, []);
  g.box(0.66, -0.28, 0.62, 0.74, 0.38, 0.7, body, []);
  return g.build();
}

/** The cockpit mesh; its material colour is the car's colour (the dark parts stay dark). */
export function buildCockpit(): Mesh {
  const m = new Mesh(cockpitGeometry(), new MeshBasicMaterial({ vertexColors: true }));
  m.name = 'cockpit';
  m.visible = false;
  return m;
}
