import { makeRng } from '../core/rng';
import { hutReward } from '../game/places';
import { chainReward, decide, flawAfterChange, rollFlaw, type Flaw } from '../game/node';
import type { StringKey } from '../i18n/strings';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { tileCenter, worldToTile } from '../world/map';
import { CELL } from '../world/blocks';
import { nodeTileFree, setLayoutNode } from '../world/layout';
import { Group } from 'three';
import { NodeMachine } from '../world/nodeMachine';
import type { Core, Feature } from './core';
import { Placer, nodePose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';
import { paintNode } from './worldPanels';

/** The node's panel appears within this distance (metres). */
export const NODE_RANGE = 3.2;

/** Node messages by the rule a block broke (1 too much reward, 2 wrong link, 3 unsigned). */
const REJECTED: Record<1 | 2 | 3, StringKey> = { 1: 'nodeRej1', 2: 'nodeRej2', 3: 'nodeRej3' };
const LOOK_AGAIN: Record<1 | 2 | 3, StringKey> = { 1: 'nodeOops1', 2: 'nodeOops2', 3: 'nodeOops3' };


/**
 * The player's node: the machine, its panel, and the accept or reject decision. As in 2D, the
 * player can carry it (nodeAct(2)) and put it down elsewhere in any open district (nodeGo, play.html
 * line 2161): in VR a small copy rides in the off hand meanwhile, and A, X or E sets it down on
 * the free tile ahead. It checks nothing while carried, and blocks keep arriving for later.
 */
export class NodeFeature implements Feature {
  readonly machine = new NodeMachine();
  /** The small node in the off hand while it is carried (VR). */
  private readonly carried = new Group();
  /** Called when the node was picked up or put down (its key's hook moves with it). */
  onMoved: () => void = () => undefined;
  readonly panel = new Panel(PANEL_SIZES.node.widthM, PANEL_SIZES.node.heightM, PANEL_SIZES.node.pxPerM);
  flaw: Flaw | null = null;
  message: StringKey | null = null;
  private messageOk = true;
  shown = false;
  /** Whether the node key for the vault can be taken now (set by the places). */
  keyOffer: () => 'take' | 'back' | null = () => null;
  private readonly rng = makeRng(Date.now() & 0xffff);
  /** Where the machine stands (metres), when it stands in the district on show. */
  readonly at = { x: 0, z: 0 };

  constructor(private readonly core: Core) {
    this.panel.visible = false;
    core.scene.add(this.machine.group, this.panel.mesh);
    const small = new NodeMachine();
    small.group.scale.setScalar(0.18);
    this.carried.add(small.group);
    this.carried.visible = false;
    this.district();
  }

  get carrying(): boolean {
    return this.core.hasProfile && this.core.profile.node.carry;
  }

  /** Picks the node up (the node panel's button). Not while its key is away at the vault. */
  pickUp(): void {
    const c = this.core;
    // Not from a car (experimental driving), not on a tour, not while its key is away.
    if (!c.hasProfile || c.tour || c.modes.activity === 'drive' || this.keyOffer() === 'back' || c.profile.node.carry) return;
    c.profile.node.carry = true;
    setLayoutNode(c.layout, null);
    this.district();
    this.onMoved();
    c.audio.sfx('block');
    c.toast(c.t('nodeCarryVr'), 5);
    c.persist();
  }

  /**
   * Puts the carried node down on the free tile about one tile ahead (the 2D 30 pixels ahead),
   * or the nearest free tile to it: open ground with nothing on it, not where someone stands,
   * not the player's own tile. Returns false (with a calm message) when there is no room.
   */
  putDown(): boolean {
    const c = this.core;
    if (!this.carrying || c.modes.mode !== 'play') return false;
    if (c.tour) {
      c.toast(c.t('nodeTourNo'), 3);
      return false;
    }
    const yaw = c.player.headYaw();
    const ax = c.head.x - Math.sin(yaw) * 2;
    const az = c.head.z - Math.cos(yaw) * 2;
    const tile = this.freeTileNear(ax, az);
    if (!tile) {
      c.toast(c.t('nodeNoRoom'), 3);
      return false;
    }
    const n = c.profile.node;
    n.carry = false;
    n.d = c.district.index;
    n.x = tile.x;
    n.y = tile.y;
    setLayoutNode(c.layout, tile);
    this.district();
    this.onMoved();
    c.audio.sfx('block');
    c.toast(c.t('nodePut'), 3);
    c.persist();
    return true;
  }

  /** The free tile nearest to (x, z) metres, within two tiles of it. */
  private freeTileNear(x: number, z: number): { x: number; y: number } | null {
    const c = this.core;
    const tx0 = worldToTile(x);
    const ty0 = worldToTile(z);
    const me = { x: worldToTile(c.head.x), y: worldToTile(c.head.z) };
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const tx = tx0 + dx;
        const ty = ty0 + dy;
        if (tx === me.x && ty === me.y) continue;
        if (!nodeTileFree(c.layout, tx, ty) || c.obstacle(tx, ty) > 0 || this.hasBlocks(tx, ty) || c.carOnTile(tx, ty)) continue;
        const d = (tileCenter(tx, ty).x - x) ** 2 + (tileCenter(tx, ty).z - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = { x: tx, y: ty };
        }
      }
    }
    return best;
  }

  /** Is any placed block standing on this tile (2 by 2 cells)? */
  private hasBlocks(tx: number, ty: number): boolean {
    const per = Math.round(2 / CELL);
    for (const [x, , z] of this.core.grid.cells()) {
      if (Math.floor(x / per) === tx && Math.floor(z / per) === ty) return true;
    }
    return false;
  }

  /** In VR the carried node rides in the off hand, unless that hand holds the pizza box or the key. */
  syncCarried(handBusy: boolean): void {
    const c = this.core;
    const show = c.xr && this.carrying && c.modes.mode === 'play' && !handBusy;
    this.carried.visible = show;
    if (!show) return;
    const carry = c.carryHand();
    const grip = c.controllers.hands[carry.hand].grip;
    if (this.carried.parent !== grip) grip.add(this.carried);
    // Under the controller when it is also the pointing hand (one-handed play), clear of the ray.
    if (carry.under) this.carried.position.set(0, -0.08, 0.04);
    else this.carried.position.set(0, -0.02, -0.1);
  }

  /** Is the node standing in the district on show (not elsewhere, not carried)? */
  get here(): boolean {
    return this.core.layout.node !== null;
  }

  /** The machine goes where the node stands in this district, or out of sight. */
  district(): void {
    const n = this.core.layout.node;
    this.machine.group.visible = n !== null;
    if (n) {
      Object.assign(this.at, tileCenter(n.x, n.y));
      this.machine.group.position.set(this.at.x, 0, this.at.z);
    }
    this.shown = false;
    this.panel.visible = false;
  }

  /** Shows the panel while the player stands near the machine. */
  update(allowed: boolean): void {
    const h = this.core.head;
    const near = allowed && this.here && (h.x - this.at.x) ** 2 + (h.z - this.at.z) ** 2 < NODE_RANGE * NODE_RANGE;
    if (near && !this.shown) this.open();
    this.shown = near;
    this.panel.visible = near;
    if (!near) return;
    placePanel(this.panel, this.placer, h, this.placeFn);
  }

  private readonly placer = new Placer();
  private readonly placeFn: PlaceFn = (e, b, _side, out) => {
    nodePose(e, this.at, b, out);
  };

  private open(): void {
    this.placer.reset();
    const n = this.core.profile.node;
    if (n.pending > 0 && this.flaw === null) this.flaw = rollFlaw(this.rng);
    if (n.pending <= 0) this.flaw = null;
    this.redraw();
  }

  private decide(accept: boolean): void {
    if (this.flaw === null) return;
    const p = this.core.profile;
    const flaw = this.flaw;
    const v = decide(p.node, flaw, accept);
    if (v === 'accepted' || v === 'rejected') {
      this.message = v === 'accepted' || flaw === 0 ? 'nodeOk' : REJECTED[flaw];
      this.messageOk = true;
      if (v === 'accepted') this.rewardChain();
      this.flaw = p.node.pending > 0 ? rollFlaw(this.rng) : null;
      this.core.audio.sfx('win');
      this.core.persist();
    } else if (v === 'wrongAccept' || v === 'wrongReject') {
      this.message = v === 'wrongAccept' && flaw !== 0 ? LOOK_AGAIN[flaw] : 'nodeOopsGood';
      this.messageOk = false;
      this.core.audio.sfx('miss');
    }
    this.redraw();
  }

  /** Chain milestones from the 2D game: a message at 10, 25, 50 and 100, and +10 blocks at 20, 40 and 60. */
  private rewardChain(): void {
    const p = this.core.profile;
    const h = p.node.height;
    const r = chainReward(h);
    p.blocks += r.blocks;
    if (r.festival) this.core.toast(this.core.t('halvFest', hutReward(h)), 7);
    else if (r.milestone) this.core.toast(this.core.t('nodeMilestone', h), 4);
  }

  /** Redraws the panel (also when a new block arrives). */
  redraw(): void {
    if (!this.core.hasProfile) return;
    const p = this.core.profile;
    this.machine.setWaiting(p.node.pending > 0);
    this.panel.draw((pt) => paintNode(pt, (k, ...a) => this.core.t(k, ...a), {
      node: p.node, flaw: this.flaw, message: this.message, messageOk: this.messageOk, key: this.keyOffer(),
    }));
  }

  /** Progress changed (a block may have arrived): keep the block on show, or draw the new one. */
  blockArrived(): void {
    const before = this.flaw;
    this.flaw = flawAfterChange(this.core.profile.node.pending, this.flaw, this.shown, this.rng);
    if (this.flaw !== before) this.message = null;
    this.redraw();
  }

  refresh(): void {
    this.redraw();
  }

  reset(): void {
    this.flaw = null;
    this.message = null;
    this.shown = false;
    this.panel.visible = false;
    this.redraw();
  }

  panels(out: Panel[]): void {
    if (this.core.modes.mode === 'play' && this.panel.visible) out.push(this.panel);
  }

  action(id: string): boolean {
    if (id === 'node:carry') {
      this.pickUp();
      return true;
    }
    if (id !== 'node:accept' && id !== 'node:reject') return false;
    this.decide(id === 'node:accept');
    return true;
  }

  /** Keys 1 and 2 on desktop, while the panel shows a block. */
  canDecide(): boolean {
    return this.shown && this.flaw !== null;
  }
}
