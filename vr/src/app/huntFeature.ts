/**
 * The events of districts two to four, on foot: Lifeguard Lulu's shell hunt (Sunset Shore),
 * Keeper Kai's lantern run (Frosty Harbour) and Miner Mila's payment rush (Lightning Hills).
 * The rules are in game/hunt.ts. Each thing to collect stands still where the 2D game puts it,
 * with a faint beam above it so it can be found from afar; walking past it collects it (a shell
 * or a payment goes, a lantern lights up). There is no alarm and no countdown sound: the time is
 * generous (HUNT_TIME_FACTOR times the 2D time), the goal line counts what is left, and running
 * out of time just ends the run with the 2D message. It is an activity ('hunt'): no battle,
 * delivery, place, lesson or travel meanwhile.
 */
import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3, BoxGeometry, CylinderGeometry } from 'three';
import { makeRng, type Rng } from '../core/rng';
import { HUNTS, applyHuntWin, collected, startHunt, stepHunt, type HuntRun, type HuntSpec } from '../game/hunt';
import type { StringKey } from '../i18n/strings';
import type { Character, Talk } from './cast';
import type { Core, Feature } from './core';
import { MAP_W, TILE } from '../world/map';
import { CELL } from '../world/blocks';

/** How each event's things look: shells on the sand, lanterns on posts, payments as orange parcels. */
const LOOKS = {
  shells: { y: 0.15, size: [0.4, 0.15, 0.35], color: '#ff8fab', done: '#ff8fab' },
  lanterns: { y: 1.6, size: [0.3, 0.45, 0.3], color: '#3a3d4d', done: '#ffd43b' },
  payments: { y: 0.9, size: [0.35, 0.35, 0.35], color: '#f7931a', done: '#f7931a' },
} as const;
/** What each event's host says (VR's own lines). */
const TALK: Readonly<Record<number, StringKey>> = { 1: 'luluTalk', 2: 'kaiTalk', 3: 'milaTalk' };
const MAX = 12;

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
  /** Replaceable for tests; the 2D game uses Math.random. */
  rng: Rng = makeRng(Date.now() & 0xffff);
  /** Called when a run ends, either way. */
  onEnd: () => void = () => undefined;

  constructor(private readonly core: Core) {
    this.things = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: '#ffffff' }), MAX);
    this.beams = new InstancedMesh(new CylinderGeometry(0.25, 0.25, 4, 12, 1, true), new MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.3, depthWrite: false, fog: false }), MAX);
    this.posts = new InstancedMesh(new BoxGeometry(0.1, 1.4, 0.1), new MeshBasicMaterial({ color: '#3a3d4d' }), MAX);
    for (const m of [this.things, this.beams, this.posts]) {
      m.visible = false;
      m.frustumCulled = false;
      core.scene.add(m);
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
  get state(): { got: number; total: number; left: number; spots: { x: number; z: number; got: boolean }[] } | null {
    const r = this.run;
    return r ? { got: collected(r), total: r.spots.length, left: Math.ceil(r.left), spots: r.spots.map((s) => ({ ...s })) } : null;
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
    return this.core.xr ? this.t(r.spec.goalVr, collected(r)) : this.t(r.spec.goalDesktop, collected(r), Math.ceil(r.left));
  }

  action(id: string): boolean {
    if (id !== 'hunt:start') return false;
    const h = this.spec;
    if (!h || this.run || this.core.tour || !this.core.modes.begin('hunt')) return true;
    this.run = startHunt(h, this.core.layout.map, this.rng, this.freeTiles());
    this.show();
    this.core.toast(this.t(h.startVr, Math.round(this.run.left)), 5);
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

  /** Puts each thing in place (collected ones gone, or a lantern lit). */
  private show(): void {
    const r = this.run;
    if (!r) return;
    const look = LOOKS[r.spec.kind];
    r.spots.forEach((s, i) => {
      v.set(s.x, look.y, s.z);
      const gone = s.got && r.spec.kind !== 'lanterns';
      this.things.setMatrixAt(i, m4.compose(v, q, gone ? s0 : size.set(look.size[0], look.size[1], look.size[2])));
      this.things.setColorAt(i, col.set(s.got ? look.done : look.color));
      v.set(s.x, 2.2 + look.y, s.z);
      this.beams.setMatrixAt(i, m4.compose(v, q, s.got ? s0 : s1));
      v.set(s.x, 0.7, s.z);
      this.posts.setMatrixAt(i, m4.compose(v, q, r.spec.kind === 'lanterns' ? s1 : s0));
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
    if (step.got > 0) {
      this.core.audio.sfx('coin');
      this.show();
    }
    if (step.state === 'won') this.finish(true);
    else if (step.state === 'lost') this.finish(false);
  }

  private finish(won: boolean): void {
    const r = this.run;
    if (!r) return;
    this.stop();
    if (won) {
      const res = applyHuntWin(this.core.profile, r.spec);
      this.core.audio.sfx('win');
      this.core.toast(this.t(res.first ? r.spec.win : r.spec.win2), 5);
    } else {
      this.core.audio.sfx('miss');
      this.core.toast(this.t(r.spec.fail), 4);
    }
    this.core.persist();
    this.onEnd();
  }

  private stop(): void {
    this.run = null;
    for (const m of [this.things, this.beams, this.posts]) m.visible = false;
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
