/**
 * The events of districts two to ten, on foot: Lifeguard Lulu's shell hunt (Sunset Shore),
 * Keeper Kai's lantern run (Frosty Harbour), Miner Mila's payment rush (Lightning Hills), Sparky
 * Sue's sign rush (Neon Night), Relay Rae's block relay (Cloud Harbour), Rally Rosa's flag rally
 * (Desert Circuit, on foot here as everywhere), Confirm Cora's six confirmations (Volcano Valley),
 * Diver Dara's backup dive (Coral Deep) and Tally Tess's block fill (Star Station). Numbered things
 * (beacons, backup words, fees) carry their number on a small card; in an ordered event only the
 * next one has a beam.
 * The rules are in game/hunt.ts. Each thing to collect stands still where the 2D game puts it,
 * with a faint beam above it so it can be found from afar; walking past it collects it (a shell
 * or a payment goes, a lantern lights up). There is no alarm and no countdown sound: the time is
 * generous (HUNT_TIME_FACTOR times the 2D time), the goal line counts what is left, and running
 * out of time just ends the run with the 2D message. It is an activity ('hunt'): no battle,
 * delivery, place, lesson or travel meanwhile.
 */
import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, BoxGeometry, CylinderGeometry } from 'three';
import { makeRng, type Rng } from '../core/rng';
import { HUNTS, applyHuntWin, collected, nextInOrder, startHunt, stepHunt, type HuntKind, type HuntRun, type HuntSpec } from '../game/hunt';
import { Panel } from '../ui/panel';
import { paintLabel } from './worldPanels';
import type { StringKey } from '../i18n/strings';
import type { Character, Talk } from './cast';
import type { Core, Feature } from './core';
import { MAP_W, TILE } from '../world/map';
import { CELL } from '../world/blocks';

interface Look {
  y: number;
  size: readonly [number, number, number];
  color: string;
  done: string;
  /** Stays where it is once reached (lit or checked) instead of going. */
  stays: boolean;
  /** Stands on a post. */
  post: boolean;
}

/** How each event's things look. Nothing flashes: a reached sign or beacon simply stays lit. */
const LOOKS: Readonly<Record<HuntKind, Look>> = {
  shells: { y: 0.15, size: [0.4, 0.15, 0.35], color: '#ff8fab', done: '#ff8fab', stays: false, post: false },
  lanterns: { y: 1.6, size: [0.3, 0.45, 0.3], color: '#3a3d4d', done: '#ffd43b', stays: true, post: true },
  payments: { y: 0.9, size: [0.35, 0.35, 0.35], color: '#f7931a', done: '#f7931a', stays: false, post: false },
  signs: { y: 1.7, size: [0.8, 0.4, 0.12], color: '#2a2540', done: '#ff4dd2', stays: true, post: true },
  nodes: { y: 0.45, size: [0.5, 0.9, 0.5], color: '#5c6078', done: '#51cf66', stays: true, post: false },
  flags: { y: 1.6, size: [0.55, 0.35, 0.05], color: '#e4572e', done: '#e4572e', stays: false, post: true },
  beacons: { y: 1.6, size: [0.35, 0.35, 0.35], color: '#5c4a4a', done: '#ff7a00', stays: true, post: true },
  words: { y: 1.0, size: [0.5, 0.35, 0.08], color: '#f2e6c8', done: '#f2e6c8', stays: false, post: false },
  fees: { y: 0.9, size: [0.35, 0.35, 0.35], color: '#f7931a', done: '#f7931a', stays: false, post: false },
};
/** What each event's host says (VR's own lines). */
const TALK: Readonly<Record<number, StringKey>> = {
  1: 'luluTalk', 2: 'kaiTalk', 3: 'milaTalk', 4: 'sueTalk', 5: 'raeTalk', 6: 'rosaTalk', 7: 'coraTalk', 8: 'daraTalk', 9: 'tessTalk',
};
const MAX = 12;
/** Number cards: big enough to read from about ten metres; they turn towards the player at this rate (per second, eased). */
const CARD_W = 0.5;
const CARD_H = 0.36;
const CARD_TURN = 4;
/** Radians per second at most (about 115 degrees). */
const CARD_MAX_SPIN = 2;
const BEAM_H = 4;

/**
 * Number cards hang with their bottom edge at CARD_BOTTOM, above the head of a tall adult, so no
 * card is ever in the walking volume or crosses the eyes. Their 0.18 m numbers are about 1.3
 * degrees tall from 8 m away.
 */
const CARD_BOTTOM = 2.05;
/** Where a card's centre hangs (the same for every event). */
function cardY(): number {
  return CARD_BOTTOM + CARD_H / 2;
}
/** Within FREEZE_IN metres (horizontally) a card stops turning; it turns again beyond FREEZE_OUT (no chatter at the edge). */
export const FREEZE_IN = 1;
export const FREEZE_OUT = 1.3;
/** A head that moves this far, or turns this much, in one frame was teleported or snap-turned: the cards face it at once. */
const JUMP_M = 1.2;
const JUMP_TURN = 0.35;
/** Star Station's parcels: the 2D colours (play.html line 2796), orange for a fee of 5 or more, brown below. The number stays the precise cue. */
export const FEE_HIGH = '#f7931a';
export const FEE_LOW = '#6e5a52';

const m4 = new Matrix4();
const q = new Quaternion();
const v = new Vector3();
const s1 = new Vector3(1, 1, 1);
const s0 = new Vector3(0, 0, 0);
const size = new Vector3();
const col = new Color();

export class HuntFeature implements Feature {
  private run: HuntRun | null = null;
  private readonly things: InstancedMesh;
  private readonly beams: InstancedMesh;
  private readonly posts: InstancedMesh;
  /** Number cards over numbered things (made once, painted when a run starts). */
  private readonly cards: Panel[] = [];
  /** Which cards hold still because the player is close (see FREEZE_IN). */
  private readonly frozen: boolean[] = new Array<boolean>(MAX).fill(false);
  /** Where the head was, and its yaw, the frame before (to see a teleport or a snap turn). */
  private readonly lastHead = new Vector3();
  private lastYaw = 0;
  /** Replaceable for tests; the 2D game uses Math.random. */
  rng: Rng = makeRng(Date.now() & 0xffff);
  /** Called when a run ends, either way. */
  onEnd: () => void = () => undefined;

  constructor(private readonly core: Core) {
    this.things = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: '#ffffff' }), MAX);
    this.beams = new InstancedMesh(new CylinderGeometry(0.25, 0.25, BEAM_H, 12, 1, true), new MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.3, depthWrite: false, fog: false }), MAX);
    this.posts = new InstancedMesh(new BoxGeometry(0.1, 1.4, 0.1), new MeshBasicMaterial({ color: '#3a3d4d' }), MAX);
    for (const m of [this.things, this.beams, this.posts]) {
      m.visible = false;
      m.frustumCulled = false;
      core.scene.add(m);
    }
    for (let i = 0; i < MAX; i++) {
      // Its bottom edge is hung at CARD_BOTTOM above the head and its digits are read from 8 m: it keeps its size at every text size.
      const card = new Panel(CARD_W, CARD_H, 400, { maxScale: 1 });
      card.visible = false;
      this.cards.push(card);
      core.scene.add(card.mesh);
    }
  }

  get running(): boolean {
    return this.run !== null;
  }

  /** The event of the district on show, if it has one (Downtown's is DJ Zone's dance floor). */
  private get spec(): HuntSpec | null {
    return HUNTS[this.core.district.index] ?? null;
  }

  /** How many are collected, and the whole seconds left (asked every frame by the HUD: no objects made). */
  get count(): number {
    return this.run ? collected(this.run) : 0;
  }

  get secondsLeft(): number {
    return this.run ? Math.ceil(this.run.left) : 0;
  }

  /** For the hook: what is left, and the seconds left. */
  get state(): { got: number; total: number; left: number; sum: number; spots: { x: number; z: number; k: number; got: boolean; cardYaw: number | null }[] } | null {
    const r = this.run;
    return r ? {
      got: collected(r), total: r.spots.length, left: Math.ceil(r.left), sum: r.sum,
      spots: r.spots.map((s, i) => ({ ...s, cardYaw: s.k > 0 ? this.cards[i]?.mesh.rotation.y ?? null : null })),
    } : null;
  }

  talk(c: Character): Talk | null {
    const h = this.spec;
    if (c.key !== 'event' || !h) return null;
    const d = this.core.district;
    const text = this.t(TALK[d.index] ?? 'luluTalk');
    if (this.run) return { text: `${text} ${this.goal()}`, button: null };
    const free = this.core.modes.activity === 'none';
    return { text, button: free ? { id: 'hunt:start', label: this.t(d.prEvent) } : null };
  }

  private t(k: StringKey, ...a: (string | number)[]): string {
    return this.core.t(k, ...a);
  }

  /** The goal line while a run is on: the count, and on desktop the seconds (VR shows no seconds there). */
  goal(): string {
    const r = this.run;
    if (!r) return '';
    // Star Station's block counts its fees too.
    if (r.spec.fee) return this.core.xr ? this.t(r.spec.goalVr, collected(r), r.sum) : this.t(r.spec.goalDesktop, collected(r), r.sum, Math.ceil(r.left));
    return this.core.xr ? this.t(r.spec.goalVr, collected(r)) : this.t(r.spec.goalDesktop, collected(r), Math.ceil(r.left));
  }

  action(id: string): boolean {
    if (id !== 'hunt:start') return false;
    const h = this.spec;
    if (!h || this.run || this.core.tour || !this.core.modes.begin('hunt')) return true;
    this.run = startHunt(h, this.core.layout.map, this.rng, this.freeTiles());
    this.paintCards();
    this.frozen.fill(false);
    this.lastHead.set(this.core.head.x, 0, this.core.head.z);
    this.lastYaw = this.core.player.headYaw();
    this.show();
    this.core.toast(this.t(h.startVr, Math.round(this.run.left)), 5);
    // (Optional: the event's unit tests build a core without the captions.)
    this.core.caption?.('capStart');
    return true;
  }

  /** Tiles a thing may lie on: no block of the player's, nothing solid, no parked car, not kept clear (the node, someone's spot). */
  private freeTiles(): (x: number, y: number) => boolean {
    const c = this.core;
    const built = new Set<number>();
    const per = Math.round(TILE / CELL);
    for (const [x, , z] of c.grid.cells()) built.add(Math.floor(z / per) * MAP_W + Math.floor(x / per));
    return (x, y) => !built.has(y * MAP_W + x) && c.obstacle(x, y) === 0 && !c.carOnTile(x, y)
      && !c.layout.reserved.some((r) => r.x === x && r.y === y);
  }

  /**
   * Paints the number cards of a numbered event (its order or its fee) above each thing, facing
   * where the player stands now; update() keeps them turned towards the player (yaw only, eased).
   */
  private paintCards(): void {
    const r = this.run;
    if (!r) return;
    const h = this.core.head;
    r.spots.forEach((s, i) => {
      const card = this.cards[i];
      if (!card || s.k === 0) return;
      const label = String(s.k);
      card.draw((p) => paintLabel(p, label));
      card.mesh.position.set(s.x, cardY(), s.z);
      card.mesh.rotation.set(0, Math.atan2(h.x - s.x, h.z - s.z), 0);
    });
  }

  /**
   * Every frame of play (never under a menu: update() does not run then): each number card turns
   * about the vertical towards the player, a little at a time, so its number reads from every side.
   */
  private faceCards(dt: number): void {
    const r = this.run;
    if (!r) return;
    const h = this.core.head;
    const yaw = this.core.player.headYaw();
    // A teleport or a snap turn: the cards face the player at once (under the teleport's own fade).
    const jumped = Math.hypot(h.x - this.lastHead.x, h.z - this.lastHead.z) > JUMP_M
      || Math.abs(Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw))) > JUMP_TURN;
    this.lastHead.set(h.x, 0, h.z);
    this.lastYaw = yaw;
    const k = Math.min(1, dt * CARD_TURN);
    r.spots.forEach((s, i) => {
      const card = this.cards[i];
      if (!card || !card.visible) return;
      // Close by (the player under or beside it) the card holds still, so it never flips with every small head movement.
      const d = Math.hypot(h.x - s.x, h.z - s.z);
      if (d < FREEZE_IN) this.frozen[i] = true;
      else if (d > FREEZE_OUT) this.frozen[i] = false;
      if (this.frozen[i]) return;
      const want = Math.atan2(h.x - s.x, h.z - s.z);
      const now = card.mesh.rotation.y;
      if (jumped) {
        card.mesh.rotation.y = want;
        return;
      }
      const turn = Math.atan2(Math.sin(want - now), Math.cos(want - now)) * k;
      // Eased, and never faster than CARD_MAX_SPIN: a card swings round calmly, it does not spin.
      card.mesh.rotation.y = now + Math.max(-CARD_MAX_SPIN * dt, Math.min(CARD_MAX_SPIN * dt, turn));
    });
  }

  /** Puts each thing in place (collected ones gone, or lit), with a beam over what can be collected now. */
  private show(): void {
    const r = this.run;
    if (!r) return;
    const look = LOOKS[r.spec.kind];
    const next = r.spec.order ? nextInOrder(r) : null;
    r.spots.forEach((s, i) => {
      v.set(s.x, look.y, s.z);
      const gone = s.got && !look.stays;
      this.things.setMatrixAt(i, m4.compose(v, q, gone ? s0 : size.set(look.size[0], look.size[1], look.size[2])));
      this.things.setColorAt(i, col.set(r.spec.fee ? (s.k >= 5 ? FEE_HIGH : FEE_LOW) : s.got ? look.done : look.color));
      // The beam starts above the number card, so it never hides the number.
      v.set(s.x, (s.k > 0 ? cardY() + CARD_H / 2 + 0.1 : look.y + 0.2) + BEAM_H / 2, s.z);
      const beam = !s.got && (!next || s === next);
      this.beams.setMatrixAt(i, m4.compose(v, q, beam ? s1 : s0));
      v.set(s.x, 0.7, s.z);
      this.posts.setMatrixAt(i, m4.compose(v, q, look.post ? s1 : s0));
      const card = this.cards[i];
      if (card) card.visible = s.k > 0 && !s.got;
    });
    for (const m of [this.things, this.beams, this.posts]) {
      m.count = r.spots.length;
      m.instanceMatrix.needsUpdate = true;
      m.visible = true;
    }
    if (this.things.instanceColor) this.things.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    const r = this.run;
    if (!r || this.core.modes.mode !== 'play') return;
    const h = this.core.head;
    const step = stepHunt(r, h.x, h.z, dt);
    this.faceCards(dt);
    if (step.got > 0) {
      this.core.audio.sfx('coin');
      this.show();
    }
    if (step.state === 'won') this.finish(true);
    else if (step.state === 'lost' || step.state === 'low') this.finish(false, step.state === 'low');
  }

  private finish(won: boolean, low = false): void {
    const r = this.run;
    if (!r) return;
    this.stop();
    if (won) {
      const res = applyHuntWin(this.core.profile, r.spec);
      this.core.audio.sfx('win');
      this.core.toast(this.t(res.first ? r.spec.win : r.spec.win2), 5);
    } else {
      this.core.audio.sfx('miss');
      // A full block with too few fees says how many it got (the 2D feeLow).
      this.core.toast(low && r.spec.fee ? this.t(r.spec.fee.low, r.sum) : this.t(r.spec.fail), low ? 6 : 4);
    }
    this.core.persist();
    this.onEnd();
  }

  private stop(): void {
    this.run = null;
    for (const m of [this.things, this.beams, this.posts]) m.visible = false;
    for (const card of this.cards) card.visible = false;
    if (this.core.modes.activity === 'hunt') this.core.modes.end();
  }

  /** For tests: shortens the time left. */
  setSecondsLeft(s: number): void {
    if (this.run) this.run.left = s;
  }

  reset(): void {
    this.stop();
  }

  district(): void {
    this.stop();
  }
}
