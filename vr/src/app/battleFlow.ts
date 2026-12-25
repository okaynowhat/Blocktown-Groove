import { DISTRICTS } from '../game/districts';
import { Vector3 } from 'three';
import { Battle, calmRival, calmRoom, type BattleResult, type RoomTwist } from '../game/battle';
import { findBattleSpot } from '../game/battleSpot';
import type { Lane } from '../game/chart';
import type { Judgement } from '../game/judge';
import { DESKTOP_PADS, TIP_OFFSET, VR_PADS } from '../game/padLayout';
import { applyBattleResult, type BattleMode } from '../game/progress';
import { isRivalId, rivalById, rivalWears, type RivalId, type RivalSpec } from '../game/rivals';
import { Figure } from '../world/figure';
import type { Handedness } from '../xr/controllers';
import type { Panel } from '../ui/panel';
import { ITEM_NAME } from '../i18n/itemNames';
import type { Cast, Character } from './cast';
import type { Core, Feature } from './core';

const tipL = new Vector3();
const tipR = new Vector3();
const touchHands: (Vector3 | null)[] = [null, null];

/**
 * A dance battle from start to result: picks a place with room (C13: the rival comes to the
 * player), runs the battle, applies the rewards and gives the rival back afterwards.
 */
export class BattleFlow implements Feature {
  readonly battle: Battle;
  private rival: RivalSpec | null = null;
  private who: Character | null = null;
  /** A rival from another district, met only for a Freeplay song: their figure is made for the battle and freed after it. */
  private guest: Figure | null = null;
  private mode: BattleMode = 'story';
  /** Called when a battle ends with its result applied (for the story and the HUD). */
  onResult: (rival: RivalSpec, mode: BattleMode, r: BattleResult, newBest: boolean) => void = () => undefined;
  /** Called when the battle is closed and play goes on, with the kind of battle it was. */
  onClosed: (mode: BattleMode) => void = () => undefined;
  /** Whether a battle of this kind may start now (not during DJ Zone's event, which needs the plaza). */
  canStart: (mode: BattleMode) => boolean = () => true;

  constructor(private readonly core: Core, private readonly cast: Cast) {
    this.battle = new Battle(core.audio, { t: (k, ...a) => core.t(k, ...a) });
    core.scene.add(this.battle.group);
    core.desktop.onLane = (lane) => {
      if (core.modes.mode === 'battle' && !core.overlay) this.battle.press(lane as Lane);
    };
  }

  get current(): RivalSpec | null {
    return this.rival;
  }

  get currentMode(): BattleMode {
    return this.mode;
  }

  /** Starts a battle against a rival, laid out where there is room. Returns false if there is none. */
  start(id: RivalId, mode: BattleMode, room: RoomTwist = {}): boolean {
    const c = this.core;
    if (c.modes.mode !== 'play' || !this.canStart(mode)) return false;
    const pads = c.xr ? VR_PADS : DESKTOP_PADS;
    const padDepth = Math.max(...pads.pads.map((p) => -p[2]));
    const spot = findBattleSpot(c.blocked, c.head.x, c.head.z, c.player.headYaw(), padDepth);
    if (!spot) {
      c.toast(c.t('noRoomToDance'), 4);
      return false;
    }
    const rival = rivalById(id);
    // In the story only the district's own rivals dance; Freeplay plays any beaten song anywhere, as
    // the 2D Freeplay does, and a rival from another district comes along just for the song.
    const who = this.cast.find(id);
    if (!who && mode === 'story') return false;
    const figure = who?.figure ?? this.makeGuest(rival);
    if (!figure) return false;
    this.rival = rival;
    this.mode = mode;
    this.who = who;
    if (who) who.busy = true;
    c.modes.to('battle');
    if (!c.xr) {
      c.player.yaw = spot.yaw;
      c.player.pitch = 0;
    }
    // Calm battles (0.9.0): the rival without its visual twist, a room without its dimming (and its hints).
    const set = c.profile.settings;
    const shown = set.calmBattles ? calmRival(this.rival) : this.rival;
    // One-handed play in VR: a double arrow counts with one touch (on a screen two keys are easy).
    this.battle.oneHand = c.xr && set.oneHand;
    const opts: RoomTwist = { ...(set.calmBattles ? calmRoom(room) : room), contrast: set.contrast };
    c.audio.song = DISTRICTS[rival.district]!.song;
    this.battle.start(shown, figure, c.head.x, c.head.z, spot.yaw, c.head.y, spot.track, c.xr ? 'xr' : 'desktop', opts);
    // The song's start has a caption (a solo battle and a room's song alike), beside the score board.
    c.caption?.('capStart');
    return true;
  }

  update(dt: number): void {
    if (this.core.xr) {
      touchHands[0] = this.tip('left', tipL);
      touchHands[1] = this.tip('right', tipR);
      this.battle.touch(touchHands, this.onPadHit);
    }
    const figure = this.who?.figure ?? this.guest;
    if (!figure) return;
    const result = this.battle.update(dt, figure);
    if (result) this.finish(result);
  }

  /** A light haptic pulse on the hand that hit a pad in time. */
  private readonly onPadHit = (hand: number, j: Judgement): void => {
    if (j === 'perfect' || j === 'good') this.core.controllers.pulse(hand === 0 ? 'left' : 'right', j === 'perfect' ? 0.6 : 0.35, 40);
  };

  /** Controller tip in world space: a little in front of the grip. */
  private tip(h: Handedness, out: Vector3): Vector3 | null {
    // A controller's tip, or a tracked hand's index fingertip (experimental hand tracking).
    return this.core.controllers.tip(h, out, TIP_OFFSET);
  }

  private finish(r: BattleResult): void {
    const rival = this.rival;
    if (!rival) return;
    const reward = applyBattleResult(this.core.profile, rival, this.mode, r.won, r.score, r.grade);
    this.onResult(rival, this.mode, r, reward.newBest);
    const lines: string[] = [];
    const t = (k: Parameters<Core['t']>[0], ...a: (string | number)[]) => this.core.t(k, ...a);
    if (reward.item) lines.unshift(t('gotItem', t(ITEM_NAME[reward.item])));
    if (reward.coins > 0) lines.push(t('coinsWon', reward.coins));
    if (reward.nodeBlock) lines.push(t('blockSent'));
    if (reward.newBest && this.mode !== 'story') lines.push(t('newBest'));
    if (this.mode === 'room' && !this.core.profile.done[rival.id]) lines.push(t('roomVrFun'));
    this.battle.showResult(lines);
    this.core.persist();
  }

  /** Ends the battle (after Continue, or when play ends) and sends the rival home. */
  close(): void {
    if (!this.battle.active) return;
    const mode = this.mode;
    this.battle.close();
    this.core.audio.song = this.core.district.song;
    if (this.who) this.cast.sendHome(this.who);
    this.guest?.dispose();
    this.guest = null;
    this.who = null;
    this.rival = null;
    if (this.core.modes.mode === 'battle') this.core.modes.to('play');
    this.core.desktop.clear();
    this.onClosed(mode);
  }

  reset(): void {
    this.close();
  }

  /** A rival's figure for a Freeplay song in another district, dressed as when you meet them. */
  private makeGuest(r: RivalSpec): Figure {
    this.guest = new Figure(r.look, rivalWears(r, this.core.profile.done[r.id]));
    this.core.scene.add(this.guest.group);
    return this.guest;
  }

  panels(out: Panel[]): void {
    if (this.battle.showingResult) out.push(this.battle.panel);
  }

  refresh(): void {
    this.battle.refresh();
  }

  action(id: string): boolean {
    if (id === 'battle:continue') {
      this.close();
      return true;
    }
    // A room's song starts only through the room (onlineFeature.ts), never from a button id.
    const m = /^battle:(story|free):(\w+)$/.exec(id);
    const rid = m?.[2];
    if (!m || !rid || !isRivalId(rid)) return false;
    this.start(rid, m[1] as BattleMode);
    return true;
  }
}
