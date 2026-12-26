import { Vector3, type MeshBasicMaterial } from 'three';
import {
  CAR, LOOK_AHEAD, VR_DRIVING, canEaseOff, carOverlaps, clearance, exitSpot, insideCar, parkedCar, parkingAllowed, rollOn, stepCar,
  travelDir, turnCar, type CarBlocked, type CarState,
} from '../game/drive';
import { DISTRICTS } from '../game/districts';
import { EyeHistory, SeatWatch, pressCheck, pressHeight, type SeatState } from '../game/seatWatch';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { MAX_CARS, ParkedCars, buildCockpit } from '../world/carMesh';
import { staticBlocked, nearestFree } from '../world/walk';
import { BODY_RADIUS } from './player';
import { STICK_OFF, STICK_ON } from './locomotion';
import { Button } from '../xr/controllers';
import type { Cast } from './cast';
import type { Core, Feature } from './core';
import type { Overlays } from './overlays';
import type { Overlay } from './dialogs';
import { Placer, carPanelPose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';
import { paintCarOffer, paintDash } from './worldPanels';
import { driveWarnPage } from './pages';

/** The 2D car colours, in order (loadDistrict, play.html line 437). */
export const CAR_COLORS = ['#ee3333', '#ffcc33', '#33cc99', '#3399ff', '#ff66cc', '#eeeeee'] as const;
/** A car stops this far (metres, at the car's edge plus CAR.gap) from where a character lives, there or not. */
const PERSON_RADIUS = 0.6;
/** Where the dashboard card sits in the cockpit (driver's axes, eye at the origin): about 0.84 m from the eye, clear of the right pillar (0.66 m out). */
export const DASH_AT = { x: 0.38, y: -0.36, z: -0.66, tilt: -0.5 } as const;
/** The head this far (metres, sideways) from the seat means the view was recentred or the player leant out. */
export const SEAT_DRIFT = 0.6;
/** After this much driving (per player, per session), the next stop suggests a break (seconds). */
export const DRIVE_BREAK = 8 * 60;
/** If the car has not stopped this long after the suggestion was due, it stops in the dark to show it (seconds). */
export const DRIVE_BREAK_GRACE = 2 * 60;
/** The vignette stays this long after a turning step (seconds). */
const TURN_VIGNETTE = 0.35;
/** A parked car's corners are this far from its middle (metres): anything farther is not in it. */
const CAR_REACH = Math.hypot(CAR.length / 2, CAR.width / 2);

/** 'entering' waits for the view to be fully black before the player is seated (C3). */
export type DrivePhase = 'none' | 'entering' | 'driving';

const head = new Vector3();
const axes = { x: 0, y: 0 };
/** This frame's driving input (reused, so driving allocates nothing per frame). */
const stick = { throttle: 0, turn: 0 };

/**
 * Driving (experimental). Off unless the player switches it on in Settings: then the district's
 * parked cars (DIST[i].cars) stand on the streets, a panel beside one offers a slow, seated drive,
 * and while driving nothing else starts (the 'drive' activity). Everything that moves the car is
 * in game/drive.ts; this feature reads the stick or keys, seats the player, keeps the cockpit round
 * them, and hands every stop the player did not ease into to the dark queue (Core.dark), so it
 * happens while the view is black. Cars keep where they were left for the session, per district,
 * as in 2D (play.html keeps them in `worlds` until another player is chosen); nothing about them is
 * saved, and neither is the seated height a drive uses.
 */
export class CarsFeature implements Feature {
  readonly parked = new ParkedCars();
  readonly cockpit = buildCockpit();
  readonly offer: Panel;
  readonly dash: Panel;
  /** Cars of each district this session (index by district), made when first seen. */
  private readonly session = new Map<number, CarState[]>();
  /** Where each car of a district was last parked properly (its 2D place at first). */
  private readonly safe = new Map<number, CarState[]>();
  private cars: CarState[] = [];
  /** Each car's sin and cos of its facing, worked out when shown (the look-ahead asks thousands of times a frame). */
  private trig: { s: number; k: number }[] = [];
  /** Which cars stand now: a car whose place is taken (a block, the node, the player) is not there for now. */
  private active: boolean[] = [];
  /** Whether the parked cars are on show (and so block the way). */
  private showing = false;
  private driven: number | null = null;
  private offered: number | null = null;
  /** The offer panel shows the "not ready in the headset" note (no button) rather than the offer. */
  private offerNote = false;
  phase: DrivePhase = 'none';
  /**
   * Players warned this session, and their driving time and when the break suggestion fell due
   * (seconds of driving), by slot and player id: a new player in an old slot is someone else, and
   * another tab's copy of the same player is the same player.
   */
  private readonly warned = new Set<string>();
  private readonly driveTime = new Map<string, { s: number; due: number | null }>();
  /** Is sitting observed (VR)? Null on a flat screen, where there is nothing to observe. */
  private seatWatch: SeatWatch | null = null;
  /** The seat watch's state when the drive last looked at it (it is fed every frame, menus included). */
  private gateSeen: SeatState | null = null;
  /** The eye height on foot (rig space) in VR, cleaned and smoothed, with its recent highest and lowest. */
  private eyes = new EyeHistory();
  /** The smoothed eye height on foot (rig space) when Drive was pressed. */
  private onFootEye = 0;
  /** A car was left out for being round the player: it is looked at again once they are clear. */
  private leftOutByPlayer = false;
  private recheckAt = 0;
  /** Where the seated eye was in the rig when the player got in (VR), and how the rig turns with the car. */
  private readonly seat = { x: 0, z: 0, yawOffset: 0 };
  private turnArmed = true;
  /** The eye's height (world) the cockpit is built round: where it was got in, then where sitting was confirmed. */
  private cockpitY = 0;
  /** The seated height was applied for this drive only (the saved posture is not changed). */
  private driveSeated = false;
  /** How much the comfort vignette should show (0 or 1): whenever the car moves or has just turned. */
  vignette = 0;
  private turnGlow = 0;
  /** A line on the dashboard (a message while driving) and until when it shows (ms). */
  private line: string | null = null;
  private lineUntil = 0;
  private dashHand: string | null = null;
  /**
   * The highest speed and the largest changes of speed per second in frames drawn with the view
   * not black (darkness under 0.98), from where the car actually went each frame, since the test
   * hook last cleared them; and how many such frames there were.
   */
  readonly seen = { top: 0, up: 0, down: 0, frames: 0 };
  private lastActual = 0;
  private frameActual = 0;
  private frameT = 0;
  /** Called before getting in: anything still aimed (a teleport) is called off. False refuses. */
  beforeEnter: () => boolean = () => true;
  private readonly carBlocked: CarBlocked;
  private offerCar: CarState | null = null;
  private readonly offerSolid = (x: number, z: number): boolean => {
    const c = this.core;
    return c.solidAt(x, z) || (this.offerCar !== null && insideCar(this.offerCar, x, z, 0.1)) || c.carAt(x, z);
  };

  constructor(private readonly core: Core, private readonly overlays: Overlays, private readonly cast: Cast) {
    const O = PANEL_SIZES.sam;
    this.offer = new Panel(O.widthM, O.heightM, O.pxPerM);
    this.offer.visible = false;
    const D = PANEL_SIZES.dash;
    this.dash = new Panel(D.widthM, D.heightM, D.pxPerM);
    this.dash.mesh.position.set(DASH_AT.x, DASH_AT.y, DASH_AT.z);
    this.dash.mesh.rotation.set(DASH_AT.tilt, 0, 0);
    this.cockpit.add(this.dash.mesh);
    core.scene.add(this.parked.mesh, this.cockpit, this.offer.mesh);
    core.carAt = (x, z) => this.parkedAt(x, z, 0);
    // Grown by a tile's half-diagonal, so any tile the car touches at any angle counts.
    core.carOnTile = (tx, ty) => this.parkedAt(tx * 2 + 1, ty * 2 + 1, Math.SQRT2);
    // Every character's home counts, there or not: Cody may come back to his corner at any moment.
    this.carBlocked = (x, z) => core.blocked(x, z) || this.nearHome(x, z);
    core.dark.beforeRun = () => {
      const car = this.car as CarState | null;
      if (car) car.speed = 0;
      this.vignette = 0;
      // The stop is not seen when it happens in the dark: the next lit frame starts from standing.
      if (core.comfort.dark) this.lastActual = 0;
    };
    overlays.pages.driveWarn = () => driveWarnPage((k, ...a) => core.t(k, ...a));
    this.district();
  }

  /** Is driving switched on for the player on show? */
  get enabled(): boolean {
    return this.core.hasProfile && this.core.profile.settings.drive;
  }

  get driving(): boolean {
    return this.phase === 'driving';
  }

  /** In a headset while VR driving is locked (VR_DRIVING): the cars are scenery, nothing seats the player or moves a car. */
  private get vrLocked(): boolean {
    return this.core.xr && !VR_DRIVING;
  }

  /** Is the car moving (the break reminder waits, a menu stops it under black first)? */
  get moving(): boolean {
    return this.phase === 'driving' && (this.car?.speed ?? 0) !== 0;
  }

  /** The car being driven (for the test hook), or null. */
  get car(): Readonly<CarState> | null {
    return this.driven === null ? null : this.cars[this.driven] ?? null;
  }

  /** Every car of the district on show with its id (its 2D index) and whether it stands now (for the test hook). */
  list(): { id: number; x: number; z: number; yaw: number; speed: number; standing: boolean }[] {
    return this.cars.map((c, id) => ({ id, ...c, standing: this.showing && (this.active[id] ?? false) && id !== this.driven }));
  }

  /** Whether sitting has been seen (VR): 'waiting', 'seated' or 'stood'; null on a flat screen or on foot. */
  get gate(): string | null {
    return this.seatWatch?.state ?? null;
  }

  /** Is the "driving in the headset is not ready yet" note on show beside a car (for the test hook)? */
  get lockedNote(): boolean {
    return this.offer.visible && this.offerNote;
  }

  /** The hand the dashboard names (for the test hook). */
  get dashFor(): string | null {
    return this.driving ? this.dashHand : null;
  }

  /** The dashboard's message line, if one shows (for the test hook). */
  get dashLine(): string | null {
    return this.line;
  }

  /** This player: the slot and the player's id. */
  private who(): string {
    const c = this.core;
    return `${c.save.cur}:${c.profile.pid}`;
  }

  private nearHome(x: number, z: number): boolean {
    const r = PERSON_RADIUS * PERSON_RADIUS;
    for (const h of this.cast.homes) if ((h.x - x) ** 2 + (h.z - z) ** 2 < r) return true;
    return false;
  }

  /** A parked car on show (not the one being driven) covers this point, its outline grown by `margin`. */
  private parkedAt(x: number, z: number, margin: number): boolean {
    if (!this.showing) return false;
    const reach = (CAR_REACH + margin) ** 2;
    for (let i = 0; i < this.cars.length; i++) {
      if (i === this.driven || !this.active[i]) continue;
      const c = this.cars[i]!;
      const dx = x - c.x;
      const dz = z - c.z;
      if (dx * dx + dz * dz > reach) continue;
      const t = this.trig[i]!;
      if (Math.abs(dx * t.k - dz * t.s) <= CAR.width / 2 + margin && Math.abs(dx * t.s + dz * t.k) <= CAR.length / 2 + margin) return true;
    }
    return false;
  }

  /** The district changed (or the player): its cars come back, and anyone in a car is on foot. */
  district(): void {
    this.leaveAtOnce();
    this.cars = this.carsOf(this.core.district.index);
    this.show();
  }

  /** A setting changed: the cars appear or go; in a car, a new main hand repaints the dashboard. */
  settingChanged(): void {
    if (this.phase === 'none') this.show();
    else if (this.driving && this.dashHand !== this.driveHand()) this.paintDash();
  }

  /** Blocks were adopted (loaded, another player, another tab): cars on them step aside for now. */
  refilter(): void {
    if (this.phase === 'none') this.show();
  }

  /** Another player, or play ending: on foot, and the session's cars start again (2D clears `worlds`). */
  private readonly offerPlacer = new Placer();
  private readonly offerPlace: PlaceFn = (e, b, _side, out) => {
    if (this.offerCar) carPanelPose(e, this.offerCar, b, this.offerSolid, out);
  };

  reset(): void {
    this.leaveAtOnce();
    this.eyes = new EyeHistory();
    this.session.clear();
    this.safe.clear();
    this.cars = this.carsOf(this.core.district.index);
    this.offer.visible = false;
    this.offered = null;
    this.show();
  }

  refresh(): void {
    this.offered = null;
    if (this.driving) this.paintDash();
  }

  /**
   * The headset came off or the page was hidden: the car stops at once, under the pause (C9). In VR
   * the player is also taken out of the car in the dark: whoever puts the headset on next is not
   * seen sitting down from where the last player pressed Drive.
   */
  paused(): void {
    const c = this.car as CarState | null;
    if (c) c.speed = 0;
    this.vignette = 0;
    this.lastActual = 0;
    if (this.phase === 'entering') this.cancelEntering();
    if (this.core.xr && this.driving) this.requestExit();
  }

  /**
   * An XR session starts: nothing waits for the dark any more (getting in is called off), on foot
   * (out of any car), a new eye history, and the offer painted for the headset.
   */
  xrStarted(): void {
    this.core.dark.cancelAll();
    this.leaveAtOnce();
    this.eyes = new EyeHistory();
    this.offered = null;
    this.show();
  }

  /**
   * Asked before a menu opens. While the car moves, or while other work waits for the dark, the menu
   * joins the dark queue (never dropped): black, the car stops, then it opens. Inside the dark
   * (the queue running) it opens at once. Returns true when it has to wait.
   */
  holdMenu(o: Overlay, open: () => void): boolean {
    if (this.phase === 'entering') this.cancelEntering();
    const q = this.core.dark;
    if (q.state === 'running') return false;
    if (!q.pending && !this.moving) {
      this.vignette = 0;
      return false;
    }
    q.add({ key: `menu:${o}`, run: () => {
      // The pause page (headset off) always wins: this menu is not opened over it, and can be
      // opened again once play resumes (a break stays due and comes back by itself).
      if (this.core.overlay === 'paused' && o !== 'paused') return 'lit';
      open();
      return 'lit';
    }, cancel: () => undefined });
    return true;
  }

  /** Puts the cars back where they were at the start of the session (the button on the driving page). */
  carsHome(): void {
    if (this.phase !== 'none') return;
    this.session.clear();
    this.safe.clear();
    this.cars = this.carsOf(this.core.district.index);
    this.show();
  }

  private carsOf(d: number): CarState[] {
    let list = this.session.get(d);
    if (!list) {
      list = (DISTRICTS[d]?.cars ?? []).slice(0, MAX_CARS).map(([x, y]) => parkedCar(x, y));
      this.session.set(d, list);
      this.safe.set(d, list.map((c) => ({ ...c })));
    }
    return list;
  }

  /**
   * Shows the cars if driving is on. A car is left out for now where its whole outline is not free:
   * a block of the player's, the node, a wall, or the player standing there (switching driving on
   * never puts a car round them).
   */
  private show(): void {
    this.showing = this.enabled;
    const c = this.core;
    const ground = (x: number, z: number) => staticBlocked(c.layout, x, z) || c.grid.blocksWalkAt(x, z);
    // Where the player is now (the frame's head may be from before they were just moved).
    const h = c.player.headPosition(head);
    this.trig = this.cars.map((car) => ({ s: Math.sin(car.yaw), k: Math.cos(car.yaw) }));
    let byPlayer = false;
    this.active = this.cars.map((car, i) => {
      if (i === this.driven) return true;
      if (carOverlaps(car, ground)) return false;
      const round = insideCar(car, h.x, h.z, BODY_RADIUS + 0.2);
      byPlayer ||= round;
      return !round;
    });
    this.leftOutByPlayer = byPlayer;
    if (this.showing) this.parked.show(this.cars, CAR_COLORS, this.driven, this.active);
    else this.parked.hide();
  }

  // ---------- the offer beside a parked car ----------

  /** The parked car the player can get into now, if any. */
  private nearCar(): number | null {
    const c = this.core;
    if (!this.showing || c.modes.mode !== 'play' || c.modes.activity !== 'none' || c.overlay || c.dark.pending) return null;
    let best: number | null = null;
    let bestD = CAR.enterRange * CAR.enterRange;
    for (let i = 0; i < this.cars.length; i++) {
      if (!this.active[i]) continue;
      const car = this.cars[i]!;
      const d = (car.x - c.head.x) ** 2 + (car.z - c.head.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Is a car on offer (so A, X or E means "drive")? */
  get offering(): boolean {
    return this.offer.visible && !this.vrLocked;
  }

  /** Shows the offer beside the nearest parked car, or hides it. Not while someone is talking. */
  updateOffer(talking: boolean): void {
    // A car left out for being round the player comes back once they have stepped clear of it
    // (looked at a few times a second, and only while there is such a car on show).
    if (this.showing && this.leftOutByPlayer && this.phase === 'none' && performance.now() >= this.recheckAt) {
      this.recheckAt = performance.now() + 150;
      this.show();
    }
    const i = talking ? null : this.nearCar();
    if (i === null) {
      this.offer.visible = false;
      this.offered = null;
      return;
    }
    const car = this.cars[i]!;
    const c = this.core;
    if (this.offered !== i) {
      const sit = c.xr;
      // VR driving locked: a calm note and no button.
      this.offerNote = this.vrLocked;
      if (this.offerNote) this.offer.draw((p) => paintCarOffer(p, c.t('carTitle'), c.t('carVrLocked'), null));
      else this.offer.draw((p) => paintCarOffer(p, c.t('carTitle'), c.t(sit ? 'carSitVr' : 'carScreen'),
        { id: 'car:enter', label: c.t('driveGo') }));
      this.offered = i;
      this.offerPlacer.reset();
    }
    this.offer.visible = true;
    // Clear of the car itself (and any other car), which solidAt alone does not know about.
    this.offerCar = car;
    placePanel(this.offer, this.offerPlacer, c.head, this.offerPlace);
  }

  /**
   * Follows the eye on foot in VR, every frame of play, menus included (so a press after the
   * warning is judged on where the eye is then). A new session starts a new history: the floor may
   * be somewhere else.
   */
  watchEyes(dt: number): void {
    const c = this.core;
    if (!c.xr) {
      if (this.eyes.eye !== null) this.eyes = new EyeHistory();
      return;
    }
    const y = c.player.camera.position.y;
    if (this.phase === 'none') this.eyes.feed(y, dt);
    else if (this.driving) this.seatWatch?.feed(y, dt);
  }

  panels(out: Panel[]): void {
    if (this.offer.visible) out.push(this.offer);
    if (this.driving && this.cockpit.visible) out.push(this.dash);
  }

  action(id: string): boolean {
    if (id === 'car:enter') this.ask();
    else if (id === 'car:warnYes' || id === 'car:warnNo') {
      // A stale click must never dismiss another menu or count as this player's acknowledgement.
      if (this.core.overlay !== 'driveWarn') return true;
      this.overlays.resume();
      if (id === 'car:warnYes' && this.enabled && !this.vrLocked) {
        this.warned.add(this.who());
        this.enter();
      }
    } else if (id === 'car:exit') this.requestExit();
    else if (id === 'cars:home') {
      this.carsHome();
      this.overlays.show();
    } else return false;
    return true;
  }

  /** "Drive": the first time this session the warning comes first (A). */
  private ask(): void {
    const c = this.core;
    if (this.offered === null || !this.enabled || this.vrLocked) return;
    if (c.profile.node.carry) {
      c.toast(c.t('carNodeFirst'), 3);
      return;
    }
    if (!c.modes.canBegin()) {
      c.toast(c.t('busyNow'), 3);
      return;
    }
    if (!this.standingPress()) return;
    if (!this.warned.has(this.who())) {
      this.overlays.open('driveWarn');
      return;
    }
    this.enter();
  }

  /** VR: Drive counts only from a standing eye (pressCheck); otherwise "Stand up, then press Drive." */
  private standingPress(): boolean {
    const c = this.core;
    if (!c.xr) return true;
    const r = pressCheck(this.eyes, c.profile.settings.posture === 'seated');
    if (r === 'ok') return true;
    c.toast(c.t(r === 'standStill' ? 'carStandStill' : r === 'sitFirst' ? 'carSitFirst' : 'carStandFirst'), 3);
    return false;
  }

  private enter(): void {
    const c = this.core;
    const i = this.offered ?? this.nearCar();
    if (i === null || this.vrLocked || !this.enabled || c.profile.node.carry || c.dark.pending || !this.standingPress() || !this.beforeEnter() || !c.modes.begin('drive')) return;
    this.driven = i;
    this.offer.visible = false;
    this.turnArmed = true;
    this.phase = 'entering';
    // Where the eye is on foot (rig space, without the seated offset): sitting is measured from it.
    this.onFootEye = pressHeight(this.eyes) ?? c.player.camera.position.y;
    c.dark.add({
      key: 'enter',
      run: () => {
        // Switched off meanwhile (another tab), or called off: not seated after all.
        if (this.phase !== 'entering') return 'lit';
        if (!this.enabled) this.cancelEntering();
        else this.seatPlayer();
        return 'lit';
      },
      cancel: () => this.cancelEntering(),
    });
  }

  private cancelEntering(): void {
    if (this.phase !== 'entering') return;
    this.driven = null;
    this.phase = 'none';
    if (this.core.modes.activity === 'drive') this.core.modes.end();
    this.show();
  }

  /** Puts the player in the driver's seat (in the dark), facing the car's front. */
  private seatPlayer(): void {
    const c = this.core;
    const car = this.cars[this.driven ?? -1];
    if (!car) return;
    if (this.vrLocked) {
      this.cancelEntering();
      return;
    }
    const p = c.player;
    if (c.xr) {
      // Seated only: the seated height (SEATED_OFFSET) for this drive, in the dark; the saved posture is not changed.
      this.driveSeated = c.profile.settings.posture !== 'seated';
      if (this.driveSeated) p.applyPosture('seated');
      this.takeSeat();
    } else {
      p.yaw = car.yaw;
    }
    this.phase = 'driving';
    this.placeRig();
    p.rig.updateMatrixWorld();
    if (c.xr) c.renderer.xr.updateCamera(p.camera);
    this.cockpitY = p.headPosition(head).y;
    // VR: the car does not move until sitting is seen (the eye down and staying down).
    this.seatWatch = c.xr ? new SeatWatch(this.onFootEye) : null;
    this.gateSeen = this.seatWatch?.state ?? null;
    const mat = this.cockpit.material as MeshBasicMaterial;
    mat.color.set(CAR_COLORS[(this.driven ?? 0) % CAR_COLORS.length] ?? '#ffffff');
    this.line = this.seatWatch ? c.t('carSitNow') : null;
    this.lineUntil = Infinity;
    this.paintDash();
    this.cockpit.visible = true;
    this.placeCockpit();
    this.show();
  }

  /** The seat is where the eye is in the rig now, and the rig turns so the car's front is ahead (VR, in the dark). */
  private takeSeat(): void {
    const p = this.core.player;
    p.rig.updateMatrixWorld();
    this.core.renderer.xr.updateCamera(p.camera);
    p.headPosition(head);
    const local = p.rig.worldToLocal(head);
    this.seat.x = local.x;
    this.seat.z = local.z;
    this.seat.yawOffset = -(p.headYaw() - p.rig.rotation.y);
  }

  /** The hand that drives: the main hand, or the other one if only that one is tracked. */
  private driveHand(): 'left' | 'right' {
    return this.core.pointerHand() ?? this.core.profile.settings.hand;
  }

  private paintDash(): void {
    const c = this.core;
    this.dashHand = this.driveHand();
    const keys = c.xr ? c.t(this.dashHand === 'left' ? 'carDashVrL' : 'carDashVrR') : c.t('carDashScreen');
    const line = this.line;
    this.dash.draw((p) => paintDash(p, line ?? keys, c.t('carOut'), line !== null));
  }

  /** A message while driving goes on the dashboard (car-fixed), for a few seconds. True if it was taken. */
  say(text: string, seconds: number): boolean {
    if (!this.driving) return false;
    this.line = text;
    this.lineUntil = performance.now() + seconds * 1000;
    this.paintDash();
    return true;
  }

  /** The rig follows the car: the seat is over the car's middle and turns with it (yaw only, C7). */
  private placeRig(): void {
    const car = this.car;
    if (!car) return;
    const p = this.core.player;
    if (this.core.xr) p.seatAt(car.x, car.z, car.yaw + this.seat.yawOffset, this.seat.x, this.seat.z);
    else p.rig.position.set(car.x, 0, car.z);
  }

  /** The cockpit stands round the seat at the eye's height once seated. */
  private placeCockpit(): void {
    const car = this.car;
    if (!car) return;
    this.cockpit.position.set(car.x, this.cockpitY, car.z);
    this.cockpit.rotation.set(0, car.yaw, 0);
  }

  /** Get out (A, X, E or the dashboard's button): black at once, the car stops there, and the player stands beside it. */
  requestExit(): void {
    if (this.phase === 'entering') {
      this.cancelEntering();
      return;
    }
    if (this.phase !== 'driving') return;
    this.core.dark.add({
      key: 'exit',
      run: () => {
        this.stepOut();
        return 'lit';
      },
      // Play ended first: reset() puts the player on foot.
      cancel: () => undefined,
    });
  }

  /**
   * One frame of driving (play, no menu open). The stick or W and S drive, a sideways flick or A and
   * D turn a step, and nothing else moves the car (C2). While work waits for the dark the car rolls
   * on as it was; the exit button still works (it joins the queue).
   */
  update(dt: number): void {
    const c = this.core;
    const car = this.car as CarState | null;
    if (!car || this.phase !== 'driving') return;
    // The second layer of the VR lock, whatever let the player in: the car stands still and they get out.
    if (this.vrLocked) {
      car.speed = 0;
      this.vignette = 0;
      this.requestExit();
      return;
    }
    if (c.xr && (c.controllers.justPressed('left', Button.A) || c.controllers.justPressed('right', Button.A))) this.requestExit();
    if (c.xr && this.dashHand !== this.driveHand()) this.paintDash();
    if (!c.dark.pending) this.checkSafety(car);
    if (c.dark.pending) {
      this.roll(car, dt);
      this.follow();
      return;
    }
    // Not seen sitting yet: the car stays where it is, with "Sit down to drive" on the dashboard.
    if (this.seatWatch?.state === 'waiting') {
      this.vignette = 0;
      this.record(0, dt);
      this.follow();
      return;
    }
    this.input();
    this.move(car, stick.throttle, dt);
    if (stick.turn !== 0) this.turn(car, stick.turn);
    this.turnGlow = Math.max(0, this.turnGlow - dt);
    this.vignette = car.speed !== 0 || this.turnGlow > 0 ? 1 : 0;
    this.breakCheck(car, dt);
    if (this.line !== null && performance.now() > this.lineUntil) {
      this.line = null;
      this.paintDash();
    }
    this.follow();
  }

  /**
   * Things that end driving or stop the car under black: driving switched off, the player standing
   * up (VR), the view recentred or the player leaning out of the seat (VR).
   */
  private checkSafety(car: CarState): void {
    const c = this.core;
    if (!this.enabled) {
      this.requestExit();
      return;
    }
    const watch = this.seatWatch;
    if (!c.xr || !watch) return;
    // The watch is fed every frame (watchEyes); here its changes are acted on.
    const before = this.gateSeen;
    const now = watch.state;
    this.gateSeen = now;
    if (before === 'waiting' && now === 'seated') {
      // Seen sitting: the dashboard line goes, and the cockpit moves to the seated eye in the dark.
      this.line = null;
      this.paintDash();
      c.dark.add({ key: 'settle', run: () => {
        if (!this.driving) return 'lit';
        this.cockpitY = c.player.headPosition(head).y;
        this.placeCockpit();
        return 'lit';
      }, cancel: () => undefined });
      return;
    }
    if (now === 'stood') {
      // Out of the car in the dark, so the roof never meets a lit view of the head.
      c.dark.add({ key: 'stand', run: () => {
        this.stepOut();
        c.toast(c.t('carAgain'), 5);
        return 'lit';
      }, cancel: () => undefined });
      return;
    }
    if (Math.hypot(c.head.x - car.x, c.head.z - car.z) > SEAT_DRIFT) {
      this.reseat();
    }
  }

  /** Seated again where the head is now, facing the car's front, in the dark; an open menu comes along. */
  private reseat(): void {
    this.core.dark.add({ key: 'reseat', run: () => {
      if (!this.driving) return 'lit';
      this.takeSeat();
      this.follow();
      this.replaceOverlay();
      return 'lit';
    }, cancel: () => undefined });
  }

  /** After the player was moved in the dark: a menu opened earlier in the same dark pass goes in front of them again. */
  private replaceOverlay(): void {
    const c = this.core;
    if (!c.xr || !c.overlay) return;
    c.player.rig.updateMatrixWorld();
    c.renderer.xr.updateCamera(c.player.camera);
    this.overlays.replace();
  }

  /**
   * Moves the car one frame, working out what is ahead once. Something that appeared right in
   * front (a character arriving, a block from another tab) that cannot be eased off for: the car
   * rolls on at the same speed into its gap while the view goes black, and stops in the dark.
   */
  private move(car: CarState, throttle: number, dt: number): void {
    if (this.vrLocked) return;
    const dir = travelDir(car, throttle);
    const free = dir === 0 ? LOOK_AHEAD : clearance(car, dir, this.carBlocked);
    if (!canEaseOff(car, dt, this.carBlocked, free)) {
      this.core.dark.add({ key: 'obstacle', run: () => 'lit', cancel: () => undefined });
      this.roll(car, dt, free);
      return;
    }
    this.record(stepCar(car, throttle, dt, this.carBlocked, free), dt);
  }

  /** Rolls on at the same speed (the view going black); if even that has to stop short, black at once first. */
  private roll(car: CarState, dt: number, known?: number): void {
    if (this.vrLocked) return;
    const before = Math.abs(car.speed);
    const moved = rollOn(car, dt, this.carBlocked, known);
    if (moved < before * Math.min(dt, CAR.maxDt) - 0.004 && !this.core.comfort.dark) this.core.comfort.snapBlack();
    this.record(moved, dt);
  }

  private record(moved: number, dt: number): void {
    const t = Math.min(dt, CAR.maxDt);
    if (t <= 0) return;
    this.frameActual = moved / t;
    this.frameT = t;
  }

  /**
   * After the frame's fade is known, every frame: one drawn with the view not black (under 0.98)
   * counts in `seen` (the speed the player saw, from where the car actually went).
   */
  measure(darkness: number): void {
    if (this.frameT <= 0) return;
    const actual = this.frameActual;
    if (darkness < 0.98) {
      this.seen.frames++;
      this.seen.top = Math.max(this.seen.top, actual);
      this.seen.up = Math.max(this.seen.up, (actual - this.lastActual) / this.frameT);
      this.seen.down = Math.max(this.seen.down, (this.lastActual - actual) / this.frameT);
    }
    this.lastActual = actual;
    this.frameT = 0;
  }

  private follow(): void {
    this.placeRig();
    this.placeCockpit();
    this.trackSafe();
  }

  /** Remembers the car's last place where it may be left parked, so it never walls anyone in. */
  private trackSafe(): void {
    const car = this.car;
    const list = this.safe.get(this.core.district.index);
    if (!car || !list || this.driven === null || !this.mayPark(car)) return;
    const s = list[this.driven];
    if (!s) return;
    s.x = car.x;
    s.z = car.z;
    s.yaw = car.yaw;
    s.speed = 0;
  }

  private mayPark(car: CarState): boolean {
    return parkingAllowed(car, this.core.layout.reserved, this.cast.homes);
  }

  private timeOf(): { s: number; due: number | null } {
    const key = this.who();
    let t = this.driveTime.get(key);
    if (!t) {
      t = { s: 0, due: null };
      this.driveTime.set(key, t);
    }
    return t;
  }

  /**
   * The suggestion to take a break after DRIVE_BREAK of driving (this session, this player): shown
   * at the next stop; if the car has not stopped DRIVE_BREAK_GRACE later, it stops in the dark to show it.
   */
  private breakCheck(car: CarState, dt: number): void {
    const t = this.timeOf();
    const movingNow = car.speed !== 0;
    if (movingNow) t.s += dt;
    if (t.due === null && t.s >= DRIVE_BREAK) t.due = t.s;
    if (t.due === null) return;
    const c = this.core;
    if (!movingNow) {
      this.say(c.t('driveBreak'), 10);
      t.s = 0;
      t.due = null;
    } else if (t.s - t.due >= DRIVE_BREAK_GRACE) {
      t.s = 0;
      t.due = null;
      c.dark.add({ key: 'driveBreak', run: () => {
        this.say(c.t('driveBreak'), 10);
        return 'lit';
      }, cancel: () => undefined });
    }
  }

  /** The system recentred the view (the reference space's reset): seated again where the head is, in the dark. */
  recentred(): void {
    if (this.driving) this.reseat();
  }

  /** The test hook moves the driven car (standing still) to check where it may be left. */
  placeCar(x: number, z: number, yaw: number): void {
    const car = this.car as CarState | null;
    if (!car || this.vrLocked) return;
    car.x = x;
    car.z = z;
    car.yaw = yaw;
    car.speed = 0;
    this.follow();
  }

  /** The test hook can set this player's driving time (seconds) to check the break suggestion. */
  setDriveSeconds(s: number): void {
    this.timeOf().s = s;
  }

  /** Reads the stick (main hand) or the keys into `stick`: throttle -1 to 1, and a turning step once per flick. */
  private input(): void {
    const c = this.core;
    if (!c.xr) {
      c.desktop.moveAxes(axes);
      stick.throttle = axes.y;
      stick.turn = c.desktop.turnPress;
      return;
    }
    const main = c.controllers.hands[this.driveHand()];
    const x = main.stickX;
    stick.throttle = -main.stickY;
    stick.turn = 0;
    if (Math.abs(x) < STICK_OFF) this.turnArmed = true;
    else if (this.turnArmed && Math.abs(x) >= STICK_ON) {
      this.turnArmed = false;
      stick.turn = x > 0 ? -1 : 1;
    }
  }

  private turn(car: CarState, dir: number): void {
    const c = this.core;
    if (this.vrLocked) return;
    const step = (c.profile.settings.turn * Math.PI) / 180;
    const r = turnCar(car, dir * step, this.carBlocked);
    if (r === 'turned') {
      this.turnGlow = TURN_VIGNETTE;
      if (!c.xr) c.player.yaw += dir * step;
    } else {
      c.toast(c.t(r === 'tooFast' ? 'carSlow' : 'carNoTurn'), 2);
    }
  }

  /**
   * The player stands beside the stopped car (only while the view is black in VR, or on a flat
   * screen), then the car is parked: where it stopped, unless it would wall someone in or cover a
   * kept-clear place, when it goes back to the last place it could be left (nobody sees it move).
   * The player is moved first, so the car is never hidden for being round them.
   */
  private stepOut(): void {
    const c = this.core;
    const car = this.car as CarState | null;
    if (!car || this.phase !== 'driving') return;
    // Where the car will stand first (back to its last proper place if it may not stay), then the
    // player's spot, clear of the car there and of where it stopped.
    const stopped: CarState = { ...car };
    if (!this.mayPark(car)) {
      const back = this.safe.get(c.district.index)?.[this.driven ?? -1];
      if (back) {
        car.x = back.x;
        car.z = back.z;
        car.yaw = back.yaw;
      }
    }
    car.speed = 0;
    const taken = (x: number, z: number, m = 0) => insideCar(car, x, z, m) || insideCar(stopped, x, z, m);
    const spot = exitSpot(stopped, (x, z) => this.carBlocked(x, z) || taken(x, z))
      ?? nearestFree((x, z) => c.blocked(x, z) || taken(x, z, 0.3), stopped.x, stopped.z, BODY_RADIUS)
      ?? { x: stopped.x, z: stopped.z };
    // The drive's seated height goes (in the dark, or on a flat screen), then the player stands beside the car.
    this.endSeat();
    if (c.xr) c.player.placeHeadAt(spot.x, spot.z);
    else c.player.rig.position.set(spot.x, 0, spot.z);
    this.finish();
    this.replaceOverlay();
  }

  /** The seated height applied for the drive goes, only where nothing is seen. */
  private endSeat(): void {
    const c = this.core;
    if (!this.driveSeated || (c.xr && !c.comfort.dark)) return;
    this.driveSeated = false;
    if (c.hasProfile) c.player.applyPosture(c.profile.settings.posture);
  }

  /** Back on foot: the cockpit goes, the cars are shown again (the player already beside theirs), play goes on. */
  private finish(): void {
    const c = this.core;
    this.cockpit.visible = false;
    this.cockpitY = 0;
    this.seatWatch = null;
    this.driven = null;
    this.phase = 'none';
    this.vignette = 0;
    this.line = null;
    if (c.modes.activity === 'drive') c.modes.end();
    this.show();
  }

  /**
   * Out of the car at once (play ending, another player, a new district). The player is moved
   * beside it only where nothing is seen (black, or a flat screen); otherwise the caller places them
   * in the dark (a new spawn behind a fade), and the seated height goes there (Game.placeXrAtSpawn).
   */
  leaveAtOnce(): void {
    if (this.phase === 'none') return;
    if (this.phase === 'entering') {
      this.cancelEntering();
      return;
    }
    const car = this.car as CarState | null;
    if (car) car.speed = 0;
    if (!this.core.xr || this.core.comfort.dark) this.stepOut();
    else {
      this.driveSeated = false;
      this.finish();
    }
  }
}
