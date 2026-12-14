import {
  BufferGeometry, Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, SphereGeometry,
  type WebGLRenderer,
} from 'three';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';

export type Handedness = 'left' | 'right';

/** xr-standard gamepad button indices. */
export const Button = { Trigger: 0, Grip: 1, Stick: 3, A: 4, B: 5 } as const;
const BUTTONS = 6;

export interface Hand {
  handedness: Handedness;
  /** Target-ray space: where the controller points. */
  ray: Group;
  /** Grip space: where the controller is held. */
  grip: Group;
  source: XRInputSource | null;
  pressed: boolean[];
  prev: boolean[];
  stickX: number;
  stickY: number;
  pointer: Line;
  cursor: Mesh;
}

const RAY_LENGTH = 6;

/** Tracks both Touch controllers: poses, buttons with edge detection, thumbsticks and haptics. */
export class Controllers {
  readonly hands: Record<Handedness, Hand>;
  private readonly list: Hand[];

  constructor(renderer: WebGLRenderer, parent: Group) {
    const slots = [0, 1].map((i) => ({ ray: renderer.xr.getController(i), grip: renderer.xr.getControllerGrip(i) }));
    const make = (h: Handedness): Hand => ({
      handedness: h, ray: new Group(), grip: new Group(), source: null,
      pressed: new Array<boolean>(BUTTONS).fill(false), prev: new Array<boolean>(BUTTONS).fill(false),
      stickX: 0, stickY: 0, pointer: makePointer(), cursor: makeCursor(),
    });
    this.hands = { left: make('left'), right: make('right') };
    this.list = [this.hands.left, this.hands.right];
    for (const s of slots) {
      parent.add(s.ray, s.grip);
      s.ray.addEventListener('connected', (e) => this.attach(e.data, s.ray, s.grip));
      s.ray.addEventListener('disconnected', (e) => this.detach(e.data));
    }
  }

  private attach(source: XRInputSource, ray: Group, grip: Group): void {
    // Tracked hands (hand tracking) have no gamepad: they cannot press buttons, so they are not controllers here.
    if ((source.handedness !== 'left' && source.handedness !== 'right') || !source.gamepad) return;
    const h = this.hands[source.handedness];
    h.source = source;
    h.ray = ray;
    h.grip = grip;
    if (!grip.getObjectByName('controller-model')) grip.add(makeControllerModel(source.handedness));
    ray.add(h.pointer, h.cursor);
  }

  private detach(source: XRInputSource): void {
    for (const h of this.list) {
      if (h.source !== source) continue;
      h.source = null;
      h.pressed.fill(false);
      h.prev.fill(false);
      h.stickX = h.stickY = 0;
    }
  }

  /** Reads the gamepads. Call once per XR frame. */
  update(): void {
    for (const h of this.list) {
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
  }

  /** The hand to point with: the main hand if its controller is there, else whichever is. */
  pointerHand(main: Handedness): Handedness | null {
    if (this.connected(main)) return main;
    const other: Handedness = main === 'right' ? 'left' : 'right';
    return this.connected(other) ? other : null;
  }

  connected(h: Handedness): boolean {
    return this.hands[h].source !== null;
  }

  justPressed(h: Handedness, b: number): boolean {
    const hand = this.hands[h];
    return !!hand.pressed[b] && !hand.prev[b];
  }

  /** Short haptic pulse where the browser supports it. */
  pulse(h: Handedness, intensity: number, ms: number): void {
    const gp = this.hands[h].source?.gamepad;
    // WebXR typings lack hapticActuators on Gamepad; Quest Browser provides it.
    const act = (gp as (Gamepad & { hapticActuators?: { pulse?: (v: number, d: number) => Promise<boolean> }[] }) | undefined)?.hapticActuators?.[0];
    if (act?.pulse) void act.pulse(intensity, ms).catch(() => undefined);
  }

  /** Shows the pointer ray on one hand only, with its length set to what it hits. */
  showPointer(h: Handedness | null, length: number): void {
    for (const hand of this.list) {
      const on = hand.handedness === h && hand.source !== null;
      hand.pointer.visible = on;
      hand.cursor.visible = on && length < RAY_LENGTH;
      if (on) {
        hand.pointer.scale.z = Math.max(0.05, Math.min(length, RAY_LENGTH));
        hand.cursor.position.z = -length;
      }
    }
  }
}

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
