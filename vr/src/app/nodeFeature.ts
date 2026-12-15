import { makeRng } from '../core/rng';
import { hutReward } from '../game/places';
import { chainReward, decide, flawAfterChange, rollFlaw, type Flaw } from '../game/node';
import type { StringKey } from '../i18n/strings';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { tileCenter } from '../world/map';
import { NodeMachine } from '../world/nodeMachine';
import type { Core, Feature } from './core';
import { nodePose, type Pose } from './placement';
import { paintNode } from './worldPanels';

/** The node's panel appears within this distance (metres). */
export const NODE_RANGE = 3.2;

/** Node messages by the rule a block broke (1 too much reward, 2 wrong link, 3 unsigned). */
const REJECTED: Record<1 | 2 | 3, StringKey> = { 1: 'nodeRej1', 2: 'nodeRej2', 3: 'nodeRej3' };
const LOOK_AGAIN: Record<1 | 2 | 3, StringKey> = { 1: 'nodeOops1', 2: 'nodeOops2', 3: 'nodeOops3' };

const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

/** The player's node: the machine, its panel, and the accept or reject decision. */
export class NodeFeature implements Feature {
  readonly machine = new NodeMachine();
  readonly panel = new Panel(PANEL_SIZES.node.widthM, PANEL_SIZES.node.heightM, PANEL_SIZES.node.pxPerM);
  flaw: Flaw | null = null;
  message: StringKey | null = null;
  private messageOk = true;
  shown = false;
  /** Whether the node key for the vault can be taken now (set by the places). */
  keyOffer: () => 'take' | 'back' | null = () => null;
  private readonly rng = makeRng(Date.now() & 0xffff);
  private readonly at: { x: number; z: number };

  constructor(private readonly core: Core) {
    this.at = tileCenter(core.layout.node.x, core.layout.node.y);
    this.machine.group.position.set(this.at.x, 0, this.at.z);
    this.panel.visible = false;
    core.scene.add(this.machine.group, this.panel.mesh);
  }

  /** Shows the panel while the player stands near the machine. */
  update(allowed: boolean): void {
    const h = this.core.head;
    const near = allowed && (h.x - this.at.x) ** 2 + (h.z - this.at.z) ** 2 < NODE_RANGE * NODE_RANGE;
    if (near && !this.shown) this.open();
    this.shown = near;
    this.panel.visible = near;
    if (!near) return;
    nodePose(h, this.at, this.panel.widthM / 2, pose);
    this.panel.mesh.position.set(pose.x, pose.y, pose.z);
    this.panel.mesh.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ');
  }

  private open(): void {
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
    if (id !== 'node:accept' && id !== 'node:reject') return false;
    this.decide(id === 'node:accept');
    return true;
  }

  /** Keys 1 and 2 on desktop, while the panel shows a block. */
  canDecide(): boolean {
    return this.shown && this.flaw !== null;
  }
}
