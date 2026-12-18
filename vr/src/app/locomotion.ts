import { Vector3 } from 'three';
import { MAP_H, MAP_W, TILE, worldToTile } from '../world/map';
import { boxBlocked } from '../world/walk';
import { emptyArc, traceArc, type ArcWorld } from '../xr/arc';
import type { Handedness } from '../xr/controllers';
import { TeleportView } from '../xr/teleportView';
import type { Core, Feature } from './core';
import { BODY_RADIUS } from './player';

/** Desktop walking speed and the most smooth VR walking may reach (C4). */
export const DESKTOP_SPEED = 3;
export const SMOOTH_SPEED = 2;
/** A stick counts as pushed past STICK_ON and released below STICK_OFF (C6). */
export const STICK_ON = 0.7;
export const STICK_OFF = 0.3;
const DEAD_ZONE = 0.15;

const rayO = new Vector3();
const rayD = new Vector3();
const move = { x: 0, y: 0 };
const arc = emptyArc();

/**
 * Every way the view moves, and only on the player's input (C1): desktop walking, smooth VR
 * walking with the vignette, snap turns and teleport with its fade.
 */
export class Locomotion implements Feature {
  readonly teleport = new TeleportView();
  /** How hard the player is walking smoothly this frame (0 to 1), for the vignette. */
  smoothAmount = 0;
  aimHand: Handedness | null = null;
  private teleportTarget: { x: number; z: number } | null = null;
  private readonly turnArmed: Record<Handedness, boolean> = { left: true, right: true };
  private readonly arcWorld: ArcWorld;

  constructor(private readonly core: Core, columnTop: (x: number, z: number) => number) {
    core.scene.add(this.teleport.group);
    this.arcWorld = {
      solidHeight: (x, z) => Math.max(core.obstacle(worldToTile(x), worldToTile(z)), columnTop(x, z)),
      canStand: (x, z) => x > TILE && z > TILE && x < (MAP_W - 1) * TILE && z < (MAP_H - 1) * TILE
        && !boxBlocked(core.blocked, x, z, BODY_RADIUS),
    };
  }

  get teleporting(): boolean {
    return this.teleportTarget !== null;
  }

  /** Cancels any teleport in progress and clears the fade, so the view is never left dark (C3). */
  reset(): void {
    this.teleportTarget = null;
    this.aimHand = null;
    this.teleport.hide();
    this.core.comfort.reset();
  }

  /** In VR the player can walk into a wall in their room; the view then dims (C16). */
  headInside(): boolean {
    return this.core.xr && this.core.modes.mode !== 'start' && this.core.blocked(this.core.head.x, this.core.head.z);
  }

  move(dt: number): void {
    if (this.core.xr) this.xrMove(dt);
    else this.desktopMove(dt);
  }

  private desktopMove(dt: number): void {
    const p = this.core.player;
    this.core.desktop.moveAxes(move);
    if (move.x === 0 && move.y === 0) return;
    const len = Math.hypot(move.x, move.y);
    const s = (DESKTOP_SPEED * dt) / len;
    const sin = Math.sin(p.yaw);
    const cos = Math.cos(p.yaw);
    p.walk((-sin * move.y + cos * move.x) * s, (-cos * move.y - sin * move.x) * s, this.core.blocked);
  }

  private xrMove(dt: number): void {
    const s = this.core.profile.settings;
    const main = s.hand;
    const off: Handedness = main === 'right' ? 'left' : 'right';
    const c = this.core.controllers.hands;
    // One-handed play (0.9.0): everything on the main hand's stick. Smooth walking then walks forward
    // and back on it, and turning stays in steps sideways; teleport is not aimed in that mode.
    const one = s.oneHand;
    this.snapTurn(main, c[main].stickX);
    if (s.move === 'teleport' && !one) this.snapTurn(off, c[off].stickX);
    if (s.move === 'smooth') {
      const walkHand = one ? main : off;
      const x = one ? 0 : c[walkHand].stickX;
      const y = c[walkHand].stickY;
      const mag = Math.min(1, Math.hypot(x, y));
      if (mag > DEAD_ZONE) {
        const yaw = this.core.player.headYaw();
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        const sp = (SMOOTH_SPEED * dt * mag) / Math.hypot(x, y);
        this.core.player.walk((sin * y + cos * x) * sp, (cos * y - sin * x) * sp, this.core.blocked);
        this.smoothAmount = mag;
      }
    }
    if (this.teleportTarget) return;
    // An aim whose hand changed between a controller and a tracked hand is called off: the player
    // did not finish it with the input that began it (review N10).
    if (this.aimHand && c[this.aimHand].isHand !== this.aimWasHand) {
      this.cancelAim();
      return;
    }
    // Experimental hand tracking: the other hand's pinch aims a teleport and letting go makes it; a
    // hand lost while aiming calls it off (no teleport is ever made from a lost hand).
    const aiming = this.aimHand ? c[this.aimHand] : null;
    if (aiming?.isHand || (aiming && !aiming.source)) {
      if (!aiming.source || !aiming.tracked || aiming.pinch.state.cancelled) this.cancelAim();
      else if (!aiming.pinch.state.down) this.releaseTeleport();
      return;
    }
    // Never the hand that points (with only the other hand tracked, it points and presses instead).
    if (!this.aimHand && c[off].isHand && c[off].pinch.state.pressed && s.move === 'teleport' && this.core.pointerHand() !== off) {
      this.aimHand = off;
      this.aimWasHand = c[off].isHand;
      return;
    }
    if (this.aimHand) {
      if (c[this.aimHand].stickY > -STICK_OFF) this.releaseTeleport();
    } else if (!(one && s.move === 'smooth') && pushedForward(c[main])) {
      this.aimHand = main;
      this.aimWasHand = c[main].isHand;
    } else if (s.move === 'teleport' && !one && pushedForward(c[off])) {
      this.aimHand = off;
      this.aimWasHand = c[off].isHand;
    }
  }

  private snapTurn(h: Handedness, x: number): void {
    if (Math.abs(x) < STICK_OFF) {
      this.turnArmed[h] = true;
      return;
    }
    if (!this.turnArmed[h] || Math.abs(x) < STICK_ON || this.aimHand === h) return;
    this.turnArmed[h] = false;
    const step = (this.core.profile.settings.turn * Math.PI) / 180;
    this.core.player.turnAroundHead(x > 0 ? -step : step);
  }

  /** Draws the arc while aiming; moves the player once the fade is fully dark (C3). */
  updateTeleport(): void {
    if (this.teleportTarget) {
      if (this.core.comfort.dark) {
        this.core.player.placeHeadAt(this.teleportTarget.x, this.teleportTarget.z);
        this.teleportTarget = null;
        this.core.comfort.fadeIn();
      }
      return;
    }
    const h = this.aimHand;
    if (!h || !this.core.xr || this.core.overlay || this.core.modes.mode !== 'play') {
      this.teleport.hide();
      return;
    }
    const ray = this.core.controllers.hands[h].ray;
    rayO.setFromMatrixPosition(ray.matrixWorld);
    rayD.set(0, 0, -1).transformDirection(ray.matrixWorld);
    traceArc(this.arcWorld, rayO.x, rayO.y, rayO.z, rayD.x, rayD.y, rayD.z, 0, this.teleport.points, arc);
    this.teleport.show(arc);
  }

  /** Stops aiming without a teleport (a tracked hand was lost while it aimed). */
  /** Whether the aim under way was begun by a tracked hand (else by a controller's stick). */
  private aimWasHand = false;

  private cancelAim(): void {
    this.aimHand = null;
    this.teleport.hide();
  }

  private releaseTeleport(): void {
    this.aimHand = null;
    this.teleport.hide();
    if (!arc.valid) return;
    this.teleportTarget = { x: arc.x, z: arc.z };
    this.core.comfort.fadeOut();
  }
}

function pushedForward(h: { stickX: number; stickY: number }): boolean {
  return h.stickY < -STICK_ON && Math.abs(h.stickX) < STICK_ON;
}
