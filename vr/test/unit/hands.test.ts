/**
 * Tracked hands in the controllers (0.9.0 review H2, M7, M8): with a stand-in for the WebXR
 * renderer and recorded joint data, a hand that goes away (its input source removed, the setting
 * switched off, or the source kept while the hand is out of view and its joints have no pose)
 * leaves nothing behind: its palm group is hidden, its grip is the resting spot at the player's
 * side, it is not "connected", and its dots are hidden. A hand seen again with its fingers still
 * closed never presses until they open.
 */
import { describe, expect, it } from 'vitest';
import { Group, Matrix4, Vector3 } from 'three';
import { Controllers, DOT_JOINTS, handTracked } from '../../src/xr/controllers';
import { PINCH_OFF } from '../../src/xr/pinch';

const JOINTS = ['wrist', 'thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'];

type HandGroup = Group & { joints: Record<string, Group> };

function rig() {
  const rays = [new Group(), new Group()];
  const grips = [new Group(), new Group()];
  const hands = [0, 1].map(() => {
    const g = new Group() as HandGroup;
    g.joints = {};
    for (const j of JOINTS) {
      const o = new Group();
      o.visible = false;
      g.joints[j] = o;
      g.add(o);
    }
    return g;
  });
  const renderer = { xr: { getController: (i: number) => rays[i], getControllerGrip: (i: number) => grips[i], getHand: (i: number) => hands[i] } };
  const parent = new Group();
  const c = new Controllers(renderer as never, parent);
  return { c, rays, grips, hands, parent };
}

/**
 * A recorded left hand (rounded from the emulator's poses, metres in the rig): the wrist, and the
 * thumb and index tips `gap` apart; null means the hand is out of view this frame (no joint poses).
 */
function pose(hand: HandGroup, gap: number | null): void {
  for (const j of JOINTS) hand.joints[j]!.visible = gap !== null;
  if (gap === null) return;
  const set = (j: string, x: number, y: number, z: number) => {
    const o = hand.joints[j]!;
    o.position.set(x, y, z);
    o.updateMatrix();
  };
  set('wrist', -0.2, 1.1, -0.25);
  set('thumb-tip', -0.17, 1.13, -0.38);
  set('index-finger-tip', -0.17 + gap, 1.13, -0.38);
  set('middle-finger-tip', -0.19, 1.12, -0.42);
  set('ring-finger-tip', -0.21, 1.11, -0.41);
  set('pinky-finger-tip', -0.23, 1.1, -0.39);
  hand.updateMatrixWorld(true);
}

const leftHand = { handedness: 'left', hand: {}, gamepad: undefined } as unknown as XRInputSource;
const eye = new Vector3(0, 1.5, 0);

function connect(ray: Group, data: XRInputSource): void {
  (ray as unknown as { dispatchEvent(e: object): void }).dispatchEvent({ type: 'connected', data });
}
function disconnect(ray: Group): void {
  (ray as unknown as { dispatchEvent(e: object): void }).dispatchEvent({ type: 'disconnected' });
}

/** A rig with the left hand tracked and in use (open fingers), after a few frames. */
function tracking() {
  const r = rig();
  let on = true;
  r.c.useHands = () => on;
  connect(r.rays[0]!, leftHand);
  pose(r.hands[0]!, 0.06);
  for (let i = 0; i < 3; i++) r.c.update(1 / 72, eye, 0);
  return { ...r, off: () => { on = false; } };
}

const palms = (parent: Group) => parent.children.filter((o) => o.name === 'palm');

describe('a tracked hand in use', () => {
  it('has its palm group shown on the wrist, counts as there, and draws its dots (one draw for both hands)', () => {
    const { c, parent } = tracking();
    const h = c.hands.left;
    expect(h.isHand && h.tracked).toBe(true);
    expect(c.connected('left')).toBe(true);
    expect(h.grip.name).toBe('palm');
    expect(h.grip.visible).toBe(true);
    expect(h.grip.position.distanceTo(new Vector3(-0.2, 1.1, -0.25))).toBeLessThan(1e-6);
    expect(palms(parent).filter((p) => p.visible)).toHaveLength(1);
    expect(c.dots.visible).toBe(true);
    expect(c.dots.count).toBe(DOT_JOINTS.length * 2);
    // The index tip is the touch point: a larger dot, at the joint.
    const m = new Matrix4();
    c.dots.getMatrixAt(1, m);
    const p = new Vector3().setFromMatrixPosition(m);
    expect(p.distanceTo(new Vector3(-0.11, 1.13, -0.38))).toBeLessThan(1e-6);
    // The right hand is not there: its dots are hidden (scale 0).
    c.dots.getMatrixAt(DOT_JOINTS.length + 1, m);
    expect(new Vector3().setFromMatrixScale(m).length()).toBe(0);
  });
});

describe('a tracked hand that goes away leaves nothing behind', () => {
  const gone = (name: string, make: (r: ReturnType<typeof tracking>) => void) => {
    it(name, () => {
      const r = tracking();
      const before = r.c.hands.left.grip;
      expect(before.visible).toBe(true);
      make(r);
      r.c.update(1 / 72, eye, 0);
      const h = r.c.hands.left;
      expect(r.c.connected('left')).toBe(false);
      expect(palms(r.parent).every((p) => !p.visible)).toBe(true);
      expect(h.grip).toBe(r.c.rest.left);
      // The resting spot is at the player's left side, below the eye (a box carried there rests there).
      expect(h.grip.position.x).toBeLessThan(-0.1);
      expect(h.grip.position.y).toBeLessThan(eye.y - 0.3);
      expect(r.c.dots.visible).toBe(false);
      expect(r.c.tip('left', new Vector3())).toBeNull();
      expect(r.c.pointerHand('left')).toBeNull();
    });
  };
  gone('its input source removed', (r) => disconnect(r.rays[0]!));
  gone('the setting switched off', (r) => r.off());
  gone('the source kept but the hand out of view (no joint poses this frame)', (r) => pose(r.hands[0]!, null));
});

describe('the resting spots follow the head the same frame (review N7)', () => {
  it('with the head turned a quarter turn left, the left spot is at the new left side and a little ahead', () => {
    const { c } = rig();
    c.update(1 / 72, new Vector3(1, 1.5, 2), Math.PI / 2);
    // Facing -x: left is +z, ahead is -x.
    const l = c.rest.left.position;
    expect(l.x).toBeCloseTo(1 - 0.1, 6);
    expect(l.z).toBeCloseTo(2 + 0.25, 6);
    expect(l.y).toBeCloseTo(1.5 - 0.6, 6);
    const r = c.rest.right.position;
    expect(r.z).toBeCloseTo(2 - 0.25, 6);
  });
});

describe('tracking state from joints, and the pinch after tracking comes back', () => {
  it('a hand counts as tracked only with its wrist, thumb tip and index tip all posed this frame', () => {
    const j = (w: boolean, t: boolean, i: boolean) => ({ wrist: { visible: w }, 'thumb-tip': { visible: t }, 'index-finger-tip': { visible: i } });
    expect(handTracked(j(true, true, true))).toBe(true);
    expect(handTracked(j(false, true, true))).toBe(false);
    expect(handTracked(j(true, false, true))).toBe(false);
    expect(handTracked(j(true, true, false))).toBe(false);
    expect(handTracked(null)).toBe(false);
  });

  it('lost mid-pinch and seen again with the fingers still closed: no second press until they open (review L3)', () => {
    const { c, hands } = tracking();
    const h = c.hands.left;
    const presses: number[] = [];
    // Recorded gaps: open, closing, held, lost for 10 frames, back still closed, then open and close again.
    const take: (number | null)[] = [0.06, 0.03, 0.012, 0.01, 0.01, 0.01, 0.01, null, null, null, null, null, null, null, null, null, null,
      0.011, 0.01, 0.01, 0.012, 0.01, 0.01, 0.01, 0.03, PINCH_OFF + 0.01, 0.06, 0.012, 0.01, 0.01, 0.01, 0.01];
    take.forEach((g, i) => {
      pose(hands[0]!, g);
      c.update(1 / 72, eye, 0);
      if (h.pinch.state.pressed) presses.push(i);
    });
    expect(presses).toHaveLength(2);
    expect(presses[0]).toBeLessThan(7);
    expect(presses[1]).toBeGreaterThan(26);
  });
});
