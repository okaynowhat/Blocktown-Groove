/**
 * Downtown's six places (play.html lines 2236 to 2306) as hands-on toys: a panel for the place the
 * player is visiting, the props and "?" signs, the hut's big die, and the node key carried from
 * the node to the vault. The rules are in game/places.ts.
 *
 * A place's panel is an activity ('place'): no battle, event or delivery starts while it is open,
 * and no place opens while one of those runs. Carrying the node key is the activity 'key'.
 * Leaving play, switching player or taking the headset off loses nothing that was paid for: a
 * Lightning purchase that was paid is delivered at once, and the chest is only buried once the
 * player has seen the words and said so.
 */
import { Vector3, type Group } from 'three';
import { makeRng, type Rng } from '../core/rng';
import {
  CHEST, KIOSK, PLACES, placesIn, buryChest, chestWords, closeLane, codyHere, codyNo, codyYes, dieFace, digChest, finishSlowBuy, hutReward, hutRoll,
  isPlaceId, laneBuy, markTried, laneRefund, mineToday, newBoard, openLane, openVault, pickNote, placeById, startSlowBuy, stampOf,
  type Board, type PlaceId, type PlaceMsg, type PlaceWallet,
} from '../game/places';
import { corner2d, spotToWorld } from '../game/rivals';
import { COIN_CAP } from '../save/schema';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { BigDie, DIE_OFFSET, DIE_SIZE, PlaceSigns, buildKey } from '../world/placeProps';
import type { Cast, Character, Talk } from './cast';
import type { Core, Feature } from './core';
import { Placer, placePose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';
import { PLACE_TITLES, paintPlace, type PlaceView } from './placePanels';

/**
 * The panel closes when the player walks further than this from the place (metres): a metre more
 * than where Visit is offered, so swaying near the edge does not close it.
 */
export const LEAVE_RANGE = 5.5;
/** A hand this close to the die's centre rolls it (metres). */
export const DIE_TOUCH = 0.3;
/** The hand must move this far away before the die can be touched again. */
const DIE_RELEASE = 0.45;
/** The kiosk's progress bar is redrawn this many times during the wait (not every frame). */
const WAIT_STEPS = 6;
/** A hand this close to the node key hanging at the node takes it (metres). */
export const KEY_GRAB = 0.25;
/**
 * Where the key hangs, from the node's centre: on a short arm on the spawn side, at a child's hand
 * height, so a relaxed arm reaches it from the nearest place to stand (checked against padLayout's
 * CHILD in places.test.ts).
 */
export const KEY_HOOK = { x: -0.85, y: 0.95, z: 0.45 } as const;
const HANDS = ['left', 'right'] as const;
/** The die and the node key are drawn only within this distance (metres). */
const NEAR_DRAW = 15;
const near = (a: { x: number; z: number }, b: { x: number; z: number }, r: number) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;

const tip = new Vector3();
const TIP_OFFSET = 0.06;

type ChestMode = 'bury' | 'show' | 'dig' | 'sure';

export class PlacesFeature implements Feature {
  readonly panel = new Panel(PANEL_SIZES.place.widthM, PANEL_SIZES.place.heightM, PANEL_SIZES.place.pxPerM);
  readonly signs: PlaceSigns;
  readonly die: BigDie;
  private readonly keyAtNode: Group = buildKey();
  private readonly keyInHand: Group = buildKey();
  private readonly at = new Map<PlaceId, { x: number; z: number }>();
  /** The place being visited, or null. */
  open: PlaceId | null = null;
  msg: PlaceMsg | null = null;
  private rng: Rng = makeRng(Date.now() & 0xffff);
  // Per-visit state, as the 2D sp fields (play.html line 2311).
  private lastRoll = 0;
  private lastHit = false;
  private chestMode: ChestMode = 'bury';
  private words: number[] = [];
  private entry: number[] = [];
  private mineTurned = false;
  private nodeTurned = false;
  private waitLeft = 0;
  private waitStep = -1;
  private board: Board = { seed: 1, bad: 0, flip: 0 };
  private offer = 0;
  private answered = false;
  private dieArmed = true;
  private keyArmed = true;
  /** The node key is being carried (from the node to the vault). */
  carryingKey = false;
  /** The node, where its key hangs. */
  private readonly nodeAt = { x: 0, z: 0 };

  constructor(private readonly core: Core, private readonly cast: Cast) {
    for (const p of PLACES) this.at.set(p.id, spotToWorld(corner2d(...p.corner)));
    const hut = this.where('hut');
    this.die = new BigDie(hut.x + DIE_OFFSET.x, hut.z + DIE_OFFSET.z);
    this.signs = new PlaceSigns(PLACES.map((p) => ({ id: p.id, ...this.where(p.id), keeper: p.keeper !== null })));
    this.keyInHand.visible = false;
    this.panel.visible = false;
    core.scene.add(this.die.mesh, this.signs.mesh, this.keyAtNode, this.panel.mesh);
    this.district();
  }

  /** The places of the district on show (all six in Downtown, Cody alone in most others). */
  private readonly here = new Set<PlaceId>();

  /**
   * Another district: only its places are there (spotOn), and the node key hangs at the node,
   * wherever the player has put it, but only in Downtown (the 2D keysOf counts the node key only
   * when the node stands in Downtown, play.html line 2272).
   */
  district(): void {
    this.close();
    this.here.clear();
    for (const p of placesIn(this.core.district.index)) this.here.add(p.id);
    for (const p of PLACES) this.signs.show(p.id, this.here.has(p.id));
    this.nodeMoved();
  }

  /** The node stands somewhere else now: its key's hook goes with it, on a side with open ground. */
  nodeMoved(): void {
    const node = this.core.layout.node;
    if (!node) return;
    Object.assign(this.nodeAt, { x: node.x * 2 + 1, z: node.y * 2 + 1 });
    // The street-facing side at the node's first place; elsewhere the first of the four sides that is open.
    const sides = [[KEY_HOOK.x, KEY_HOOK.z], [-KEY_HOOK.x, KEY_HOOK.z], [KEY_HOOK.x, -KEY_HOOK.z], [-KEY_HOOK.x, -KEY_HOOK.z]] as const;
    const side = sides.find(([dx, dz]) => !this.core.solidAt(this.nodeAt.x + dx * 1.6, this.nodeAt.z + dz * 1.6)) ?? sides[0];
    this.keyAtNode.position.set(this.nodeAt.x + side[0], KEY_HOOK.y, this.nodeAt.z + side[1]);
  }

  /** Is the node key's hook in this district (Downtown, with the node standing in it)? */
  private get hookHere(): boolean {
    return this.core.district.index === 0 && this.core.layout.node !== null && !this.core.tour;
  }

  private where(id: PlaceId): { x: number; z: number } {
    const p = this.at.get(id);
    if (!p) throw new Error(`no place ${id}`);
    return p;
  }

  /** The player's data the rules change (the profile itself: it has every field of a wallet). */
  private get wallet(): PlaceWallet {
    return this.core.profile;
  }

  /** Copycat Cody is in town once a day, until answered (the 2D spotOn, play.html line 2310). */
  codyIsHere(): boolean {
    return this.core.hasProfile && (codyHere(this.core.profile.fun, this.day()) || (this.open === 'cody'));
  }

  /** What a place's keeper or sign offers: its name and a Visit button while nothing else runs. */
  talk(c: Character): Talk | null {
    if (!isPlaceId(c.key)) return null;
    const id = c.key;
    const t = (k: Parameters<Core['t']>[0], ...a: (string | number)[]) => this.core.t(k, ...a);
    const title = t(PLACE_TITLES[id]);
    const a = this.core.modes.activity;
    const free = a === 'none' || (a === 'key' && id === 'vault');
    const text = placeById(id).keeper ? `${placeById(id).keeper?.name ?? ''}: ${title}` : title;
    return { text, button: free ? { id: `place:open:${id}`, label: t('prSpot', title) } : null };
  }

  // ---------- opening and closing ----------

  private readonly placer = new Placer();
  private readonly placeFn: PlaceFn = (e, b, side, out) => {
    const id = this.open;
    if (id) placePose(e, this.where(id), b, placeById(id).keeper !== null, this.core.solidAt, out, side);
  };

  private openPlace(id: PlaceId): void {
    const m = this.core.modes;
    if (id === 'cody' && !this.codyIsHere()) return;
    // The node key comes along to the vault (the activity changes from 'key' to 'place').
    if (m.activity === 'key' && id === 'vault') m.end();
    if (!m.begin('place')) return;
    this.open = id;
    this.placer.reset();
    this.msg = null;
    this.lastRoll = 0;
    this.chestMode = this.core.save.chest ? 'dig' : 'bury';
    this.words = [];
    this.entry = [];
    this.mineTurned = false;
    this.nodeTurned = false;
    this.waitLeft = 0;
    this.answered = false;
    this.offer = Math.floor(this.rng() * 3);
    if (id === 'board') this.board = newBoard(this.rng);
    this.cast.quietTalk = id;
    this.panel.visible = true;
    this.redraw();
  }

  /**
   * Closes the panel. A paid Lightning purchase is delivered; the node key stays in the hand if it
   * was not used.
   */
  close(): void {
    if (!this.open) return;
    if (this.waitLeft > 0) this.settleWait();
    const wasCody = this.open === 'cody';
    this.open = null;
    this.panel.visible = false;
    this.cast.quietTalk = null;
    const m = this.core.modes;
    if (m.activity === 'place') m.end();
    if (this.carryingKey && m.mode === 'play') m.begin('key');
    if (wasCody) this.cast.refresh();
    this.core.persist();
  }

  private settleWait(): void {
    this.waitLeft = 0;
    this.wallet.fun.paid = 0;
    this.say(finishSlowBuy(this.wallet));
    markTried(this.wallet.fun, 'kiosk');
  }

  private say(m: PlaceMsg | null): void {
    if (m) this.msg = m;
    const p = this.core.profile;
    p.coins = Math.min(COIN_CAP, p.coins);
  }

  // ---------- the node key ----------

  /**
   * Today for the places, as the 2D today(), except that the day never goes back: a clock set
   * earlier counts as the latest day this player has seen (so daily limits cannot be reset).
   */
  day(): number {
    const f = this.core.profile.fun;
    f.maxDay = Math.max(f.maxDay, this.core.today());
    return f.maxDay;
  }

  /** The node key can be taken when the vault has not been opened today and nothing else runs. */
  keyAvailable(): boolean {
    const c = this.core;
    return c.hasProfile && this.hookHere && !this.carryingKey && c.modes.activity === 'none' && c.profile.fun.vault !== this.day();
  }

  /** What the node panel offers for the key: take it, put it back, or nothing. */
  keyOffer(): 'take' | 'back' | null {
    if (this.carryingKey) return 'back';
    return this.keyAvailable() ? 'take' : null;
  }

  takeKey(): void {
    if (!this.keyAvailable() || !this.core.modes.begin('key')) return;
    this.carryingKey = true;
    this.keyArmed = false;
    this.core.hud.setCarry(this.core.t('carryKey'), 'key');
  }

  /** Hangs the key back on its hook at the node (the player changed their mind). */
  putKeyBack(): void {
    if (!this.carryingKey) return;
    this.keyArmed = false;
    this.dropKey();
  }

  /** The key goes back to the node (put back, used at the vault, or play stopped). */
  private dropKey(): void {
    if (this.carryingKey) this.core.hud.setCarry(null);
    this.carryingKey = false;
    if (this.core.modes.activity === 'key') this.core.modes.end();
  }

  // ---------- actions ----------

  action(id: string): boolean {
    if (!id.startsWith('place:') && id !== 'node:key' && id !== 'node:keyBack') return false;
    if (id === 'node:key') {
      this.takeKey();
      return true;
    }
    if (id === 'node:keyBack') {
      this.putKeyBack();
      return true;
    }
    const parts = id.split(':');
    if (parts[1] === 'open') {
      const p = parts[2] ?? '';
      // Only a place of the district on show, and never on a tour (spotOn).
      if (isPlaceId(p) && this.here.has(p) && !this.core.tour) this.openPlace(p);
      return true;
    }
    if (parts[1] === 'close') {
      this.close();
      return true;
    }
    if (!this.open || parts[1] !== this.open) return true;
    const act = parts[2] ?? '';
    const day = this.day();
    const w = this.wallet;
    const f = w.fun;
    if (this.open === 'hut' && act === 'roll') this.roll();
    else if (this.open === 'chest') this.chestAction(act, Number(parts[3]));
    else if (this.open === 'vault') {
      if (act === 'mine') this.mineTurned = true;
      else if (act === 'node' && this.carryingKey) this.nodeTurned = true;
      else if (act === 'open') {
        const m = openVault(w, day, (this.mineTurned ? 1 : 0) + (this.nodeTurned ? 1 : 0));
        if (m.key === 'vaultNeed') m.key = 'vaultNeedVr';
        // Opened, or already empty today: either way the node key is no longer needed.
        if (m.key === 'vaultDone' && this.carryingKey) m.key = 'vaultDoneKey';
        this.say(m);
        if (m.ok || m.key === 'vaultDoneKey') {
          this.dropKey();
          this.mineTurned = false;
          this.nodeTurned = false;
        }
      }
    } else if (this.open === 'kiosk' && this.waitLeft <= 0) {
      if (act === 'buy') {
        if (f.lane >= 0) this.say(laneBuy(w));
        else {
          const m = startSlowBuy(w);
          if (m) this.say(m);
          else {
            // Paid: saved at once, so the blocks come even if the page closes during the wait.
            f.paid = 1;
            this.msg = null;
            this.waitLeft = KIOSK.waitS;
            this.waitStep = -1;
          }
        }
      } else if (act === 'lane') this.say(f.lane >= 0 ? closeLane(w) : openLane(w));
    } else if (this.open === 'board' && act === 'pick') {
      const m = pickNote(w, day, this.board, Number(parts[3]));
      this.say(m);
      // A new board after every pick, right or wrong (VR): a wrong guess cannot be followed by
      // trying the other notes, so the stamps have to be compared.
      this.board = newBoard(this.rng);
    } else if (this.open === 'cody' && !this.answered) {
      if (act === 'no') this.say(codyNo(f, day));
      else if (act === 'yes') {
        const r = codyYes(w, day, this.offer, this.core.save.chest !== null);
        if (r.takeChest) this.core.save.chest = null;
        // The prize trick gets its own closing line (VR): the 2D one is about doubling money.
        if (this.offer === 2) r.msg.key = 'codyYesP';
        this.say(r.msg);
      }
      this.answered = true;
    }
    const m = this.msg;
    if (m && (m.ok || m.key === 'hutMiss') && m.key !== 'laneOpened' && m.key !== 'laneClosed') markTried(f, this.open);
    this.core.audio.sfx(this.msg?.ok === false ? 'miss' : 'block');
    this.core.persist();
    this.onChanged();
    this.redraw();
    return true;
  }

  /** Where the node key hangs (world space). */
  keyHookWorld(): Vector3 {
    return this.keyAtNode.position.clone();
  }

  /** For the test hook: which note is forged, and which trick Cody tries. */
  get testInfo(): { boardBad: number; boardSeed: number; offer: number; keyInHand: boolean } {
    return { boardBad: this.board.bad, boardSeed: this.board.seed * 10 + this.board.bad + this.board.flip * 1000, offer: this.offer, keyInHand: this.keyInHand.visible && this.keyInHand.parent !== null };
  }

  /** Called after anything that may change coins, blocks or the node (the HUD and the node update). */
  onChanged: () => void = () => undefined;

  private roll(): void {
    if (this.die.tumbling) return;
    const m = hutRoll(this.wallet, this.day(), dieFace(this.rng()));
    this.say(m);
    if (m.key === 'hutTired') return;
    this.lastRoll = m.args[0] ?? 0;
    this.lastHit = m.ok;
    this.die.roll(1 + Math.floor(this.rng() * 3), 1 + Math.floor(this.rng() * 3));
    if (this.core.xr) {
      const h = this.core.pointerHand();
      if (h) this.core.controllers.pulse(h, 0.3, 40);
    }
  }

  private chestAction(act: string, n: number): void {
    const save = this.core.save;
    const w = this.wallet;
    if (act === 'bury' && this.chestMode === 'bury') {
      if (w.coins < CHEST.cost) this.say({ ok: false, key: 'notEnough', args: [] });
      else {
        // The words are shown first; the coins go in when the player says they have them.
        this.words = chestWords(this.rng);
        this.chestMode = 'show';
        this.msg = null;
      }
    } else if (act === 'noted' && this.chestMode === 'show') {
      this.msg = null;
      if (save.chest) {
        // Another tab buried a chest meanwhile: never bury over it.
        this.chestMode = 'dig';
        this.say({ ok: false, key: 'chestTaken', args: [] });
      } else {
        const r = buryChest(w, [this.words[0] ?? 0, this.words[1] ?? 0, this.words[2] ?? 0, this.words[3] ?? 0]);
        if ('w' in r) {
          save.chest = r;
          this.chestMode = 'dig';
          markTried(w.fun, 'chest');
        } else {
          this.chestMode = 'bury';
          this.say(r);
        }
      }
      this.words = [];
    } else if (act === 'word' && this.chestMode === 'dig' && this.entry.length < CHEST.words && n >= 0 && n < CHEST.choices) this.entry.push(n);
    else if (act === 'clear') this.entry = [];
    else if (act === 'dig' && this.chestMode === 'dig' && save.chest) {
      const m = digChest(w, save.chest, this.entry);
      this.say(m);
      this.entry = [];
      if (m.ok) {
        save.chest = null;
        this.chestMode = 'bury';
      }
    } else if (act === 'give' && save.chest) this.chestMode = 'sure';
    else if (act === 'keep') this.chestMode = 'dig';
    else if (act === 'giveSure' && save.chest) {
      save.chest = null;
      this.chestMode = 'bury';
      this.say({ ok: false, key: 'chestGone', args: [] });
    }
  }

  // ---------- drawing and the frame ----------

  private view(): PlaceView | null {
    const id = this.open;
    if (!id) return null;
    const p = this.core.profile;
    const day = this.day();
    if (id === 'hut') {
      const m = mineToday(p.fun, day);
      return { kind: 'hut', target: m.t, left: m.left, pay: hutReward(p.node.height), roll: this.lastRoll, hit: this.lastHit, xr: this.core.xr };
    }
    if (id === 'chest') {
      if (this.chestMode === 'show') return { kind: 'chest', mode: 'show', words: this.words };
      if (this.chestMode === 'dig') return { kind: 'chest', mode: 'dig', entry: this.entry };
      if (this.chestMode === 'sure') return { kind: 'chest', mode: 'sure' };
      return { kind: 'chest', mode: 'bury', canPay: p.coins >= CHEST.cost };
    }
    if (id === 'vault') return { kind: 'vault', mine: this.mineTurned, node: this.nodeTurned, carrying: this.carryingKey, opened: p.fun.vault === day };
    if (id === 'kiosk') return { kind: 'kiosk', lane: p.fun.lane, refund: laneRefund(p.fun.lane), wait: this.waitLeft > 0 ? 1 - this.waitLeft / KIOSK.waitS : 0 };
    if (id === 'board') return { kind: 'board', real: stampOf(this.board.seed, -1, []), notes: [0, 1, 2].map((j) => stampOf(this.board.seed, j === this.board.bad ? this.board.flip : -1, [])) };
    return { kind: 'cody', offer: this.offer, answered: this.answered };
  }

  redraw(): void {
    const id = this.open;
    const v = this.view();
    if (!id || !v) return;
    this.panel.draw((pt) => paintPlace(pt, (k, ...a) => this.core.t(k, ...a), id, v, this.msg));
  }

  update(dt: number): void {
    const c = this.core;
    this.die.update(dt);
    const showKey = c.hasProfile && this.hookHere && c.profile.fun.vault !== this.day() && !this.carryingKey;
    // In VR a hand at the hook takes the key, and brings it back there; it must move away in between.
    if (c.xr && c.hasProfile && c.modes.mode === 'play') {
      const d = this.hookHere || this.carryingKey ? this.nearestHand(this.keyAtNode.position) : Infinity;
      if (d > KEY_GRAB + 0.2) this.keyArmed = true;
      else if (d < KEY_GRAB && this.keyArmed) {
        if (this.carryingKey) this.putKeyBack();
        else if (this.keyAvailable()) this.takeKey();
      }
    }
    // Small things far away are not drawn (each would cost a draw call for a few pixels).
    this.keyAtNode.visible = showKey && near(c.head, this.keyAtNode.position, NEAR_DRAW);
    this.die.mesh.visible = this.here.has('hut') && (this.die.tumbling || near(c.head, this.die.mesh.position, NEAR_DRAW));
    this.signs.show('cody', this.here.has('cody') && this.codyIsHere());
    this.holdKey();
    const id = this.open;
    if (!id) return;
    const h = c.head;
    const at = this.where(id);
    if (Math.hypot(h.x - at.x, h.z - at.z) > LEAVE_RANGE || c.modes.mode !== 'play') {
      this.close();
      return;
    }
    placePanel(this.panel, this.placer, h, this.placeFn);
    if (id === 'hut' && c.xr) this.touchDie();
    if (this.waitLeft > 0) {
      this.waitLeft = Math.max(0, this.waitLeft - dt);
      if (this.waitLeft === 0) {
        this.settleWait();
        this.core.audio.sfx('coin');
        this.core.persist();
        this.onChanged();
        this.redraw();
      } else {
        const step = Math.floor((1 - this.waitLeft / KIOSK.waitS) * WAIT_STEPS);
        if (step !== this.waitStep) {
          this.waitStep = step;
          this.redraw();
        }
      }
    }
  }

  /** Distance from the nearer controller tip to a point (Infinity with no controller). */
  private nearestHand(p: Vector3): number {
    let nearest = Infinity;
    for (const hand of HANDS) {
      if (!this.core.controllers.tip(hand, tip, TIP_OFFSET)) continue;
      nearest = Math.min(nearest, tip.distanceTo(p));
    }
    return nearest;
  }



  /** In VR a hand touching the big die rolls it; it must be taken away before the next roll. */
  private touchDie(): void {
    const nearest = this.nearestHand(this.die.mesh.position);
    if (nearest < DIE_TOUCH + DIE_SIZE / 2 && this.dieArmed) {
      this.dieArmed = false;
      this.action('place:hut:roll');
    } else if (nearest > DIE_RELEASE + DIE_SIZE / 2) this.dieArmed = true;
  }

  /** The node key rides in the other hand in VR; on desktop the HUD says it is carried. */
  private holdKey(): void {
    const c = this.core;
    const show = this.carryingKey && c.xr && c.modes.mode === 'play';
    if (show) {
      const carry = c.carryHand();
      const grip = c.controllers.hands[carry.hand].grip;
      if (this.keyInHand.parent !== grip) grip.add(this.keyInHand);
      // Under the controller when it is also the pointing hand (one-handed play), clear of the ray.
      if (carry.under) this.keyInHand.position.set(0, -0.08, 0.04);
      else this.keyInHand.position.set(0, 0.03, -0.1);
    }
    this.keyInHand.visible = show;
  }

  reset(): void {
    this.close();
    this.dropKey();
  }

  refresh(): void {
    // A purchase paid before the page closed (or another player was chosen) is delivered now.
    if (this.core.hasProfile && this.core.profile.fun.paid === 1 && this.waitLeft <= 0) {
      this.settleWait();
      this.core.toast(this.core.t('laneSlow'), 3);
      this.core.persist();
      this.onChanged();
    }
    if (this.carryingKey) this.core.hud.setCarry(this.core.t('carryKey'), 'key');
    this.redraw();
  }

  panels(out: Panel[]): void {
    if (this.open && this.core.modes.mode === 'play') out.push(this.panel);
  }
}
