import { Group, PerspectiveCamera, Vector3 } from 'three';
import type { BlockedFn } from '../world/walk';
import { moveWithCollision } from '../world/walk';
import type { Posture } from '../save/schema';

export const EYE_HEIGHT = 1.6;
/** In seated VR the world is lowered so a seated player sees it from about standing height. */
export const SEATED_OFFSET = 0.45;
export const BODY_RADIUS = 0.25;
/** Camera near plane. The teleport fade sphere (0.15 m) and the vignette (0.2 m) sit just beyond it. */
export const NEAR_PLANE = 0.1;

const head = new Vector3();
const step = { x: 0, z: 0 };

/**
 * The player rig: a group on the ground that holds the camera (and, in VR, the controllers).
 * Moving or turning the rig is the only way the view changes, and only on player input.
 */
export class Player {
  readonly rig = new Group();
  readonly camera: PerspectiveCamera;
  /** Desktop look angles (radians). In VR the headset sets the camera instead. */
  yaw = 0;
  pitch = 0;
  private xr = false;
  /** How much a seated player is lifted (the seated-lift setting, 0.9.0: 0.3, 0.45 or 0.6 m). */
  seatLift = SEATED_OFFSET;

  constructor(aspect: number) {
    this.camera = new PerspectiveCamera(70, aspect, NEAR_PLANE, 500);
    this.rig.add(this.camera);
    this.rig.name = 'rig';
  }

  setXr(on: boolean, posture: Posture): void {
    this.xr = on;
    this.applyPosture(posture);
    if (!on) {
      this.camera.position.set(0, EYE_HEIGHT, 0);
      this.camera.fov = 70;
      this.camera.updateProjectionMatrix();
    }
  }

  applyPosture(p: Posture): void {
    this.rig.position.y = this.xr && p === 'seated' ? this.seatLift : 0;
  }

  /** Updates the desktop camera from yaw and pitch. */
  applyDesktopLook(): void {
    this.rig.rotation.y = this.yaw;
    this.camera.rotation.set(this.pitch, 0, 0, 'YXZ');
    this.camera.position.set(0, EYE_HEIGHT, 0);
  }

  /** Head position in world space (valid after the XR camera has been updated this frame). */
  headPosition(out: Vector3): Vector3 {
    this.rig.updateMatrixWorld();
    if (!this.xr) return out.set(this.rig.position.x, this.rig.position.y + EYE_HEIGHT, this.rig.position.z);
    return out.setFromMatrixPosition(this.camera.matrixWorld);
  }

  /** Horizontal facing of the head, in radians (0 looks towards -Z). */
  headYaw(): number {
    if (!this.xr) return this.yaw;
    const e = this.camera.matrixWorld.elements;
    // The camera's local Z axis (column 2), projected onto the ground, gives the facing.
    return Math.atan2(e[8] ?? 0, e[10] ?? 1);
  }

  /** Moves the rig so the head ends up over (x, z). */
  placeHeadAt(x: number, z: number): void {
    this.headPosition(head);
    this.rig.position.x += x - head.x;
    this.rig.position.z += z - head.z;
  }

  /** Turns the player around their head, so the view pivots in place. */
  turnAroundHead(angle: number): void {
    this.headPosition(head);
    const dx = this.rig.position.x - head.x;
    const dz = this.rig.position.z - head.z;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.rig.position.x = head.x + dx * c + dz * s;
    this.rig.position.z = head.z - dx * s + dz * c;
    this.rig.rotation.y += angle;
    this.yaw = this.rig.rotation.y;
  }

  /**
   * In a car (experimental driving): the rig turns to `rigYaw` (about the vertical axis only, C7)
   * and moves so that the seat, a point given in the rig's own axes, ends over (x, z).
   */
  seatAt(x: number, z: number, rigYaw: number, seatX: number, seatZ: number): void {
    const c = Math.cos(rigYaw);
    const s = Math.sin(rigYaw);
    this.rig.rotation.y = rigYaw;
    this.yaw = rigYaw;
    this.rig.position.x = x - (seatX * c + seatZ * s);
    this.rig.position.z = z - (-seatX * s + seatZ * c);
  }

  /** Walks the head by (dx, dz) with collision; the rig follows. */
  walk(dx: number, dz: number, blocked: BlockedFn): void {
    this.headPosition(head);
    step.x = head.x;
    step.z = head.z;
    moveWithCollision(step, dx, dz, BODY_RADIUS, blocked);
    this.rig.position.x += step.x - head.x;
    this.rig.position.z += step.z - head.z;
  }
}
