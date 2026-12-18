import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { makeRng } from '../core/rng';
import { ZONE_2D, ZONE_CENTER, ZoneRun, applyZoneWin, zoneRadius } from '../game/zone';
import { WANDER_SPEED, leaveStep, pickDancerSpot, stepDancer } from '../game/zoneDancers';
import type { Look } from '../game/rivals';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { UI } from '../ui/theme';
import { Placer, boardNeedsMove, boardPose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';
import { paintZoneBoard } from './worldPanels';
import { Figure } from '../world/figure';
import type { Character, Talk } from './cast';
import type { Core, Feature } from './core';

const RING_WIDTH = 0.35;

interface Bot {
  name: string;
  figure: Figure;
  x: number;
  z: number;
  tx: number;
  tz: number;
  out: boolean;
  /** Seconds a leaving dancer could not move. */
  stuck: number;
}

/**
 * DJ Zone's Shrinking Dance Floor in VR: a bright ring on the plaza closes in, six dancers drop
 * out one by one, and a calm board counts down. The ring moves, never the player (C1); being
 * outside only shows a reminder on the board, never darkens the view.
 */
const target = { x: 0, z: 0 };

export class ZoneFeature implements Feature {
  private readonly ring: Mesh;
  private readonly board = new Panel(PANEL_SIZES.zone.widthM, PANEL_SIZES.zone.heightM, PANEL_SIZES.zone.pxPerM);
  private readonly group = new Group();
  private readonly bots: Bot[] = [];

  /** Where the dancers on show stand (for the test hook). */
  get dancers(): { x: number; z: number }[] {
    return this.bots.filter((b) => b.figure.group.visible).map((b) => ({ x: b.x, z: b.z }));
  }
  private run: ZoneRun | null = null;
  private shownSecond = -1;
  private shownOutside = false;
  private boardPlaced = false;
  private rng = makeRng(1);
  /** Called when the run ends and the reward (if any) is applied. */
  onEnd: () => void = () => undefined;

  constructor(private readonly core: Core) {
    const geo = new RingGeometry(1 - RING_WIDTH / 2, 1 + RING_WIDTH / 2, 96, 1);
    geo.rotateX(-Math.PI / 2);
    this.ring = new Mesh(geo, new MeshBasicMaterial({ color: UI.accent, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ring.position.set(ZONE_CENTER.x, 0.05, ZONE_CENTER.z);
    this.group.add(this.ring, this.board.mesh);
    ZONE_2D.bots.forEach((name, i) => {
      const look: Look = { skin: ZONE_2D.botSkin, shirt: expand(ZONE_2D.botShirts[i] ?? '#eee'), pants: expand(ZONE_2D.botPants), hair: 1, hairColor: '#2b1b12' };
      const figure = new Figure(look);
      this.group.add(figure.group);
      this.bots.push({ name, figure, x: 0, z: 0, tx: 0, tz: 0, out: false, stuck: 0 });
    });
    this.group.visible = false;
    core.scene.add(this.group);
  }

  get running(): boolean {
    return this.run !== null;
  }

  /** Seconds left, for the goal line (0 when not running). */
  get secondsLeft(): number {
    return this.run?.secondsLeft ?? 0;
  }

  get outside(): boolean {
    return this.run?.isOutside ?? false;
  }

  /** The circle's radius now (metres), or 0 when not running. */
  get radius(): number {
    return this.run ? zoneRadius(this.run.t) : 0;
  }

  /** DJ Zone's panel: start the event, or say how it is going. */
  talk(c: Character): Talk | null {
    // DJ Zone and the dance floor are Downtown's (the other districts' events are hunts).
    if (c.key !== 'event' || this.core.district.index !== 0) return null;
    if (this.run) return { text: this.core.t('objZone', this.run.secondsLeft), button: null };
    const busy = this.core.modes.activity !== 'none';
    return { text: this.core.t('djTalk'), button: busy ? null : { id: 'zone:start', label: this.core.t('prDj') } };
  }

  action(id: string): boolean {
    if (id !== 'zone:start') return false;
    this.start();
    return true;
  }

  private start(): void {
    if (!this.core.modes.begin('zone')) return;
    this.run = new ZoneRun();
    this.rng = makeRng(Date.now() & 0xffff);
    const h = this.core.head;
    for (const b of this.bots) {
      b.out = false;
      b.stuck = 0;
      if (!pickDancerSpot(this.rng, ZONE_CENTER, 9, h, this.solid, b)) {
        b.x = ZONE_CENTER.x;
        b.z = ZONE_CENTER.z;
      }
      b.tx = b.x;
      b.tz = b.z;
      b.figure.group.visible = true;
    }
    this.shownSecond = -1;
    this.boardPlaced = false;
    this.group.visible = true;
    this.core.toast(this.core.t('zoneStart'), 4);
    // (Optional: the event's unit tests build a core without the captions.)
    this.core.caption?.('capStart');
  }

  update(dt: number, now: number): void {
    const run = this.run;
    if (!run) return;
    const h = this.core.head;
    const d = Math.hypot(h.x - ZONE_CENTER.x, h.z - ZONE_CENTER.z);
    const left = run.step(dt, d);
    const r = zoneRadius(run.t);
    this.ring.scale.set(r, 1, r);
    for (let i = 0; i < left; i++) {
      const gone = run.botsOut - left + i;
      const b = this.bots[gone];
      if (b) {
        b.out = true;
        this.core.toast(this.core.t('botOut', b.name, ZONE_2D.bots.length - run.botsOut), 2);
      }
    }
    this.moveBots(dt, now, r);
    this.drawBoard(run.secondsLeft, run.isOutside);
    this.placeBoard(!this.boardPlaced);
    this.boardPlaced = true;
    if (run.state === 'won') this.finish(true);
    else if (run.state === 'lost') this.finish(false);
  }

  /**
   * Dancers wander on free ground inside the ring (as the 2D bots, within 0.7 of the radius);
   * those out walk away and are let go once far, or stuck for 2 s. None comes nearer the player
   * than DANCER_SPACE.
   */
  /** Dancers keep off solid things and parked cars (made once: moveBots runs every frame). */
  private readonly solid = (x: number, z: number): boolean => this.core.solidAt(x, z) || this.core.carAt(x, z);

  private moveBots(dt: number, now: number, r: number): void {
    const h = this.core.head;
    const solid = this.solid;
    for (const b of this.bots) {
      if (!b.figure.group.visible) continue;
      if (b.out) {
        b.stuck = leaveStep(b, dt, ZONE_CENTER, h, solid) ? 0 : b.stuck + dt;
        if (Math.hypot(b.x - ZONE_CENTER.x, b.z - ZONE_CENTER.z) > r + 6 || b.stuck > 2) b.figure.group.visible = false;
      } else {
        const arrived = Math.hypot(b.tx - b.x, b.tz - b.z) < 0.3;
        const outside = Math.hypot(b.tx - ZONE_CENTER.x, b.tz - ZONE_CENTER.z) > r * 0.8;
        if (arrived || outside || !stepDancer(b, dt, WANDER_SPEED, h, solid)) {
          if (!pickDancerSpot(this.rng, ZONE_CENTER, r * 0.7, h, solid, target)) continue;
          b.tx = target.x;
          b.tz = target.z;
        }
      }
      b.figure.group.position.set(b.x, 0, b.z);
      b.figure.group.rotation.y = Math.atan2(b.tx - b.x, b.tz - b.z);
      b.figure.update(now);
    }
  }


  /** The countdown board: redrawn once a second, or when the player steps out or back in. */
  private drawBoard(seconds: number, outside: boolean): void {
    if (seconds === this.shownSecond && outside === this.shownOutside) return;
    this.shownSecond = seconds;
    this.shownOutside = outside;
    const t = (k: Parameters<Core['t']>[0], ...a: (string | number)[]) => this.core.t(k, ...a);
    this.board.draw((p) => paintZoneBoard(p, t('zoneTime', seconds), outside ? t('zoneBackIn') : t('objZoneVr'), outside));
  }

  /** Placed in front of the player when the event starts, and again only when it is out of view. */
  private boardYaw = 0;
  private readonly placer = new Placer();
  private readonly placeFn: PlaceFn = (e, b, _side, out) => {
    boardPose(e, this.boardYaw, PANEL_SIZES.zone.distanceM, out, b);
  };

  /** The text size changed: a board on show is placed again for its new size, facing as before (review N3). */
  refit(): void {
    if (!this.board.visible) return;
    this.placer.reset();
    placePanel(this.board, this.placer, this.core.head, this.placeFn, true);
  }

  private placeBoard(force: boolean): void {
    const h = this.core.head;
    const yaw = this.core.player.headYaw();
    const dist = PANEL_SIZES.zone.distanceM;
    if (!force && !boardNeedsMove(h, yaw, this.board.mesh.position, dist)) return;
    this.boardYaw = yaw;
    this.placer.reset();
    placePanel(this.board, this.placer, h, this.placeFn, true);
  }

  private finish(won: boolean): void {
    const c = this.core;
    if (won) {
      const r = applyZoneWin(c.profile);
      c.toast(c.t(r.firstShoes ? 'zoneWin' : 'zoneWin2'), 5);
      c.audio.sfx('win');
    } else {
      c.toast(c.t('leftFloor'), 4);
      c.audio.sfx('miss');
    }
    this.stop();
    c.persist();
    this.onEnd();
  }

  private stop(): void {
    this.run = null;
    this.group.visible = false;
    if (this.core.modes.activity === 'zone') this.core.modes.end();
  }

  district(): void {
    this.reset();
  }

  reset(): void {
    this.stop();
  }

  refresh(): void {
    this.shownSecond = -1;
  }
}

/** The 2D bot colours are short hex (#e55); three.js and the figure builder take them as they are. */
function expand(c: string): string {
  return c.length === 4 ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c;
}
