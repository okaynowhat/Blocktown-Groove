import { dayOf } from '../game/places';
import { Scene, Vector3, WebGLRenderer } from 'three';
import { AudioEngine } from '../audio/audio';
import { DesktopControls } from '../desktop/controls';
import { translate } from '../i18n/i18n';
import type { StringKey } from '../i18n/strings';
import type { Profile, SaveData } from '../save/schema';
import type { SaveStore } from '../save/store';
import { HtmlDialog } from '../ui/htmlDialog';
import { DesktopHud } from '../ui/hud';
import type { Panel } from '../ui/panel';
import { BlockGrid } from '../world/blocks';
import { buildLayout, obstacleAt, type Layout } from '../world/layout';
import { DarkQueue } from './darkQueue';
import { huntKeptClear } from '../game/hunt';
import { DOWNTOWN, districtAt, type DistrictSpec } from '../game/districts';
import { worldToTile } from '../world/map';
import { staticBlocked, type BlockedFn } from '../world/walk';
import { Comfort } from '../xr/comfort';
import { Controllers, type Handedness } from '../xr/controllers';
import { FrameStats } from './debug';
import type { Overlay } from './dialogs';
import { ModeMachine } from './modes';
import { Player } from './player';
import { Placer, inFrontPose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';

const frontEye = new Vector3();
/** Placing a panel in front of the head (one at a time). */
const front = {
  distance: 1, dy: 0, yaw: 0, placer: new Placer(),
  fn: ((e, b, _side, out) => {
    inFrontPose(e, front.yaw, front.distance, front.dy, b, out);
  }) as PlaceFn,
};

/**
 * A part of the game: it can answer button actions, offer panels to the pointer, redraw its
 * texts in a new language and reset when play ends or the player changes.
 */
export interface Feature {
  /** Handles an action id (from a panel button, a key or a dialog). True if it was this feature's. */
  action?(id: string): boolean;
  /** Adds the panels the pointer can press right now. */
  panels?(out: Panel[]): void;
  /** Redraws texts after a language change. */
  refresh?(): void;
  /** Clears anything in progress: play is ending or another player was chosen. */
  reset?(): void;
  /** The district changed (travel, a tour, or another player): rebuild what belongs to it. */
  district?(): void;
}

/** What every feature shares: the renderer, the scene, the player, input, the save and helpers. */
export class Core {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly player: Player;
  readonly audio = new AudioEngine();
  readonly stats = new FrameStats();
  /** The district on show, and its layout. Both change only in setDistrict (travel, a tour, a player switch). */
  district: DistrictSpec = DOWNTOWN;
  layout: Layout = buildLayout(DOWNTOWN, null);
  /** Looking round a district that is not open yet (the 2D tour): no rivals, events, academy, building or jobs. */
  tour = false;
  /**
   * Visiting a build shared by code (online play, 0.8.0): a tour of its district with the build's
   * blocks instead of the player's own, look only. Cleared whenever another district is shown.
   */
  visit: { code: string; maker: number } | null = null;
  /** The placed blocks of the district on show. */
  readonly grid = new BlockGrid();
  readonly blocked: BlockedFn;
  /** Is a parked car standing on this point? Set by the cars (only while driving is switched on). */
  carAt: BlockedFn = () => false;
  /** Is a parked car anywhere on this tile (its outline grown by a tile's half)? For the node and the events' things. */
  carOnTile: (tx: number, ty: number) => boolean = () => false;
  readonly controllers: Controllers;
  readonly comfort: Comfort;
  /** Work waiting for a black view (getting out of a car, a menu while it moves ...): it owns the fade meanwhile. */
  readonly dark: DarkQueue;
  readonly desktop: DesktopControls;
  readonly hud: DesktopHud;
  readonly htmlDialog: HtmlDialog;
  readonly modes = new ModeMachine();
  /** Head position in world space, updated at the start of every frame. */
  readonly head = new Vector3();
  save: SaveData;
  xr = false;
  overlay: Overlay | null = null;
  debugVisible = false;
  /** Set by the saving feature: marks the save as changed so it is written soon. */
  persist: () => void = () => undefined;
  /** Set by the HUD feature: a short message (HTML on desktop, a panel in VR). */
  toast: (text: string, seconds: number) => void = () => undefined;
  /** Is the game hidden or the headset's view taken away (the page hidden, the session not visible)? Set by the game. */
  hidden: () => boolean = () => typeof document !== 'undefined' && document.hidden;
  /** With a tracked hand (experimental): its pinch breaks blocks instead of placing them (the wrist panel's switch). */
  handBreak = false;
  /** Set by the captions: a caption for a sound (shown only with the captions setting on). */
  caption: (key: StringKey) => void = () => undefined;
  /** Set by the overlay feature: opens a menu page. */
  openOverlay: (o: Overlay) => void = () => undefined;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement, dialogRoot: HTMLElement, readonly store: SaveStore, save: SaveData) {
    this.save = save;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    this.player = new Player(window.innerWidth / window.innerHeight);
    this.blocked = (x, z) => staticBlocked(this.layout, x, z) || this.grid.blocksWalkAt(x, z) || this.carAt(x, z);
    this.controllers = new Controllers(this.renderer, this.player.rig);
    this.comfort = new Comfort(this.player.camera);
    this.dark = new DarkQueue(this.comfort);
    this.desktop = new DesktopControls(canvas);
    this.hud = new DesktopHud(hudRoot);
    this.htmlDialog = new HtmlDialog(dialogRoot);
  }

  /**
   * Shows another district: its layout (with the player's node if it stands there). The features
   * rebuild what belongs to it through Feature.district().
   */
  setDistrict(index: number, tour: boolean): void {
    this.district = districtAt(index);
    this.tour = tour;
    this.visit = null;
    const n = this.hasProfile ? this.profile.node : null;
    this.layout = buildLayout(this.district, n && !n.carry && n.d === this.district.index ? { x: n.x, y: n.y } : null);
    // The lanterns stand at fixed 2D spots: no block may hide one.
    this.layout.reserved.push(...huntKeptClear(index));
  }

  /** The player being played. There is always one while the game is played. */
  get profile(): Profile {
    const p = this.save.slots[this.save.cur];
    if (!p) throw new Error('no player chosen');
    return p;
  }

  get hasProfile(): boolean {
    return !!this.save.slots[this.save.cur];
  }

  t(key: StringKey, ...args: (string | number)[]): string {
    return translate(this.save.lang, key, ...args);
  }

  /** The test hook can set the day (2D day numbers); null uses the clock. */
  dayOverride: number | null = null;

  /** Today, as the 2D today(): whole UTC days since 1970 (play.html line 2240). */
  today(): number {
    return this.dayOverride ?? dayOf(Date.now());
  }

  /** Is there a building, tree or other static obstacle at this point (metres)? */
  readonly solidAt = (x: number, z: number): boolean => obstacleAt(this.layout, worldToTile(x), worldToTile(z)) > 0;

  obstacle(tx: number, ty: number): number {
    return obstacleAt(this.layout, tx, ty);
  }

  /**
   * The hand that carries things (the pizza box, the node, its key): the other hand, or the main
   * hand in one-handed play or when the other controller is not there (0.9.0). `under` says the
   * thing must sit under the controller, clear of the pointer ray.
   */
  carryHand(): { hand: Handedness; under: boolean } {
    const main: Handedness = this.hasProfile ? this.profile.settings.hand : 'right';
    const off: Handedness = main === 'right' ? 'left' : 'right';
    const one = this.hasProfile && this.profile.settings.oneHand;
    if (!one && this.controllers.connected(off)) return { hand: off, under: false };
    return { hand: this.controllers.connected(main) ? main : off, under: true };
  }

  /** The controller that points and presses: the main hand, or the other one if the main one is missing. */
  pointerHand(): Handedness | null {
    return this.controllers.pointerHand(this.profileSettingsHand());
  }

  private profileSettingsHand(): Handedness {
    return this.hasProfile ? this.profile.settings.hand : 'right';
  }

  /**
   * Places a panel in front of the head, once (it does not follow the head afterwards, C11), fitted
   * to its size at the text size (placement.ts inFrontPose, through a Placer: a smaller size if the
   * one asked for would make its text look smaller).
   */
  placeInFront(panel: Panel, distance: number, dy: number, keepDirection = false): void {
    front.distance = distance;
    front.dy = dy;
    const h = this.player.headPosition(frontEye);
    const m = panel.mesh.position;
    // Refitting a panel already shown (the text size changed): it stays in the direction it is in.
    front.yaw = keepDirection ? Math.atan2(-(m.x - h.x), -(m.z - h.z)) : this.player.headYaw();
    front.placer.reset();
    placePanel(panel, front.placer, this.player.headPosition(frontEye), front.fn, true);
  }
}
