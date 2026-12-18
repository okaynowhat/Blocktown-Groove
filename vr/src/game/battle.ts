import { Group, Mesh, Vector3, type Object3D } from 'three';
import type { AudioEngine } from '../audio/audio';
import type { Figure } from '../world/figure';
import { LANE_NAMES, adjSpeed, easeSpeed, generateChart, type Lane } from './chart';
import {
  battleEndTime, gradeOf, isWin, newBattleScore, pressLane, pressPair, sweepMisses, type BattleScore, type Grade, type Judgement,
} from './judge';
import type { RivalSpec, Twist } from './rivals';
import { BattleHud } from './battleHud';
import { paintResult } from '../app/worldPanels';
import { BattleView, padLayout, type PadLayout } from './battleView';
import { TOUCH_RADIUS, TOUCH_RELEASE } from './padLayout';
import type { StringKey } from '../i18n/strings';

/** Seconds an arrow is visible before it reaches its pad. */
const LEAD = 1.6;

export interface BattleResult {
  won: boolean;
  score: number;
  grade: Grade;
  bestCombo: number;
  perfects: number;
  hits: number;
  misses: number;
}

export interface BattleText {
  t(key: StringKey, ...args: (string | number)[]): string;
}

type Phase = 'off' | 'playing' | 'result';

/** The arrows of a room's "fast arrows" twist: the 2D speeds, 430 against 270 pixels a second. */
export const ROOM_FAST = 430 / 270;

/**
 * A dance room's twist (0.8.0; the 2D room `m`): fast arrows (a shorter, steady lead, never a jump),
 * mirrored lanes (the chart's lanes swapped left for right, as the 2D game does), or fading arrows
 * (in VR only a slight steady dimming, see BattleView.setDim). `hints` are shown before the first arrow.
 */
export interface RoomTwist {
  fast?: boolean;
  mirror?: boolean;
  dim?: boolean;
  hints?: readonly StringKey[];
  /** High-contrast arrows (the player's setting, 0.9.0): white arrows, told apart by direction. */
  contrast?: boolean;
}

/**
 * Calm battles (0.9.0): calm mode takes away what a battle only shows, never what it asks of the
 * player. A district's visual twist (Neon Night's dimming, Cloud Harbour's sway, Desert Circuit's
 * sand band, Volcano Valley's tint, Coral Deep's bubbles, Star Station's spin) and Frosty Harbour's
 * snow are off. What changes the play stays, so a score means the same with or without it and in a
 * shared room every player plays the same song: Lightning Hills' arrows that speed up with the
 * combo, and a room's fast or mirrored arrows (calmRoom). The chart is the same.
 */
export function calmRival(r: RivalSpec): RivalSpec {
  return { ...r, twist: null, gust: false };
}

/** A room twist's hints that only describe its dimming (taken away by calm battles). */
export const DIM_HINTS: readonly StringKey[] = ['mod3', 'roomVrFade'];

/**
 * A room's twist in a calm battle: its dimming is off (a visual effect) and so are the hints that
 * describe it; fast and mirrored arrows stay, with their hints, so the hints shown are exactly the
 * twists this player has.
 */
export function calmRoom(room: RoomTwist): RoomTwist {
  return { ...room, dim: false, hints: (room.hints ?? []).filter((k) => !DIM_HINTS.includes(k)) };
}

const local = new Vector3();

/** The score board stands this far ahead of where the battle started (metres). */
export const HUD_DIST = 2;
/** The gap left between the score board and a panel beside it, as seen from the eye (degrees). */
export const SIDE_GAP_DEG = 2;

/**
 * How far to the side (metres) a panel `sideHalf` wide (half its width) stands beside a score board
 * `boardHalf` wide, both HUD_DIST ahead, so that seen from the eye (the panel turned to face it)
 * its near edge stays SIDE_GAP_DEG clear of the board's edge, at every text size.
 */
export function sideX(boardHalf: number, sideHalf: number, dist = HUD_DIST): number {
  const edge = Math.atan2(boardHalf, dist) + (SIDE_GAP_DEG * Math.PI) / 180;
  let x = boardHalf;
  for (let i = 0; i < 400; i++) {
    if (Math.atan2(x, dist) - Math.atan2(sideHalf, Math.hypot(x, dist)) >= edge) return x;
    x += 0.01;
  }
  return x;
}

/** Half the width (metres, as grown by the text size) of the widest panel in a group (0 if none). */
function widestHalf(g: Object3D): number {
  let w = 0;
  for (const o of g.children) {
    const geo = (o as Mesh).geometry as { parameters?: { width?: number } } | undefined;
    if (o instanceof Mesh && geo?.parameters?.width) w = Math.max(w, geo.parameters.width * o.scale.x);
  }
  return w / 2;
}

/** Districts five to ten: the 2D hint, or VR's own where the 2D one speaks of flashing or shaking. */
const TWIST_HINT: Readonly<Record<Twist, StringKey>> = {
  strobe: 'strobeHintVr', sway: 'swayHint', storm: 'stormHint', quake: 'quakeHintVr', bubble: 'bubbleHint', spin: 'spinHint',
};

/**
 * The 2D hints for a rival's twists, shown before the first arrow (play.html lines 3247 to 3254):
 * double arrows, snow (VR's calm wording) and arrows that speed up.
 */
export function twistHints(r: RivalSpec): StringKey[] {
  const out: StringKey[] = [];
  if (r.dbl > 0) out.push('dblHint');
  if (r.gust) out.push('gustHintVr');
  if (r.adj) out.push('adjHint');
  if (r.twist) out.push(TWIST_HINT[r.twist]);
  return out;
}

/**
 * One dance battle against a rival: owns the chart, the judge state, the 3D track
 * and the score panel, and reports the result when the song ends.
 */
export class Battle {
  readonly group = new Group();
  readonly view = new BattleView();
  /**
   * Beside the score board, to its left and turned towards the player: where a dance room's own
   * scoreboard hangs during a room song (online play). Placed with the board when a battle starts.
   */
  readonly side = new Group();
  /** The same on the right of the score board: where a caption for a sound shows in a battle (0.9.0). */
  readonly sideRight = new Group();
  readonly hud = new BattleHud();
  /** The score board; it shows the result and its Continue button at the end. */
  readonly panel = this.hud.board;
  private phase: Phase = 'off';
  private score: BattleScore | null = null;
  private layout: PadLayout | null = null;
  private t0 = 0;
  private end = 0;
  private speed = 1;
  /** Arrows speed up with the combo (Lightning Hills); `fast` is the eased factor shown. */
  private adj = false;
  private fast = 1;
  /** The extra lines the battle's hint shows for this rival's twists. */
  private twists: StringKey[] = [];
  private feedback: Judgement | null = null;
  private feedbackAt = -10;
  private rivalNext = 0;
  private rivalName = '';
  private result: BattleResult | null = null;
  private resultLines: string[] = [];
  private mode: 'xr' | 'desktop' = 'desktop';
  /** For each hand, which pads it is currently touching (so a touch counts once). */
  private readonly inside = [[false, false, false, false], [false, false, false, false]];

  constructor(private readonly audio: AudioEngine, private readonly text: BattleText) {
    this.group.add(this.view.group, this.hud.group, this.side, this.sideRight);
    this.group.visible = false;
  }

  get active(): boolean {
    return this.phase !== 'off';
  }

  get showingResult(): boolean {
    return this.phase === 'result';
  }

  /** Battle time the player is hearing now. */
  time(): number {
    return this.audio.heardTime() - this.t0;
  }

  /** The score so far (a dance room shares it while the song plays). */
  get currentScore(): number {
    return this.score?.score ?? 0;
  }

  /** Upcoming notes for the test hook. */
  notes(): readonly { t: number; lane: number; state: number }[] {
    return this.score?.notes ?? [];
  }

  /**
   * Starts a battle in front of the player: (x, z) is where they stand, yaw where they face,
   * headY their eye height. trackLength is the free distance ahead for the rival and arrows.
   */
  start(rival: RivalSpec, figure: Figure, x: number, z: number, yaw: number, headY: number, trackLength: number, mode: 'xr' | 'desktop', room: RoomTwist = {}): void {
    // The 2D mirror twist: lane = 3 - lane (play.html startBattle), so scores stay comparable.
    const chart = room.mirror ? generateChart(rival).map((n) => ({ t: n.t, lane: (3 - n.lane) as Lane })) : generateChart(rival);
    this.rivalName = rival.name;
    this.mode = mode;
    this.score = newBattleScore(chart, rival.diff);
    this.layout = padLayout(mode, headY, trackLength);
    this.speed = (trackLength / LEAD) * (room.fast ? ROOM_FAST : 1);
    this.end = battleEndTime(chart);
    this.view.build(this.layout, chart.length, rival.gust, rival.twist);
    if (room.dim) this.view.setDim(0.85);
    this.view.contrast = !!room.contrast;
    this.adj = rival.adj;
    this.fast = 1;
    this.view.colorArrows(this.score.notes);
    this.group.position.set(x, 0, z);
    this.group.rotation.set(0, yaw, 0);
    this.group.visible = true;
    this.view.group.visible = true;
    const far = (this.layout.pads[1]?.z ?? -0.4) - trackLength;
    // About 2 m away and just above the line of sight, clear of the arrows below it.
    this.hud.group.position.set(0, headY + 0.3, -HUD_DIST);
    this.hud.group.rotation.set(-0.15, 0, 0);
    this.sideY = headY + 0.3;
    this.layoutSides();
    figure.group.position.set(0, 0, far - 0.7);
    figure.group.rotation.set(0, 0, 0);
    this.group.add(figure.group);
    this.audio.lockClock(true);
    // Times are in heard time, so a note lands when its beat is heard.
    this.t0 = this.audio.nextBarStart(1.2);
    this.phase = 'playing';
    this.pairGrace.lane = -1;
    this.rivalNext = 0;
    this.feedback = null;
    this.result = null;
    this.audio.setMusic('battle');
    for (const h of this.inside) h.fill(false);
    this.twists = [...twistHints(rival), ...(room.hints ?? [])];
    this.hud.prepare((k, ...a) => this.text.t(k, ...a), mode === 'xr', this.twists);
  }

  /** Pad centres in world space (for the test hook). */
  padsWorld(): Vector3[] {
    this.group.updateMatrixWorld();
    return (this.layout?.pads ?? []).map((p) => this.group.localToWorld(p.clone()));
  }

  /** One-handed play: a double arrow counts with one touch (set by the caller before start). */
  oneHand = false;
  private readonly pairGrace = { lane: -1, t: Number.NEGATIVE_INFINITY };

  /** A pad was hit (key, or controller touch). Returns the judgement for haptics. */
  press(lane: Lane): Judgement {
    if (this.phase !== 'playing' || !this.score) return 'empty';
    const j = this.oneHand ? pressPair(this.score, lane, this.time(), this.pairGrace) : pressLane(this.score, lane, this.time());
    if (j === 'perfect' || j === 'good') {
      this.view.glow(lane);
      this.audio.sfx('hit');
      this.setFeedback(j);
    }
    return j;
  }

  /**
   * Checks controller tips against the pads. hands[i] is a world position or null.
   * Calls onHit(handIndex, judgement) for every new touch.
   */
  touch(hands: readonly (Vector3 | null)[], onHit: (hand: number, j: Judgement) => void): void {
    if (this.phase !== 'playing' || !this.layout) return;
    const pads = this.layout.pads;
    for (let hi = 0; hi < hands.length; hi++) {
      const p = hands[hi];
      const flags = this.inside[hi];
      if (!flags) continue;
      if (!p) {
        flags.fill(false);
        continue;
      }
      local.copy(p);
      this.group.worldToLocal(local);
      for (let lane = 0; lane < pads.length; lane++) {
        const d = local.distanceTo(pads[lane]!);
        if (!flags[lane] && d < TOUCH_RADIUS) {
          flags[lane] = true;
          onHit(hi, this.press(lane as Lane));
        } else if (flags[lane] && d > TOUCH_RELEASE) {
          flags[lane] = false;
        }
      }
    }
  }

  /** Advances the battle. Returns the result once, on the frame the song ends. */
  private sideY = 1.5;

  /**
   * Beside the score board, left (a dance room's scoreboard) and right (a caption): each clear of
   * the board from the player's eye and turned to face them, from the sizes they have now (a text
   * size can change in a battle's menu, a caption can come and go).
   */
  layoutSides(): void {
    const board = this.hud.board.worldBox().w / 2;
    const l = sideX(board, widestHalf(this.side));
    const r = sideX(board, widestHalf(this.sideRight));
    this.side.position.set(-l, this.sideY, -HUD_DIST);
    this.side.rotation.set(0, Math.atan2(l, HUD_DIST), 0);
    this.sideRight.position.set(r, this.sideY, -HUD_DIST);
    this.sideRight.rotation.set(0, -Math.atan2(r, HUD_DIST), 0);
  }

  update(dt: number, figure: Figure): BattleResult | null {
    if (this.phase !== 'playing' || !this.score) return null;
    this.layoutSides();
    const t = this.time();
    if (sweepMisses(this.score, t) > 0) {
      this.audio.sfx('miss');
      this.setFeedback('miss');
    }
    this.danceRival(t, figure);
    // Lightning Hills: the arrows speed up with the combo, eased (see easeSpeed).
    if (this.adj) this.fast = easeSpeed(this.fast, adjSpeed(this.score.combo), dt);
    this.view.update(this.score.notes, t, this.speed * this.fast, dt);
    this.updateHud(t);
    if (t <= this.end) return null;
    return this.finish();
  }

  private danceRival(t: number, figure: Figure): void {
    const notes = this.score?.notes ?? [];
    while (this.rivalNext < notes.length && notes[this.rivalNext]!.t <= t) {
      const lane = (notes[this.rivalNext]!.lane + 1) % 4;
      figure.setPose(LANE_NAMES[lane] ?? 'up', t + this.t0);
      this.rivalNext++;
    }
    figure.update(t + this.t0);
  }

  private setFeedback(j: Judgement): void {
    this.feedback = j;
    this.feedbackAt = this.time();
  }

  private finish(): BattleResult {
    const s = this.score!;
    this.result = {
      won: isWin(s), score: s.score, grade: gradeOf(s.score, s.notes.length),
      bestCombo: s.bestCombo, perfects: s.perfects, hits: s.hits, misses: s.misses,
    };
    this.phase = 'result';
    this.view.group.visible = false;
    this.audio.lockClock(false);
    this.audio.setMusic('city');
    this.audio.sfx(this.result.won ? 'win' : 'miss');
    return this.result;
  }

  /** Shows the result panel. Lines are the rewards, worded by the caller. */
  showResult(lines: string[]): void {
    this.resultLines = lines;
    this.drawResult();
  }

  /** Redraws whatever the panel shows (after a language change). */
  refresh(): void {
    if (this.phase === 'result') this.drawResult();
    else if (this.phase === 'playing') this.hud.prepare((k, ...a) => this.text.t(k, ...a), this.mode === 'xr', this.twists);
  }

  /** Ends the battle and hands the rival figure back to the caller. */
  close(): void {
    this.phase = 'off';
    this.group.visible = false;
    this.audio.lockClock(false);
    this.audio.setMusic('city');
  }

  private updateHud(t: number): void {
    const s = this.score;
    if (!s) return;
    const word = this.feedback && t - this.feedbackAt < 0.6 ? this.feedback : '';
    const hint = t < (s.notes[0]?.t ?? 0) - 0.4;
    this.hud.update((k, ...a) => this.text.t(k, ...a), s.score, s.combo, s.meter, word === 'empty' ? '' : word, hint);
  }

  /** Texture uploads made by the score board so far (for the upload-budget test). */
  get hudUploads(): number {
    return this.hud.uploads;
  }

  private drawResult(): void {
    const r = this.result;
    if (!r) return;
    this.hud.setPlaying(false);
    this.panel.draw((p) => paintResult(p, (k, ...a) => this.text.t(k, ...a), { won: r.won, rival: this.rivalName, score: r.score, grade: r.grade, lines: this.resultLines }));
  }

}
