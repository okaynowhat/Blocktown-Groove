import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import { makeRng, type Rng } from '../core/rng';
import {
  ARRIVE_RADIUS, applyDelivered, deliveryTime, destinationWorld, payFee, pickDestination, type Destination,
} from '../game/delivery';
import { npcIn } from '../game/districts';
import type { StringKey } from '../i18n/strings';
import type { Spot2d } from '../game/rivals';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import type { Character, Talk } from './cast';
import type { Core, Feature } from './core';
import type { Overlays } from './overlays';
import { paintPizzaLid } from './worldPanels';
import { feePage } from './pages';


/**
 * Each district's words for its delivery: pizza Downtown, ice cream at the Shore, hot cocoa at the
 * Harbour, a parcel in the Hills, then noodles, airmail, melon juice, ice, seaweed snacks and space mail (the 2D job, hurry and too-slow lines; VR's own start, goal, carry
 * and host lines).
 */
interface DeliveryText {
  host: StringKey;
  job: StringKey;
  hurry: StringKey;
  start: StringKey;
  goal: StringKey;
  goalVr: StringKey;
  slow: StringKey;
  carry: StringKey;
}
const TEXTS: readonly DeliveryText[] = [
  { host: 'patTalk', job: 'prPizza', hurry: 'pizzaHurry', start: 'delStartVr', goal: 'objDelivery', goalVr: 'objDeliveryVr', slow: 'tooSlow', carry: 'carrying' },
  { host: 'giaTalk', job: 'prPizza2', hurry: 'pizzaHurry2', start: 'delStartVr2', goal: 'objDelivery2', goalVr: 'objDeliveryVr2', slow: 'tooSlow2', carry: 'carrying2' },
  { host: 'cocoTalk', job: 'prPizza3', hurry: 'pizzaHurry3', start: 'delStartVr3', goal: 'objDelivery3', goalVr: 'objDeliveryVr3', slow: 'tooSlow3', carry: 'carrying3' },
  { host: 'zoeTalk', job: 'prPizza4', hurry: 'pizzaHurry4', start: 'delStartVr4', goal: 'objDelivery4', goalVr: 'objDeliveryVr4', slow: 'tooSlow4', carry: 'carrying4' },
  { host: 'niaTalk', job: 'prPizza5', hurry: 'pizzaHurry5', start: 'delStartVr5', goal: 'objDelivery5', goalVr: 'objDeliveryVr5', slow: 'tooSlow5', carry: 'carrying5' },
  { host: 'abeTalk', job: 'prPizza6', hurry: 'pizzaHurry6', start: 'delStartVr6', goal: 'objDelivery6', goalVr: 'objDeliveryVr6', slow: 'tooSlow6', carry: 'carrying6' },
  { host: 'melTalk', job: 'prPizza7', hurry: 'pizzaHurry7', start: 'delStartVr7', goal: 'objDelivery7', goalVr: 'objDeliveryVr7', slow: 'tooSlow7', carry: 'carrying7' },
  { host: 'gusTalk', job: 'prPizza8', hurry: 'pizzaHurry8', start: 'delStartVr8', goal: 'objDelivery8', goalVr: 'objDeliveryVr8', slow: 'tooSlow8', carry: 'carrying8' },
  { host: 'kimTalk', job: 'prPizza9', hurry: 'pizzaHurry9', start: 'delStartVr9', goal: 'objDelivery9', goalVr: 'objDeliveryVr9', slow: 'tooSlow9', carry: 'carrying9' },
  { host: 'ritaTalk', job: 'prPizza10', hurry: 'pizzaHurry10', start: 'delStartVr10', goal: 'objDelivery10', goalVr: 'objDeliveryVr10', slow: 'tooSlow10', carry: 'carrying10' },
];

/**
 * Pizza Pat's deliveries on foot (and Gelato Gia's, Cocoa Coco's and Zap Zoe's in the other districts): choose a fee (more time), carry the box to the glowing marker
 * before the time runs out. In VR the box is held in the off hand and its lid shows the seconds;
 * on desktop the HUD says what you carry. A late pizza just pays nothing, with no alarm.
 */
export class DeliveryFeature implements Feature {
  private readonly marker = new Group();
  private readonly box = new Group();
  // The lid is the box's own top: it keeps its size at every text size (its seconds are 0.5 m from the eye).
  private readonly lid = new Panel(PANEL_SIZES.lid.widthM, PANEL_SIZES.lid.heightM, PANEL_SIZES.lid.pxPerM, { maxScale: PANEL_SIZES.lid.maxScale });
  private dest: Destination | null = null;
  private target = { x: 0, z: 0 };
  private left = 0;
  private shownSecond = -1;
  /** Replaceable for tests; the 2D game uses Math.random. */
  rng: Rng = makeRng(Date.now() & 0xffff);
  /** Called when a delivery ends, either way. */
  onEnd: () => void = () => undefined;

  constructor(private readonly core: Core, private readonly overlays: Overlays) {
    const beacon = new Mesh(new CylinderGeometry(0.5, 0.5, 6, 20, 1, true), new MeshBasicMaterial({ color: '#f7931a', transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
    beacon.position.y = 3;
    const ring = new Mesh(new RingGeometry(ARRIVE_RADIUS - 0.2, ARRIVE_RADIUS, 48), new MeshBasicMaterial({ color: '#f7931a', fog: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    this.marker.add(beacon, ring);
    this.marker.visible = false;
    const pizza = new Mesh(new BoxGeometry(0.3, 0.06, 0.3), new MeshBasicMaterial({ color: '#f2e6c8' }));
    this.lid.mesh.rotation.x = -Math.PI / 2;
    this.lid.mesh.position.y = 0.031;
    this.box.add(pizza, this.lid.mesh);
    this.box.visible = false;
    core.scene.add(this.marker);
    overlays.pages.fee = () => feePage((k, ...a) => core.t(k, ...a));
  }

  get running(): boolean {
    return this.dest !== null;
  }

  /** Where the pizza goes (for the test hook). */
  get destination(): { x: number; z: number } | null {
    return this.dest ? this.target : null;
  }

  /** Test hook only: shortens the time left, so a late delivery can be tested quickly. */
  setSecondsLeft(s: number): void {
    if (this.dest) this.left = Math.min(this.left, s);
  }

  /** Where the box is in the world and what holds it (for the test hook), or null when it is not shown. */
  carriedAt(): { x: number; y: number; z: number; on: string } | null {
    if (!this.box.visible || !this.box.parent) return null;
    const v = this.box.getWorldPosition(new Vector3());
    return { x: v.x, y: v.y, z: v.z, on: this.box.parent.name || this.box.parent.type };
  }

  /** The pizza box is in the off hand (VR only). */
  get inHand(): boolean {
    return this.dest !== null && this.core.xr && this.box.visible && this.box.parent !== null;
  }

  get secondsLeft(): number {
    return this.dest ? Math.max(0, Math.ceil(this.left)) : 0;
  }

  /** The district's own wording. */
  private get words(): DeliveryText {
    return TEXTS[this.core.district.index] ?? TEXTS[0]!;
  }

  talk(c: Character): Talk | null {
    if (c.key !== 'job') return null;
    const t = (k: StringKey) => this.core.t(k);
    const w = this.words;
    if (this.dest) return { text: t(w.hurry), button: null };
    const busy = this.core.modes.activity !== 'none';
    return { text: t(w.host), button: busy ? null : { id: 'delivery:open', label: t(w.job) } };
  }

  /** The goal line during a delivery (VR shows no seconds there: the lid does). */
  goal(): string {
    return this.core.xr ? this.core.t(this.words.goalVr) : this.core.t(this.words.goal, this.secondsLeft);
  }

  action(id: string): boolean {
    if (id === 'delivery:open') {
      if (this.core.modes.activity === 'none') this.overlays.open('fee');
      return true;
    }
    const m = /^fee:([0-2])$/.exec(id);
    if (!m) return false;
    const fee = Number(m[1]);
    const p = this.core.profile;
    // Check before taking the fee that a delivery can start at all: free hands, and a host here.
    const pat = npcIn(this.core.district, 'job');
    if (!pat || this.core.tour) {
      this.overlays.resume();
      return true;
    }
    if (!this.core.modes.canBegin()) {
      this.overlays.resume();
      this.core.toast(this.core.t('busyNow'), 3);
      return true;
    }
    if (!payFee(p, fee)) {
      this.core.toast(this.core.t('notEnough'), 3);
      this.core.audio.sfx('miss');
      return true;
    }
    this.overlays.resume();
    this.start(fee, pat.at);
    return true;
  }

  private start(fee: number, from: Spot2d): void {
    if (!this.core.modes.begin('delivery')) return;
    const d = this.core.district;
    this.dest = pickDestination(this.rng, from, this.core.layout.map, d.byMax);
    this.target = destinationWorld(this.dest);
    this.left = deliveryTime(this.dest.dPx, fee, d.fast);
    this.marker.position.set(this.target.x, 0, this.target.z);
    this.marker.visible = true;
    this.shownSecond = -1;
    this.holdBox();
    this.core.toast(this.core.t(this.words.start), 4);
    this.core.persist();
  }

  /** In VR the box rides in the off hand (it follows the controller); on desktop the HUD shows it. */
  private holdBox(): void {
    const c = this.core;
    if (!c.xr) {
      this.box.visible = false;
      return;
    }
    const carry = c.carryHand();
    const grip = c.controllers.hands[carry.hand].grip;
    if (this.box.parent !== grip) grip.add(this.box);
    // Under the controller when it is also the pointing hand (one-handed play), clear of the ray.
    if (carry.under) this.box.position.set(0, -0.08, 0.04);
    else this.box.position.set(0, 0.04, -0.12);
    this.box.visible = true;
  }

  /** The box shows only while a delivery runs in VR play (never in a battle or on the start screen). */
  syncBox(): void {
    this.box.visible = this.dest !== null && this.core.xr && this.core.modes.mode === 'play';
  }

  /** Counts down (only while playing in the city; menus and battles pause it, as in 2D). */
  update(dt: number): void {
    if (!this.dest) return;
    if (this.core.xr) this.holdBox();
    this.left -= dt;
    const h = this.core.head;
    if (Math.hypot(h.x - this.target.x, h.z - this.target.z) < ARRIVE_RADIUS) {
      applyDelivered(this.core.profile);
      this.core.toast(this.core.t('delivered'), 3);
      this.core.audio.sfx('coin');
      this.stop();
      return;
    }
    if (this.left <= 0) {
      this.core.toast(this.core.t(this.words.slow), 3);
      this.stop();
      return;
    }
    const s = this.secondsLeft;
    if (s !== this.shownSecond) {
      this.shownSecond = s;
      if (this.core.xr) this.lid.draw((p) => paintPizzaLid(p, String(s)));
      this.core.hud.setCarry(this.core.t(this.words.carry, s));
    }
  }

  private stop(): void {
    this.dest = null;
    this.marker.visible = false;
    this.box.visible = false;
    this.core.hud.setCarry(null);
    if (this.core.modes.activity === 'delivery') this.core.modes.end();
    this.core.persist();
    this.onEnd();
  }

  reset(): void {
    if (this.dest) {
      this.dest = null;
      this.marker.visible = false;
      this.box.visible = false;
      this.core.hud.setCarry(null);
      if (this.core.modes.activity === 'delivery') this.core.modes.end();
    }
  }

  refresh(): void {
    this.shownSecond = -1;
  }

  district(): void {
    this.reset();
  }
}
