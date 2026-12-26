/**
 * The Block Academy in VR: an open-air classroom at Professor Block's spot in Downtown. A large
 * board shows one page at a time. It is placed once when it opens (classroomPose: about 1.75 m from
 * the eye, beside Block so he stands visibly next to it, in plain view) and then stays where it
 * is, like a real board; it jumps to a new place only when the player walks or teleports away
 * from where it was placed. In VR a small table with a big round GO button is put within reach,
 * between the player and the board, when a lesson starts and whenever the board moves. The rules
 * are in game/academy.ts; the pages in academyPanels.ts.
 *
 * The board being open is an activity ('lesson') in the mode machine, like a place: no battle,
 * event, delivery, place, node key or building while it is open, and it does not open while one
 * of those runs. The city stays alive (nothing is paused); menus and the headset coming off pause
 * as everywhere else. A lesson can be left at any page: progress is only ever written when a
 * question is answered right, so nothing is lost and nothing is paid twice.
 */
import { CylinderGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { makeRng, type Rng } from '../core/rng';
import {
  COURSES, LessonRun, firstOpenCourse, lessonOpen, totalDone, courseLocked, type Rewards,
} from '../game/academy';
import { spotToWorld } from '../game/rivals';
import { npcIn } from '../game/districts';
import type { StringKey } from '../i18n/strings';
import { GeometryBuilder } from '../render/geometry';
import { blockyMaterial } from '../render/materials';
import { COIN_CAP } from '../save/schema';
import { Panel } from '../ui/panel';
import { BOARD_TEX_SCALE, PANEL_SIZES } from '../ui/panelSizes';
import type { Cast, Character, Talk } from './cast';
import type { Core, Feature } from './core';
import { paintLesson, paintList, pageOf } from './academyPanels';
import { Placer, classroomNeedsMove, classroomPose, tableSpot, TABLE_HALF, type PlaceFn, type TableSpot } from './placement';
import { placePanel } from './panelPlace';

/** The board closes when the player walks further than this from Professor Block (metres). */
export const ACADEMY_LEAVE = 5.5;
/** A hand tip this close to the GO button presses it (metres); that hand must move this far away before it presses again. */
export const GO_TOUCH = 0.12;
export const GO_RELEASE = 0.22;
/**
 * GO and Next turn at most one page in this time (seconds), whichever way they are pressed
 * (plate, A button, trigger on the board, E): the 2D lesNext() has a 250 ms guard.
 */
export const GO_COOLDOWN = 0.3;
const COURSE_LOCKED: readonly StringKey[] = ['acadLocked', 'course2Locked', 'course3Locked', 'course4Locked', 'course5Locked', 'course6Locked'];

const spot: TableSpot = { x: 0, y: 0, z: 0, yaw: 0 };
const tip = new Vector3();
const plateAt = new Vector3();
const tips = [new Vector3(), new Vector3()];
const HANDS = ['left', 'right'] as const;

export class AcademyFeature implements Feature {
  readonly board = new Panel(PANEL_SIZES.board.widthM, PANEL_SIZES.board.heightM, PANEL_SIZES.board.pxPerM, { texScale: BOARD_TEX_SCALE });
  /** The small table with the GO button, placed in front of the player when a lesson starts. */
  readonly table = new Group();
  private readonly plate: Mesh;
  /** Where Professor Block stands in the district on show (Frosty Harbour and Lightning Hills have him too; the Shore does not). */
  private at = { x: 0, z: 0 };
  private rng: Rng = makeRng(Date.now() & 0xffff);
  open = false;
  course = 0;
  run: LessonRun | null = null;
  note = false;
  reward: Rewards | null = null;
  msg: StringKey | null = null;
  /** Where the eye was when the board was placed (it moves only when the player does). */
  private readonly placedFrom = { x: 0, z: 0 };
  /** Each hand must have left the plate before it can press it (so placing it never presses it). */
  private readonly armed = { left: false, right: false };
  private pressT = 0;
  private goCool = 0;
  /** What the board shows now, so an action that changes nothing on it does not repaint and upload it. */
  private painted = '';

  constructor(
    private readonly core: Core,
    private readonly cast: Cast,
  ) {
    this.district();
    const g = new GeometryBuilder();
    g.box(-TABLE_HALF.x, -0.06, -TABLE_HALF.z, TABLE_HALF.x, 0, TABLE_HALF.z, '#5c3a21');
    g.box(-0.04, -1.2, -0.04, 0.04, -0.06, 0.04, '#3a2416');
    this.table.add(new Mesh(g.build(), blockyMaterial));
    this.plate = new Mesh(new CylinderGeometry(0.08, 0.08, 0.04, 20), new MeshBasicMaterial({ color: '#f7931a' }));
    this.plate.position.y = 0.02;
    this.table.add(this.plate);
    this.table.visible = false;
    this.board.visible = false;
    core.scene.add(this.board.mesh, this.table);
  }

  private t(k: StringKey, ...a: (string | number)[]): string {
    return this.core.t(k, ...a);
  }

  /** Professor Block offers the academy while nothing else runs. */
  talk(c: Character): Talk | null {
    if (c.key !== 'acad') return null;
    const free = this.core.modes.activity === 'none';
    const text = `${c.name}: ${this.t('acadT')}`;
    // While something else runs, say why the academy does not open instead of showing nothing.
    return free ? { text, button: { id: 'acad:open', label: this.t('prAcad') } } : { text: `${text}. ${this.t('busyNow')}`, button: null };
  }

  /** Called after anything that changes coins or pieces (the HUD, the wardrobe and the figures update). */
  onChanged: () => void = () => undefined;

  // ---------- opening, closing, lessons ----------

  private openBoard(): void {
    if (!this.core.modes.begin('lesson')) return;
    this.open = true;
    this.course = firstOpenCourse(this.core.profile.acad);
    this.run = null;
    this.msg = null;
    this.board.visible = true;
    this.cast.quietTalk = 'acad';
    this.placeBoard();
    this.redraw();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.run = null;
    this.board.visible = false;
    this.table.visible = false;
    this.cast.quietTalk = null;
    this.painted = '';
    if (this.core.modes.activity === 'lesson') this.core.modes.end();
    this.core.persist();
  }

  private startLesson(i: number): void {
    const done = this.core.profile.acad;
    if (courseLocked(done, this.course)) {
      this.msg = COURSE_LOCKED[this.course] ?? 'acadLocked';
      return;
    }
    if (!lessonOpen(done, this.course, i)) {
      this.msg = 'acadLocked';
      return;
    }
    this.run = new LessonRun(this.course, i, this.rng);
    this.note = false;
    this.reward = null;
    this.msg = null;
    this.goCool = 0;
    this.placeTable();
  }

  /** Puts the board beside Professor Block, in plain view of where the player stands now (and the table with it). */
  private readonly placer = new Placer();
  private readonly placeFn: PlaceFn = (e, b, _side, out) => {
    classroomPose(e, this.at, b, this.core.solidAt, out);
  };

  /** The text size changed: an open board is placed again for its new size (review N3). */
  refit(): void {
    if (this.open) this.placeBoard();
  }

  private placeBoard(): void {
    const c = this.core;
    const h = c.head;
    // Placed once (not followed): a fresh placement each time.
    this.placer.reset();
    placePanel(this.board, this.placer, h, this.placeFn);
    this.board.mesh.updateMatrixWorld();
    this.placedFrom.x = h.x;
    this.placedFrom.z = h.z;
    if (this.run) this.placeTable();
  }

  /**
   * The GO table goes between the player and the board, within reach, clear of walls and of the
   * hands (a hand at the plate must first leave it before it can press). With no clear spot there
   * is no table: the board's buttons do everything.
   */
  private placeTable(): void {
    const c = this.core;
    const h = c.head;
    this.armed.left = false;
    this.armed.right = false;
    let n = 0;
    for (const hand of HANDS) {
      const t = tips[n];
      if (t && c.controllers.tip(hand, t)) n++;
    }
    const mainHand = c.hasProfile && c.profile.settings.hand === 'left' ? -1 : 1;
    const yaw = Math.atan2(this.board.mesh.position.x - h.x, this.board.mesh.position.z - h.z);
    const ok = tableSpot(h, yaw, mainHand, tips.slice(0, n), c.solidAt, spot);
    this.table.position.set(spot.x, spot.y, spot.z);
    this.table.rotation.y = spot.yaw;
    this.table.visible = ok && c.xr;
  }

  private applyReward(r: Rewards | null): void {
    if (!r) return;
    this.reward = r;
    const p = this.core.profile;
    p.coins = Math.min(COIN_CAP, p.coins);
    if (r.coins > 0) {
      this.core.persist();
      this.onChanged();
    }
  }

  action(id: string): boolean {
    if (!id.startsWith('acad:')) return false;
    const [, act, arg] = id.split(':');
    const n = Number(arg);
    if (act === 'open') {
      this.openBoard();
      return true;
    }
    if (!this.open) return true;
    const p = this.core.profile;
    const run = this.run;
    if (act === 'close') this.close();
    else if (act === 'tab' && n >= 0 && n < COURSES.length) {
      this.course = n;
      this.msg = null;
    } else if (act === 'lesson') this.startLesson(n);
    else if (act === 'back') {
      this.run = null;
      this.table.visible = false;
    } else if (run) this.lessonAction(run, act ?? '', n, p);
    this.redraw();
    return true;
  }

  private lessonAction(run: LessonRun, act: string, n: number, p: Core['profile']): void {
    if (act === 'go') {
      // One page at a time, however many ways GO was pressed at once.
      if (this.goCool > 0) return;
      this.goCool = GO_COOLDOWN;
      this.applyReward(run.next(p));
      if (run.finished) {
        this.run = null;
        this.table.visible = false;
      }
    } else if (act === 'opt') this.applyReward(run.pick(p, n));
    else if (act === 'fee') run.pickFee(n);
    else if (act === 'scam') run.pickScam(n);
    else if (act === 'diff') run.pickDiff(n);
    else if (act === 'prev') run.prev();
    else if (act === 'reread') run.reread();
    else if (act === 'note') this.note = true;
    else if (act === 'noteBack') this.note = false;
    // The 2D game's sound for what just happened, if any (one sound, never two).
    if ((act === 'go' || act === 'opt') && run.sound) this.core.audio.sfx(run.sound);
  }

  /** The page shows a GO or Next that the hand (or E on desktop) may press. */
  goAllowed(): boolean {
    const run = this.run;
    if (!this.open || !run) return false;
    const page = pageOf(run, this.note);
    return page === 'story' || page === 'mini' || page === 'done';
  }

  redraw(): void {
    if (!this.open || !this.core.hasProfile) return;
    const t = (k: StringKey, ...a: (string | number)[]) => this.core.t(k, ...a);
    const run = this.run;
    const xr = this.core.xr;
    const key = run
      ? JSON.stringify([this.core.t('acadT'), xr, run.c, run.i, run.step, run.wrong, run.sel, run.doneNow, this.note, this.reward, run.spec.mini ? run.m[run.spec.mini] : 0])
      : JSON.stringify([this.core.t('acadT'), this.course, this.core.profile.acad, this.msg]);
    if (key === this.painted) return;
    this.painted = key;
    if (run) this.board.draw((pt) => paintLesson(pt, t, { run, note: this.note, reward: this.reward, xr }));
    else this.board.draw((pt) => paintList(pt, t, { course: this.course, done: this.core.profile.acad, msg: this.msg }));
  }

  update(dt: number): void {
    if (!this.open) return;
    const c = this.core;
    const h = c.head;
    if (Math.hypot(h.x - this.at.x, h.z - this.at.z) > ACADEMY_LEAVE || c.modes.mode !== 'play') {
      this.close();
      return;
    }
    if (classroomNeedsMove(h, this.placedFrom)) this.placeBoard();
    this.goCool = Math.max(0, this.goCool - dt);
    if (this.pressT > 0) {
      this.pressT = Math.max(0, this.pressT - dt);
      this.plate.position.y = this.pressT > 0 ? 0.005 : 0.02;
    }
    if (c.xr && this.table.visible) this.touchGo();
  }

  /** In VR a hand on the big round button presses GO (or Next); that hand must be lifted before it presses again. */
  private touchGo(): void {
    const c = this.core;
    const plate = this.plate.getWorldPosition(plateAt);
    for (const hand of HANDS) {
      if (!c.controllers.tip(hand, tip)) continue;
      const d = tip.distanceTo(plate);
      if (d > GO_RELEASE) this.armed[hand] = true;
      else if (d < GO_TOUCH && this.armed[hand]) {
        this.armed[hand] = false;
        if (this.goReady) {
          this.pressT = 0.15;
          c.controllers.pulse(hand, 0.3, 30);
          this.action('acad:go');
        }
      }
    }
  }

  /** For the hook and the goal line: lessons passed in all. */
  get lessonsPassed(): number {
    return this.core.hasProfile ? totalDone(this.core.profile.acad) : 0;
  }

  /** Another district: the board closes, and Professor Block stands somewhere else (if he is there at all). */
  district(): void {
    this.close();
    const block = npcIn(this.core.district, 'acad');
    if (block) Object.assign(this.at, spotToWorld(block.at));
  }

  refresh(): void {
    this.painted = '';
    this.redraw();
  }

  /** For the hook: where the board stands, and whether a hand may press the plate now. */
  get boardPose(): { x: number; y: number; z: number; yaw: number } {
    const m = this.board.mesh;
    return { x: m.position.x, y: m.position.y, z: m.position.z, yaw: m.rotation.y };
  }

  /** A lesson can take a GO press once the simulated cooldown expires. */
  get goReady(): boolean {
    return this.goAllowed() && this.goCool <= 0;
  }

  get plateArmed(): { left: boolean; right: boolean } {
    return { ...this.armed };
  }

  reset(): void {
    this.close();
  }

  panels(out: Panel[]): void {
    if (this.open && this.core.modes.mode === 'play') out.push(this.board);
  }
}
