import {
  BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Line, LineBasicMaterial, Matrix4, Mesh,
  MeshBasicMaterial, Quaternion, SphereGeometry, Vector3,
  type WebGLRenderer,
} from 'three';
import { PinchMachine, palmTowardsEye } from './pinch';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';

export type Handedness = 'left' | 'right';

/** xr-standard gamepad button indices. */
export const Button = { Trigger: 0, Grip: 1, Stick: 3, A: 4, B: 5 } as const;
const BUTTONS = 6;

export interface Hand {
  handedness: Handedness;
  /** Target-ray space: where the controller (or the tracked hand) points. */
  ray: Group;
  /** Grip space: where the controller is held (for a tracked hand, the palm). */
  grip: Group;
  source: XRInputSource | null;
  /** A tracked hand (experimental hand tracking, 0.9.0) rather than a Touch controller. */
  isHand: boolean;
  /**
   * For a tracked hand: its joints were tracked this frame (a headset may keep the input source
   * while the hand is out of view; its joints then have no pose). A hand that is not tracked counts
   * as not there (connected() is false): it points, presses, carries and shows nothing.
   */
  tracked: boolean;
  /** Where the hand's things go while it is not there: a hidden group (see Controllers.rest). */
  readonly away: Group;
  /** The hand's joints (three.js XRHandSpace), while it is a tracked hand. */
  joints: Record<string, Group | undefined> | null;
  /** The pinch of a tracked hand (its trigger). */
  readonly pinch: PinchMachine;
  /** A tracked hand's palm is turned towards the eye (its wrist panel shows). */
  palmUp: boolean;
  pressed: boolean[];
  prev: boolean[];
  stickX: number;
  stickY: number;
  pointer: Line;
  cursor: Mesh;
}

const RAY_LENGTH = 6;

interface Slot {
  ray: Group;
  grip: Group;
  /**
   * A tracked hand's grip: three.js leaves its grip space alone for hands (only the joints move), so
   * this one follows the wrist joint, turned so that its up is out of the palm. What a hand holds and
   * the wrist panel hang on it as on a controller's grip.
   */
  palm: Group;
  hand: Group & { joints?: Record<string, Group | undefined> };
  source: XRInputSource | null;
}

const tA = new Vector3();
const tB = new Vector3();
const palmV = new Vector3();
const eyeV = new Vector3();
const qW = new Quaternion();
const palmM = new Matrix4();
const palmS = new Vector3();
/** Half a turn about the fingers' line: the wrist joint's up is the back of the hand, the palm group's up is out of the palm. */
const PALM_TURN = new Matrix4().makeRotationZ(Math.PI);

/**
 * Tracks both Touch controllers: poses, buttons with edge detection, thumbsticks and haptics. With
 * the experimental hand tracking switched on (0.9.0), a tracked hand stands in for a missing
 * controller: its pinch is the trigger, it points with its target ray, and its index tip touches.
 * With it off, a tracked hand is only noticed (`handsSeen`), never used.
 */
export class Controllers {
  readonly hands: Record<Handedness, Hand>;
  private readonly list: Hand[];
  private readonly slots: Slot[];
  /** Whether tracked hands may be used (the experimental setting). */
  useHands: () => boolean = () => false;
  /** A tracked hand is in view now (used or not). */
  handsSeen = false;

  constructor(renderer: WebGLRenderer, parent: Group) {
    this.slots = [0, 1].map((i) => {
      const ray = renderer.xr.getController(i);
      const palm = new Group();
      palm.name = 'palm';
      palm.visible = false;
      const slot: Slot = { ray, grip: renderer.xr.getControllerGrip(i), palm, hand: renderer.xr.getHand(i) as Slot['hand'], source: null };
      ray.addEventListener('connected', (e) => {
        slot.source = e.data;
      });
      ray.addEventListener('disconnected', () => {
        slot.source = null;
      });
      return slot;
    });
    const make = (h: Handedness): Hand => ({
      handedness: h, ray: new Group(), grip: this.rest[h], source: null, isHand: false, tracked: false, away: this.rest[h], joints: null, pinch: new PinchMachine(), palmUp: false,
      pressed: new Array<boolean>(BUTTONS).fill(false), prev: new Array<boolean>(BUTTONS).fill(false),
      stickX: 0, stickY: 0, pointer: makePointer(), cursor: makeCursor(),
    });
    this.hands = { left: make('left'), right: make('right') };
    this.list = [this.hands.left, this.hands.right];
    for (const s of this.slots) parent.add(s.ray, s.grip, s.hand, s.palm);
    this.parent = parent;
    parent.add(this.rest.left, this.rest.right, this.dots);
  }

  private readonly parent: Group;
  /**
   * A place at each side of the player, a little below and in front of the hip (in the rig, turned
   * with the head): a hand that is not there (no controller, or a tracked hand out of view) has this
   * as its grip, so a carried box or key rests at the player's side instead of hanging where the
   * hand was last seen. The wrist panel is hidden while its hand is not there (Huds).
   */
  readonly rest: Record<Handedness, Group> = { left: restGroup('left'), right: restGroup('right') };
  /** Tracked hands, drawn cheaply: a small ball on the wrist and on each fingertip, the index tip larger and orange (the touch point). One draw. */
  readonly dots = makeDots();

  /** Picks, for each hand, its controller or (with hand tracking on) its tracked hand. */
  private assign(): void {
    // Every XR frame: plain loops, no closures or arrays (review N9).
    const useHands = this.useHands();
    let seen = false;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]!;
      if (s.source?.hand) seen = true;
      // Every palm is hidden unless its slot is a hand in use and tracked now (never a stale one).
      s.palm.visible = false;
    }
    this.handsSeen = seen;
    for (let k = 0; k < this.list.length; k++) {
      const h = this.list[k]!;
      let ctrl: Slot | undefined;
      let tracked: Slot | undefined;
      for (let i = 0; i < this.slots.length; i++) {
        const s = this.slots[i]!;
        const src = s.source;
        if (!src || src.handedness !== h.handedness) continue;
        if (!src.hand && src.gamepad) ctrl ??= s;
        else if (src.hand && useHands) tracked ??= s;
      }
      const slot = ctrl ?? tracked;
      const src = slot?.source ?? null;
      if (src !== h.source) {
        if (h.source) this.clear(h);
        h.source = src;
        if (slot) {
          h.ray = slot.ray;
          h.grip = ctrl ? slot.grip : slot.palm;
          h.ray.add(h.pointer, h.cursor);
          if (ctrl && !slot.grip.getObjectByName('controller-model')) slot.grip.add(makeControllerModel(h.handedness));
        }
      }
      h.isHand = !!slot && !ctrl;
      h.joints = h.isHand && slot ? (slot.hand.joints ?? null) : null;
      h.tracked = h.isHand && handTracked(h.joints);
      if (slot && h.isHand) this.followWrist(slot);
      // A hand that is not there holds nothing: its grip is the place at the player's side.
      if (!slot || (h.isHand && !h.tracked)) h.grip = h.away;
      else if (h.isHand && h.grip !== slot.palm) h.grip = slot.palm;
    }
  }

  /** Puts a tracked hand's palm group on its wrist joint, up out of the palm (hidden while the wrist is not tracked). */
  private followWrist(slot: Slot): void {
    const wrist = slot.hand.joints?.['wrist'];
    slot.palm.visible = !!wrist?.visible;
    if (!wrist?.visible) return;
    // The joints sit in the hand group, which sits where the palm group does (both in the rig).
    slot.hand.updateMatrix();
    palmM.multiplyMatrices(slot.hand.matrix, wrist.matrix).multiply(PALM_TURN);
    palmM.decompose(slot.palm.position, slot.palm.quaternion, palmS);
    slot.palm.updateMatrix();
  }

  private clear(h: Hand): void {
    h.pressed.fill(false);
    h.prev.fill(false);
    h.stickX = h.stickY = 0;
    h.pinch.reset();
    h.palmUp = false;
    h.grip = h.away;
    h.tracked = false;
  }

  /**
   * Reads the gamepads (and tracked hands). Call once per XR frame; `eye` is the eye in world space
   * and `yaw` the head's turn (world), which place the resting spots at the player's sides.
   */
  update(dt = 1 / 72, eye: Vector3 | null = null, yaw = 0): void {
    this.assign();
    if (eye) this.placeRest(eye, yaw);
    for (const h of this.list) {
      if (h.isHand) {
        this.readHand(h, dt, eye);
        continue;
      }
      const gp = h.source?.gamepad;
      for (let i = 0; i < BUTTONS; i++) {
        h.prev[i] = h.pressed[i] ?? false;
        h.pressed[i] = !!gp?.buttons[i]?.pressed;
      }
      // Quest reports the thumbstick on axes 2 and 3; some runtimes use 0 and 1.
      const ax = gp?.axes ?? [];
      const useHigh = ax.length >= 4;
      h.stickX = (useHigh ? ax[2] : ax[0]) ?? 0;
      h.stickY = (useHigh ? ax[3] : ax[1]) ?? 0;
    }
    this.drawHands();
  }

  /** A tracked hand: its pinch is the trigger (and nothing else is pressed), the palm says if it faces the eye. */
  private readHand(h: Hand, dt: number, eye: Vector3 | null): void {
    const thumb = h.joints?.['thumb-tip'];
    const index = h.joints?.['index-finger-tip'];
    const wrist = h.joints?.['wrist'];
    const seen = h.tracked && !!thumb?.visible && !!index?.visible;
    const d = seen ? thumb!.getWorldPosition(tA).distanceTo(index!.getWorldPosition(tB)) : null;
    const p = h.pinch.update(d, dt);
    for (let i = 0; i < BUTTONS; i++) {
      h.prev[i] = h.pressed[i] ?? false;
      h.pressed[i] = i === Button.Trigger ? p.down : false;
    }
    h.stickX = h.stickY = 0;
    h.palmUp = false;
    if (h.tracked && wrist?.visible && eye) {
      wrist.getWorldQuaternion(qW);
      palmV.set(0, -1, 0).applyQuaternion(qW);
      eyeV.copy(eye).sub(wrist.getWorldPosition(tA));
      h.palmUp = palmTowardsEye(palmV, eyeV);
    }
  }

  /** Keeps each resting spot at its side of the player (in the rig, turned with the head). */
  private placeRest(eye: Vector3, yaw: number): void {
    const local = this.parent.worldToLocal(tA.copy(eye));
    const y = yaw - this.parent.rotation.y;
    for (const h of this.list) {
      const side = h.handedness === 'right' ? 1 : -1;
      const r = this.rest[h.handedness];
      // 0.25 m to the side, 0.1 m ahead, 0.6 m below the eye.
      r.position.set(local.x + Math.cos(y) * 0.25 * side - Math.sin(y) * 0.1, local.y - 0.6, local.z - Math.sin(y) * 0.25 * side - Math.cos(y) * 0.1);
      r.rotation.set(0, y, 0);
    }
  }

  /** Draws the tracked hands' dots (hidden for a hand that is not a tracked hand in use now). */
  drawHands(): void {
    const m = this.dots;
    let any = false;
    for (let k = 0; k < 2; k++) {
      const h = this.list[k]!;
      const on = h.isHand && h.tracked && !!h.joints;
      any ||= on;
      for (let j = 0; j < DOT_JOINTS.length; j++) {
        const i = k * DOT_JOINTS.length + j;
        const joint = on ? h.joints![DOT_JOINTS[j]!] : undefined;
        if (!joint?.visible) {
          m.setMatrixAt(i, dotHidden);
          continue;
        }
        const r = j === 1 ? DOT_INDEX_R : DOT_R;
        // The joints sit in their hand group, in the rig like the dots.
        const handGroup = joint.parent;
        dotM.copy(joint.matrix);
        if (handGroup && handGroup !== this.parent) dotM.premultiply(handGroup.matrix);
        tB.setFromMatrixPosition(dotM);
        m.setMatrixAt(i, dotM.makeScale(r, r, r).setPosition(tB));
      }
    }
    m.instanceMatrix.needsUpdate = true;
    m.visible = any;
  }

  /**
   * Where a hand touches things (pads, the die, the GO plate): a controller's tip, a little in front
   * of the grip, or a tracked hand's index fingertip. Null when that hand is not there.
   */
  /** A tracked hand's wrist in the world, or null when that hand is not a tracked hand in view. */
  wrist(h: Handedness, out: Vector3): Vector3 | null {
    const hand = this.hands[h];
    const w = hand.joints?.['wrist'];
    return hand.isHand && hand.tracked && w?.visible ? w.getWorldPosition(out) : null;
  }

  tip(h: Handedness, out: Vector3, offset = 0.06): Vector3 | null {
    const hand = this.hands[h];
    if (!hand.source) return null;
    if (hand.isHand) {
      const index = hand.joints?.['index-finger-tip'];
      return hand.tracked && index?.visible ? index.getWorldPosition(out) : null;
    }
    return out.set(0, 0, -offset).applyMatrix4(hand.grip.matrixWorld);
  }

  /** The hand to point with: the main hand if its controller is there, else whichever is. */
  pointerHand(main: Handedness): Handedness | null {
    if (this.connected(main)) return main;
    const other: Handedness = main === 'right' ? 'left' : 'right';
    return this.connected(other) ? other : null;
  }

  /** A controller is there, or a tracked hand in use is tracked now. */
  connected(h: Handedness): boolean {
    const x = this.hands[h];
    return x.source !== null && (!x.isHand || x.tracked);
  }

  /** Is any hand a tracked hand now (hand tracking in use)? */
  get usingHands(): boolean {
    return this.hands.left.isHand || this.hands.right.isHand;
  }

  justPressed(h: Handedness, b: number): boolean {
    const hand = this.hands[h];
    return !!hand.pressed[b] && !hand.prev[b];
  }

  /** Short haptic pulse where the browser supports it. */
  pulse(h: Handedness, intensity: number, ms: number): void {
    if (this.hands[h].isHand) return;
    const gp = this.hands[h].source?.gamepad;
    // WebXR typings lack hapticActuators on Gamepad; Quest Browser provides it.
    const act = (gp as (Gamepad & { hapticActuators?: { pulse?: (v: number, d: number) => Promise<boolean> }[] }) | undefined)?.hapticActuators?.[0];
    if (act?.pulse) void act.pulse(intensity, ms).catch(() => undefined);
  }

  /** Shows the pointer ray on one hand only, with its length set to what it hits. */
  showPointer(h: Handedness | null, length: number): void {
    for (const hand of this.list) {
      const on = hand.handedness === h && this.connected(hand.handedness);
      hand.pointer.visible = on;
      hand.cursor.visible = on && length < RAY_LENGTH;
      if (on) {
        hand.pointer.scale.z = Math.max(0.05, Math.min(length, RAY_LENGTH));
        hand.cursor.position.z = -length;
      }
    }
  }
}

/** The joints a tracked hand needs this frame to count as tracked: the wrist and the thumb and index tips. */
export function handTracked(joints: Record<string, { visible: boolean } | undefined> | null): boolean {
  return !!joints && !!joints['wrist']?.visible && !!joints['thumb-tip']?.visible && !!joints['index-finger-tip']?.visible;
}

function restGroup(h: Handedness): Group {
  const g = new Group();
  g.name = `rest-${h}`;
  return g;
}

/** The joints drawn for a tracked hand (the index tip, the touch point, is the second). */
export const DOT_JOINTS = ['wrist', 'index-finger-tip', 'thumb-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'] as const;
const DOT_R = 0.009;
const DOT_INDEX_R = 0.013;
const DOT_COLOR = new Color('#f2e6d8');
const DOT_TOUCH = new Color('#f7931a');

function makeDots(): InstancedMesh {
  const m = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ color: '#ffffff', fog: false }), DOT_JOINTS.length * 2);
  m.name = 'hand-dots';
  m.instanceMatrix.setUsage(DynamicDrawUsage);
  m.frustumCulled = false;
  m.visible = false;
  for (let i = 0; i < m.count; i++) {
    m.setMatrixAt(i, dotHidden);
    m.setColorAt(i, i % DOT_JOINTS.length === 1 ? DOT_TOUCH : DOT_COLOR);
  }
  return m;
}
const dotHidden = new Matrix4().makeScale(0, 0, 0);
const dotM = new Matrix4();

function makePointer(): Line {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3));
  const l = new Line(g, new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, fog: false }));
  l.name = 'pointer';
  l.visible = false;
  return l;
}

function makeCursor(): Mesh {
  const m = new Mesh(new SphereGeometry(0.012, 8, 6), new MeshBasicMaterial({ color: '#ffffff', fog: false }));
  m.visible = false;
  return m;
}

function makeControllerModel(h: Handedness): Group {
  const g = new GeometryBuilder();
  g.box(-0.018, -0.03, -0.02, 0.018, 0.0, 0.07, '#2b2d38', []);
  g.box(-0.03, 0.0, -0.05, 0.03, 0.02, 0.0, h === 'left' ? '#4dabf7' : '#ff6fb5', []);
  const group = new Group();
  group.name = 'controller-model';
  group.add(new Mesh(g.build(), blockyMaterial));
  return group;
}
