import { Color, Fog, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, type Object3D } from 'three';
import { AudioEngine } from '../audio/audio';
import { makeRng } from '../core/rng';
import { DesktopControls, type DesktopAction } from '../desktop/controls';
import { Battle, type BattleResult } from '../game/battle';
import type { Lane } from '../game/chart';
import type { Judgement } from '../game/judge';
import { chainReward, decide, rollFlaw, type Flaw } from '../game/node';
import { findBattleSpot } from '../game/battleSpot';
import { DESKTOP_PADS, TIP_OFFSET, VR_PADS } from '../game/padLayout';
import { applyBattleResult, goalKey } from '../game/progress';
import { EXTRAS, SIDEWAYS_SAM, type Look } from '../game/rivals';
import { translate } from '../i18n/i18n';
import type { StringKey } from '../i18n/strings';
import { SaveStore, type LoadResult } from '../save/store';
import { SAVE_KEY } from '../save/schema';
import type { Lang, SaveData, Settings } from '../save/schema';
import { DIALOG_PANEL, paintDialog } from '../ui/dialog';
import { HtmlDialog } from '../ui/htmlDialog';
import { DesktopHud } from '../ui/hud';
import { Panel } from '../ui/panel';
import { StartScreen } from '../ui/startScreen';
import { BlockGrid, CELL, GRID_Y, placeRefusal, rebuildPlaced, type PlaceContext } from '../world/blocks';
import { BlockMeshes } from '../world/blockMeshes';
import { buildCityMesh } from '../world/cityMesh';
import { Figure } from '../world/figure';
import { buildLayout, obstacleAt, type Layout } from '../world/layout';
import { MAP_H, MAP_W, TILE, tileCenter, worldToTile } from '../world/map';
import { NodeMachine } from '../world/nodeMachine';
import { COLORS } from '../world/palette';
import { castBlockRay, emptyHit } from '../world/raycast';
import { buildSky } from '../world/sky';
import { boxBlocked, nearestFree, staticBlocked, type BlockedFn } from '../world/walk';
import { emptyArc, traceArc, type ArcWorld } from '../xr/arc';
import { Comfort } from '../xr/comfort';
import { Button, Controllers, type Handedness } from '../xr/controllers';
import { startVr, vrSupported } from '../xr/session';
import { TeleportView } from '../xr/teleportView';
import { FrameStats } from './debug';
import { applySettingAction, overlayDialog, type Overlay } from './dialogs';
import { BODY_RADIUS, Player } from './player';
import { nearPose, nodePose, type Pose } from './placement';
import { paintLabel, paintMessage, paintNode, paintSam, paintSpeech, paintWrist } from './worldPanels';
import { PANEL_SIZES } from '../ui/panelSizes';

type Mode = 'start' | 'play' | 'battle';

const DESKTOP_SPEED = 3;
const SMOOTH_SPEED = 2;
const BUILD_REACH = 6;
const TALK_RANGE = 4.5;
const NODE_RANGE = 3.2;
/** Labels further away than this are hidden (they would only shimmer). */
const LABEL_RANGE = 30;
/** Seconds in VR without a controller before asking the player to pick them up. */
const NO_CONTROLLER_GRACE = 1.5;
const BREAK_MINUTES = 20;
const STICK_ON = 0.7;
const STICK_OFF = 0.3;
const UI_RAY = 8;

const head = new Vector3();
const rayO = new Vector3();
const rayD = new Vector3();
const tmp = new Vector3();
const ndc = new Vector2();
const caster = new Raycaster();
const uiHit = { button: null as string | null };
const blockHit = emptyHit();
const arc = emptyArc();
const move = { x: 0, y: 0 };
const look = { x: 0, y: 0 };
const tipL = new Vector3();
const tipR = new Vector3();
const touchHands: (Vector3 | null)[] = [null, null];
const pose: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

/** Node messages by the rule a block broke (1 too much reward, 2 wrong link, 3 unsigned). */
const REJECTED: Record<1 | 2 | 3, StringKey> = { 1: 'nodeRej1', 2: 'nodeRej2', 3: 'nodeRej3' };
const LOOK_AGAIN: Record<1 | 2 | 3, StringKey> = { 1: 'nodeOops1', 2: 'nodeOops2', 3: 'nodeOops3' };

interface PanelPick {
  panel: Panel | null;
  button: string | null;
  dist: number;
}

interface Speaker {
  figure: Figure;
  label: Panel;
  speech: Panel | null;
  home: { x: number; z: number };
  line: StringKey | null;
}

/** Everything the game needs at startup that comes from the page. */
export interface GameEnv {
  canvas: HTMLCanvasElement;
  startRoot: HTMLElement;
  hudRoot: HTMLElement;
  dialogRoot: HTMLElement;
  version: string;
  load: LoadResult;
  store: SaveStore;
}

/** Owns the scene and runs the frame loop: movement, building, the battle, the node and all UI. */
export class Game {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly player: Player;
  readonly audio = new AudioEngine();
  readonly stats = new FrameStats();
  readonly save: SaveData;
  readonly layout: Layout;
  readonly grid = new BlockGrid();
  readonly blocked: BlockedFn;
  readonly battle: Battle;
  private readonly store: SaveStore;
  private readonly blockMeshes = new BlockMeshes();
  private readonly node = new NodeMachine();
  private readonly sam: Speaker;
  private readonly speakers: Speaker[];
  private readonly samPanel = new Panel(PANEL_SIZES.sam.widthM, PANEL_SIZES.sam.heightM, PANEL_SIZES.sam.pxPerM);
  private readonly nodePanel = new Panel(PANEL_SIZES.node.widthM, PANEL_SIZES.node.heightM, PANEL_SIZES.node.pxPerM);
  private readonly vrDialog = new Panel(DIALOG_PANEL.widthM, DIALOG_PANEL.heightM, DIALOG_PANEL.pxPerM);
  private readonly controllerHint = new Panel(PANEL_SIZES.toast.widthM, PANEL_SIZES.toast.heightM, PANEL_SIZES.toast.pxPerM);
  private readonly vrToast = new Panel(PANEL_SIZES.toast.widthM, PANEL_SIZES.toast.heightM, PANEL_SIZES.toast.pxPerM);
  private readonly wrist = new Panel(PANEL_SIZES.wrist.widthM, PANEL_SIZES.wrist.heightM, PANEL_SIZES.wrist.pxPerM);
  private readonly controllers: Controllers;
  private readonly comfort: Comfort;
  private readonly teleport = new TeleportView();
  private readonly desktop: DesktopControls;
  private readonly hud: DesktopHud;
  private readonly htmlDialog: HtmlDialog;
  private readonly start: StartScreen;
  private readonly sky: Object3D;
  private readonly arcWorld: ArcWorld;
  private readonly reserved: readonly { x: number; y: number }[];
  private readonly nodeRng = makeRng(Date.now() & 0xffff);
  private mode: Mode = 'start';
  private overlay: Overlay | null = null;
  private overlayOpenedAt = 0;
  private xr = false;
  private session: XRSession | null = null;
  private placeOnNextXrFrame = false;
  private lastTime = -1;
  private playSeconds = 0;
  private nodeFlaw: Flaw | null = null;
  private nodeMsg: StringKey | null = null;
  private nodeMsgOk = true;
  private nodeShown = false;
  private aimHand: Handedness | null = null;
  private turnArmed: Record<Handedness, boolean> = { left: true, right: true };
  private teleportTarget: { x: number; z: number } | null = null;
  private smoothAmount = 0;
  private toastUntil = 0;
  private saveTimer = 0;
  private saveWarnAt = -Infinity;
  private hoverPanel: Panel | null = null;
  private pendingClick: 'place' | 'break' | null = null;
  private hoveredButton: string | null = null;
  private hudKey = -1;
  /** True while there are changes not yet written to storage. */
  private dirty = false;
  private vrStarting = false;
  private noControllerFor = 0;
  private readonly panelList: Panel[] = [];
  private readonly pick: PanelPick = { panel: null, button: null, dist: 0 };
  private readonly target: [number, number, number] = [0, 0, 0];
  private readonly rayWorld = {
    hasBlock: (x: number, y: number, z: number) => this.grid.has(x, y, z),
    obstacle: (tx: number, ty: number) => obstacleAt(this.layout, tx, ty),
  };
  private readonly placeCtx: PlaceContext;
  debugVisible = false;

  constructor(private readonly env: GameEnv) {
    this.store = env.store;
    this.save = env.load.data;
    this.renderer = new WebGLRenderer({ canvas: env.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.xr.enabled = true;
    this.player = new Player(window.innerWidth / window.innerHeight);
    this.layout = buildLayout();
    this.reserved = this.layout.reserved;
    this.adoptPlaced();
    const statics = staticBlocked(this.layout);
    this.blocked = (x, z) => statics(x, z) || this.grid.blocksWalkAt(x, z);
    this.arcWorld = {
      solidHeight: (x, z) => Math.max(obstacleAt(this.layout, worldToTile(x), worldToTile(z)), this.blockColumnTop(x, z)),
      canStand: (x, z) => x > TILE && z > TILE && x < (MAP_W - 1) * TILE && z < (MAP_H - 1) * TILE
        && !boxBlocked(this.blocked, x, z, BODY_RADIUS),
    };
    this.battle = new Battle(this.audio, { t: (k, ...a) => this.t(k, ...a) });
    this.controllers = new Controllers(this.renderer, this.player.rig);
    this.comfort = new Comfort(this.player.camera);
    this.sky = buildSky();
    this.sam = this.makeSpeaker(SIDEWAYS_SAM.name, SIDEWAYS_SAM.look, this.layout.rival, null);
    this.speakers = [
      this.sam,
      ...EXTRAS.map((e) => this.makeSpeaker(e.name, e.look, this.layout.extras.find((x) => x.id === e.id)?.at ?? this.layout.spawn, e.id === 'dj' ? 'djSoon' : 'stylistSoon')),
    ];
    // Sam wears the Neon Cap until the player wins it from him.
    this.sam.figure.setCap(!this.save.items.neonCap);
    this.placeCtx = { layout: this.layout, grid: this.grid, player: head, reserved: this.reserved };
    this.buildScene();
    this.desktop = new DesktopControls(env.canvas, (locked) => this.onLockChange(locked));
    this.desktop.onLane = (lane) => {
      if (this.mode === 'battle' && !this.overlay) this.battle.press(lane as Lane);
    };
    this.hud = new DesktopHud(env.hudRoot, () => this.openOverlay('menu'));
    this.htmlDialog = new HtmlDialog(env.dialogRoot);
    this.start = new StartScreen(env.startRoot, {
      t: (k, ...a) => this.t(k, ...a),
      lang: () => this.save.lang,
      settings: () => this.save.settings,
      setLang: (l) => this.setLang(l),
      setSetting: (k, v) => this.setSetting(k, v),
      enterVr: () => this.enterVr(),
      playOnScreen: () => this.playOnScreen(),
    }, env.version);
    this.hud.visible = false;
    this.start.setWarning(this.loadWarning(this.save.placed.length - this.grid.count));
    this.start.show();
    void vrSupported().then((ok) => this.start.setVr(ok ? 'yes' : 'no'));
    this.placeAtSpawn();
    this.blockMeshes.sync(this.grid);
    this.refreshTexts();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pauseForInterruption();
    });
    window.addEventListener('pagehide', () => {
      if (this.dirty) this.flushSave();
    });
    window.addEventListener('storage', (e) => {
      if (e.key === SAVE_KEY) this.onSaveChangedElsewhere();
    });
    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  t(key: StringKey, ...args: (string | number)[]): string {
    return translate(this.save.lang, key, ...args);
  }

  // ---------- setup ----------

  private makeSpeaker(name: string, look: Look, at: { x: number; y: number }, line: StringKey | null): Speaker {
    const figure = new Figure(look);
    const home = tileCenter(at.x, at.y);
    figure.group.position.set(home.x, 0, home.z);
    const label = new Panel(PANEL_SIZES.label.widthM, PANEL_SIZES.label.heightM, PANEL_SIZES.label.pxPerM, { mipmaps: true });
    label.draw((p) => paintLabel(p, name));
    label.mesh.position.set(home.x, 2.0, home.z);
    const speech = line ? new Panel(PANEL_SIZES.speech.widthM, PANEL_SIZES.speech.heightM, PANEL_SIZES.speech.pxPerM) : null;
    if (speech) speech.visible = false;
    return { figure, label, speech, home, line };
  }

  private buildScene(): void {
    const sky = new Color(COLORS.skyHorizon);
    this.scene.background = sky;
    this.scene.fog = new Fog(sky, 45, 190);
    this.scene.add(this.sky, buildCityMesh(this.layout), this.blockMeshes.mesh, this.blockMeshes.placeOutline, this.blockMeshes.breakOutline);
    this.scene.add(this.player.rig, this.teleport.group, this.battle.group);
    for (const s of this.speakers) {
      this.scene.add(s.figure.group, s.label.mesh);
      if (s.speech) this.scene.add(s.speech.mesh);
    }
    this.samPanel.visible = false;
    this.scene.add(this.samPanel.mesh);
    const n = tileCenter(this.layout.node.x, this.layout.node.y);
    this.node.group.position.set(n.x, 0, n.z);
    this.scene.add(this.node.group, this.nodePanel.mesh, this.vrDialog.mesh, this.vrToast.mesh, this.controllerHint.mesh);
    this.controllerHint.visible = false;
    this.nodePanel.visible = false;
    this.vrDialog.visible = false;
    this.vrToast.visible = false;
    this.wrist.visible = false;
  }

  /** Where the player starts: the spawn tile, or the nearest free spot if something blocks it. */
  private spawnPoint(): { x: number; z: number } {
    const s = tileCenter(this.layout.spawn.x, this.layout.spawn.y);
    return nearestFree(this.blocked, s.x, s.z, BODY_RADIUS) ?? s;
  }

  private placeAtSpawn(): void {
    const s = this.spawnPoint();
    const r = tileCenter(this.layout.rival.x, this.layout.rival.y);
    this.player.yaw = Math.atan2(-(r.x - s.x), -(r.z - s.z));
    this.player.pitch = 0;
    this.player.rig.position.set(s.x, 0, s.z);
    this.player.applyDesktopLook();
  }

  /**
   * Fills the block grid from the save, keeping only blocks the placement rules allow. Blocks
   * that had to go are given back to the player's supply.
   */
  private adoptPlaced(): number {
    const { grid, dropped } = rebuildPlaced(this.layout, this.save.placed, this.reserved);
    this.grid.clear();
    for (const [x, y, z] of grid.cells()) this.grid.add(x, y, z);
    this.save.blocks += dropped;
    return dropped;
  }

  private loadWarning(dropped: number): string {
    const l = this.env.load;
    if (this.store.blocked === 'newer') return this.t('saveWarnNewer');
    if (l.backupKey) return this.t('saveWarnBackup');
    if (this.store.failing) return this.t('saveWarnFail');
    if (l.issues.length > 0 || dropped > 0) return this.t('saveWarnFixed');
    return '';
  }

  private resize(): void {
    if (this.xr) return;
    this.player.camera.aspect = window.innerWidth / window.innerHeight;
    this.player.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------- entering and leaving play ----------

  private playOnScreen(): void {
    this.audio.start();
    this.start.hide();
    this.mode = 'play';
    this.hud.visible = true;
    this.desktop.enabled = true;
    this.desktop.clear();
    this.hud.setCrosshair(false);
    this.desktop.requestLock();
    this.env.canvas.focus();
  }

  private enterVr(): void {
    // A second click while the first request is still running must not report a failure.
    if (this.vrStarting || this.xr) return;
    this.vrStarting = true;
    this.audio.start();
    startVr(this.renderer, { onEnd: () => this.onVrEnd(), onHidden: () => this.pauseForInterruption() })
      .then((session) => {
        this.session = session;
        this.xr = true;
        this.player.setXr(true, this.save.settings.posture);
        this.placeOnNextXrFrame = true;
        this.start.hide();
        this.hud.visible = false;
        this.desktop.enabled = false;
        this.mode = 'play';
        this.attachWrist();
      })
      .catch(() => this.start.setVr('failed'))
      .finally(() => {
        this.vrStarting = false;
      });
  }

  private onVrEnd(): void {
    this.session = null;
    this.xr = false;
    this.hudKey = -1;
    this.player.setXr(false, this.save.settings.posture);
    this.leavePlay();
  }

  private leavePlay(): void {
    if (this.battle.active) this.endBattle();
    this.closeOverlay();
    this.mode = 'start';
    this.hud.visible = false;
    this.desktop.enabled = false;
    this.desktop.releaseLock();
    this.stopTeleport();
    this.blockMeshes.hideTargets();
    this.wrist.visible = false;
    this.controllerHint.visible = false;
    const h = this.player.headPosition(head);
    this.player.rig.position.set(h.x, 0, h.z);
    this.player.applyDesktopLook();
    this.flushSave();
    this.start.show();
  }

  private exitPlay(): void {
    if (this.session) void this.session.end().catch(() => undefined);
    else this.leavePlay();
  }

  // ---------- settings, language, saving ----------

  private setLang(l: Lang): void {
    this.save.lang = l;
    this.persist();
    this.refreshTexts();
    this.start.render();
  }

  private setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void {
    this.save.settings[k] = v;
    this.settingsChanged();
  }

  private settingsChanged(): void {
    this.player.applyPosture(this.save.settings.posture);
    this.attachWrist();
    this.persist();
  }

  /** Redraws every text panel in the current language. */
  private refreshTexts(): void {
    this.samPanel.draw((p) => paintSam(p, (k, ...a) => this.t(k, ...a)));
    for (const s of this.speakers) {
      const line = s.line;
      if (s.speech && line) s.speech.draw((p) => paintSpeech(p, this.t(line)));
    }
    this.drawNodePanel();
    this.hudKey = -1;
    this.hud.setHints([
      this.t('hintMove'), this.t('hintLook'), this.t('hintPlace'), this.t('hintBreak'), this.t('hintTalk'), this.t('hintNode'), this.t('hintMenu'),
    ], this.t('menu'));
    this.battle.refresh();
    if (this.overlay) this.showOverlay();
  }

  persist(): void {
    this.dirty = true;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flushSave(), 250);
  }

  private flushSave(): void {
    window.clearTimeout(this.saveTimer);
    this.save.placed = this.grid.cells().map(([x, y, z]) => [x, y, z]);
    const outcome = this.store.save(this.save);
    if (outcome === 'saved') {
      this.dirty = false;
      return;
    }
    const now = performance.now();
    if (now - this.saveWarnAt > 30000 || outcome === 'conflict') {
      this.saveWarnAt = now;
      const b = this.store.blocked;
      this.toast(this.t(b === 'otherTab' ? 'saveWarnOtherTab' : b === 'newer' ? 'saveWarnNewer' : 'saveWarnFail'), 6);
    }
  }

  /**
   * Another tab saved. With nothing unsaved here and no battle running, take its progress;
   * otherwise stop saving in this tab (the store refuses) and tell the player.
   */
  private onSaveChangedElsewhere(): void {
    if (this.dirty || this.battle.active || this.store.blocked !== 'none') {
      this.flushSave();
      return;
    }
    const r = this.store.reload(this.save.lang);
    if (this.store.blocked !== 'none') return;
    Object.assign(this.save, r.data);
    this.adoptPlaced();
    this.blockMeshes.sync(this.grid);
    this.nodeFlaw = null;
    this.nodeMsg = null;
    this.hudKey = -1;
    this.sam.figure.setCap(!this.save.items.neonCap);
    this.refreshTexts();
    this.start.render();
    if (this.mode !== 'start') this.toast(this.t('saveReloaded'), 4);
  }

  // ---------- overlays (menu, settings, break, pause) ----------

  private openOverlay(o: Overlay): void {
    if (this.mode === 'start') return;
    this.overlay = o;
    this.overlayOpenedAt = performance.now();
    this.audio.pause();
    this.desktop.releaseLock();
    this.stopTeleport();
    if (this.xr) this.placeInFront(this.vrDialog.mesh, DIALOG_PANEL.distanceM, -0.15);
    this.showOverlay();
  }

  private showOverlay(): void {
    if (!this.overlay) return;
    const d = overlayDialog(this.overlay, {
      t: (k, ...a) => this.t(k, ...a), settings: this.save.settings, lang: this.save.lang, xr: this.xr, breakMinutes: BREAK_MINUTES,
      inBattle: this.battle.active,
    });
    if (this.xr) {
      this.vrDialog.visible = true;
      this.vrDialog.draw((p) => paintDialog(p, d));
    } else {
      this.htmlDialog.show(d, (id) => this.action(id));
    }
  }

  private closeOverlay(): void {
    if (!this.overlay) return;
    this.overlay = null;
    this.vrDialog.visible = false;
    this.htmlDialog.hide();
    this.audio.resume();
  }

  private resumePlay(): void {
    this.closeOverlay();
    if (!this.xr && this.mode !== 'start') this.desktop.requestLock();
  }

  private pauseForInterruption(): void {
    if (this.mode === 'start' || this.overlay) return;
    this.openOverlay('paused');
  }

  private onLockChange(locked: boolean): void {
    this.hud.setCrosshair(locked);
    if (!locked && this.mode !== 'start' && !this.overlay && !this.xr) this.openOverlay('menu');
  }

  /** Every button, key and panel action ends up here. */
  private action(id: string): void {
    this.audio.sfx('click');
    if (id === 'menu:resume' || id === 'break:ok') this.resumePlay();
    else if (id === 'menu:settings') this.switchOverlay('settings');
    else if (id === 'menu:language') this.switchOverlay('language');
    else if (id === 'menu:exit') this.exitPlay();
    else if (id === 'nav:back') this.switchOverlay('menu');
    else if (id === 'wrist:menu') this.openOverlay('menu');
    else if (id === 'lang:en' || id === 'lang:et') this.setLang(id === 'lang:en' ? 'en' : 'et');
    else if (id.startsWith('set:')) {
      // Sitting or standing would shift the player against the pads, so it waits for the battle to end.
      const postureLocked = this.battle.active && id.startsWith('set:posture:');
      if (!postureLocked && applySettingAction(id, this.save.settings)) this.settingsChanged();
      this.showOverlay();
    } else if (id === 'sam:start') this.startBattle();
    else if (id === 'battle:continue') this.endBattle();
    else if (id === 'node:accept' || id === 'node:reject') this.decideNode(id === 'node:accept');
  }

  private switchOverlay(o: Overlay): void {
    this.overlay = o;
    this.showOverlay();
  }

  // ---------- frame loop ----------

  private frame(time: number): void {
    const started = performance.now();
    this.stats.begin(time);
    const dt = this.lastTime < 0 ? 0 : Math.min(0.1, (time - this.lastTime) / 1000);
    this.lastTime = time;
    if (this.xr) {
      this.player.rig.updateMatrixWorld();
      this.renderer.xr.updateCamera(this.player.camera);
      if (this.placeOnNextXrFrame) this.placeXrAtSpawn();
      this.controllers.update();
    } else {
      this.player.applyDesktopLook();
    }
    this.player.headPosition(head);
    this.audio.update();
    if (this.mode !== 'start') this.updatePlay(dt);
    this.updateCharacters(time / 1000);
    this.sky.position.set(head.x, 0, head.z);
    this.comfort.update(dt, this.smoothAmount, this.save.settings.vignette, this.headInside());
    this.updateHud();
    this.renderer.render(this.scene, this.player.camera);
    this.stats.end(this.renderer, started);
    if (this.debugVisible) this.hud.setDebug(this.stats.text());
  }

  /** In VR the player can walk into a wall in their room; the view then dims (see Comfort). */
  private headInside(): boolean {
    return this.xr && this.mode !== 'start' && this.blocked(head.x, head.z);
  }

  /** Cancels any teleport in progress and clears the fade, so the view is never left dark. */
  private stopTeleport(): void {
    this.teleportTarget = null;
    this.aimHand = null;
    this.teleport.hide();
    this.comfort.reset();
  }

  /** In VR without any controller (hands only, or switched off), ask for the controllers. */
  private updateControllerHint(dt: number): void {
    const none = this.xr && !this.controllers.connected('left') && !this.controllers.connected('right');
    this.noControllerFor = none ? this.noControllerFor + dt : 0;
    const show = this.noControllerFor > NO_CONTROLLER_GRACE;
    if (show && !this.controllerHint.visible) {
      this.controllerHint.draw((p) => paintMessage(p, this.t('needControllers')));
      this.placeInFront(this.controllerHint.mesh, 1.6, -0.1);
    }
    this.controllerHint.visible = show;
  }

  private updatePlay(dt: number): void {
    this.updateControllerHint(dt);
    if (this.xr) this.xrGlobalInput();
    else this.desktopGlobalInput();
    this.smoothAmount = 0;
    if (!this.overlay) {
      if (this.mode === 'battle') this.updateBattle(dt);
      else this.updateCity(dt);
      this.playSeconds += dt;
      if (this.playSeconds >= BREAK_MINUTES * 60 && this.mode === 'play') {
        this.playSeconds = 0;
        this.openOverlay('break');
      }
    } else {
      this.blockMeshes.hideTargets();
    }
    if (!this.xr) this.hud.setHintsVisible(this.mode === 'play' && !this.samPanel.visible && !this.nodePanel.visible);
    this.updatePointer();
    this.updateTeleport();
    if (this.toastUntil && performance.now() > this.toastUntil) {
      this.vrToast.visible = false;
      this.toastUntil = 0;
    }
    this.hud.update();
  }

  private xrGlobalInput(): void {
    const c = this.controllers;
    // Controllers connect after the session starts (and can swap); keep the wrist panel on the right one.
    if (this.wrist.mesh.parent !== c.hands[this.save.settings.hand === 'right' ? 'left' : 'right'].grip) this.attachWrist();
    if (c.justPressed('left', Button.B) || c.justPressed('right', Button.B)) {
      if (this.overlay) this.resumePlay();
      else this.openOverlay('menu');
    } else if (!this.overlay && this.pointerHand() && c.justPressed(this.pointerHand()!, Button.A)) {
      this.interact();
    }
  }

  private desktopGlobalInput(): void {
    let a: DesktopAction | undefined;
    while ((a = this.desktop.takeAction()) !== undefined) this.desktopAction(a);
    this.desktop.takeLook(look);
    if (!this.overlay) {
      this.player.yaw -= look.x;
      this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch - look.y));
    }
  }

  private desktopAction(a: DesktopAction): void {
    if (a === 'debug') {
      this.debugVisible = !this.debugVisible;
      if (!this.debugVisible) this.hud.setDebug(null);
      return;
    }
    if (a === 'menu') {
      // Esc both releases the mouse and arrives as a key; ignore the echo.
      if (this.overlay && performance.now() - this.overlayOpenedAt > 300) this.resumePlay();
      else if (!this.overlay) this.openOverlay('menu');
      return;
    }
    if (this.overlay) return;
    if (a === 'interact') {
      this.interact();
    } else if ((a === 'accept' || a === 'reject') && this.nodeShown && this.nodeFlaw !== null) {
      this.action(a === 'accept' ? 'node:accept' : 'node:reject');
    } else if (a === 'place' || a === 'break') {
      this.pendingClick = a;
    }
  }

  // ---------- city: movement, proximity, building ----------

  private updateCity(dt: number): void {
    if (this.xr) this.xrMove(dt);
    else this.desktopMove(dt);
    this.player.headPosition(head);
    this.updateProximity();
  }

  private desktopMove(dt: number): void {
    this.desktop.moveAxes(move);
    if (move.x === 0 && move.y === 0) return;
    const len = Math.hypot(move.x, move.y);
    const s = (DESKTOP_SPEED * dt) / len;
    const sin = Math.sin(this.player.yaw);
    const cos = Math.cos(this.player.yaw);
    const dx = (-sin * move.y + cos * move.x) * s;
    const dz = (-cos * move.y - sin * move.x) * s;
    this.player.walk(dx, dz, this.blocked);
  }

  private xrMove(dt: number): void {
    const s = this.save.settings;
    const main = s.hand;
    const off: Handedness = main === 'right' ? 'left' : 'right';
    const c = this.controllers.hands;
    this.snapTurn(main, c[main].stickX);
    if (s.move === 'teleport') this.snapTurn(off, c[off].stickX);
    if (s.move === 'smooth') {
      const x = c[off].stickX;
      const y = c[off].stickY;
      const mag = Math.min(1, Math.hypot(x, y));
      if (mag > 0.15) {
        const yaw = this.player.headYaw();
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        const sp = (SMOOTH_SPEED * dt * mag) / Math.hypot(x, y);
        this.player.walk((sin * y + cos * x) * sp, (cos * y - sin * x) * sp, this.blocked);
        this.smoothAmount = mag;
      }
    }
    if (this.teleportTarget) return;
    if (this.aimHand) {
      if (c[this.aimHand].stickY > -STICK_OFF) this.releaseTeleport();
    } else if (pushedForward(c[main])) {
      this.aimHand = main;
    } else if (s.move === 'teleport' && pushedForward(c[off])) {
      this.aimHand = off;
    }
  }

  private snapTurn(h: Handedness, x: number): void {
    if (Math.abs(x) < STICK_OFF) {
      this.turnArmed[h] = true;
      return;
    }
    if (!this.turnArmed[h] || Math.abs(x) < STICK_ON || this.aimHand === h) return;
    this.turnArmed[h] = false;
    const step = (this.save.settings.turn * Math.PI) / 180;
    this.player.turnAroundHead(x > 0 ? -step : step);
  }

  private updateTeleport(): void {
    if (this.teleportTarget) {
      if (this.comfort.dark) {
        this.player.placeHeadAt(this.teleportTarget.x, this.teleportTarget.z);
        this.teleportTarget = null;
        this.comfort.fadeIn();
      }
      return;
    }
    const h = this.aimHand;
    if (!h || !this.xr || this.overlay || this.mode !== 'play') {
      this.teleport.hide();
      return;
    }
    const ray = this.controllers.hands[h].ray;
    rayO.setFromMatrixPosition(ray.matrixWorld);
    rayD.set(0, 0, -1).transformDirection(ray.matrixWorld);
    traceArc(this.arcWorld, rayO.x, rayO.y, rayO.z, rayD.x, rayD.y, rayD.z, 0, this.teleport.points, arc);
    this.teleport.show(arc);
  }

  private releaseTeleport(): void {
    this.aimHand = null;
    this.teleport.hide();
    if (!arc.valid) return;
    this.teleportTarget = { x: arc.x, z: arc.z };
    this.comfort.fadeOut();
  }

  /** Shows talk and node panels when the player is near. */
  private updateProximity(): void {
    for (const s of this.speakers) {
      if (!s.speech) continue;
      const near = dist2(head, s.home) < TALK_RANGE * TALK_RANGE;
      s.speech.visible = near;
      if (near) this.placeNear(s.speech.mesh, s.home, 0.5);
    }
    const samNear = dist2(head, this.sam.home) < TALK_RANGE * TALK_RANGE;
    this.samPanel.visible = samNear;
    if (samNear) this.placeNear(this.samPanel.mesh, this.sam.home, 0.6);
    const n = tileCenter(this.layout.node.x, this.layout.node.y);
    const nodeNear = dist2(head, n) < NODE_RANGE * NODE_RANGE;
    if (nodeNear && !this.nodeShown) this.openNode();
    this.nodeShown = nodeNear;
    this.nodePanel.visible = nodeNear;
    if (nodeNear) applyPose(this.nodePanel.mesh, nodePose(head, n, this.nodePanel.widthM / 2, pose));
  }

  /** A talk panel on the way to a character, at reading distance, facing and tilted to the eye. */
  private placeNear(o: Object3D, at: { x: number; z: number }, side: number): void {
    applyPose(o, nearPose(head, at, side, pose));
  }

  // ---------- pointer: panels first, then building ----------

  private updatePointer(): void {
    const ok = this.pointerRay();
    const select = this.xr ? this.xrSelect() : this.pendingClick === 'place';
    const breakPress = this.xr ? this.xrBreak() : this.pendingClick === 'break';
    this.pendingClick = null;
    if (!ok) {
      this.setHover(null, null);
      this.blockMeshes.hideTargets();
      this.controllers.showPointer(null, 0);
      return;
    }
    const ui = this.pickPanel();
    if (ui?.panel) {
      this.controllers.showPointer(this.pointerHand(), ui.dist);
      this.blockMeshes.hideTargets();
      this.setHover(ui.panel, ui.button);
      if (select && ui.button) this.action(ui.button);
      return;
    }
    this.setHover(null, null);
    const canBuild = this.mode === 'play' && !this.overlay && !this.aimHand;
    this.controllers.showPointer(canBuild || this.overlay ? this.pointerHand() : null, canBuild ? this.buildTarget() : UI_RAY);
    if (!canBuild) {
      this.blockMeshes.hideTargets();
      return;
    }
    if (select) this.placeBlock();
    if (breakPress) this.breakBlock();
  }

  /** The controller that points and presses: the main hand, or the other one if the main one is missing. */
  private pointerHand(): Handedness | null {
    return this.controllers.pointerHand(this.save.settings.hand);
  }

  private xrSelect(): boolean {
    const h = this.pointerHand();
    return !!h && this.controllers.justPressed(h, Button.Trigger);
  }

  /** Enter or E on desktop, A or X in VR: start the battle near Sam, or continue after it. */
  private interact(): void {
    if (this.battle.showingResult) this.action('battle:continue');
    else if (this.mode === 'play' && this.samPanel.visible) this.action('sam:start');
  }

  private xrBreak(): boolean {
    const h = this.pointerHand();
    return !!h && this.controllers.justPressed(h, Button.Grip);
  }

  /** Sets rayO and rayD from the main controller (VR) or the camera (desktop). */
  private pointerRay(): boolean {
    if (this.xr) {
      const h = this.pointerHand();
      if (!h) return false;
      const hand = this.controllers.hands[h];
      rayO.setFromMatrixPosition(hand.ray.matrixWorld);
      rayD.set(0, 0, -1).transformDirection(hand.ray.matrixWorld);
      return true;
    }
    if (this.overlay) return false;
    if (this.desktop.locked) ndc.set(0, 0);
    else ndc.set(this.desktop.mouseX, this.desktop.mouseY);
    this.player.camera.updateMatrixWorld();
    caster.setFromCamera(ndc, this.player.camera);
    rayO.copy(caster.ray.origin);
    rayD.copy(caster.ray.direction);
    return true;
  }

  /** The panels the pointer can use right now (written into a reused list). */
  private interactivePanels(): readonly Panel[] {
    const list = this.panelList;
    list.length = 0;
    if (this.overlay) {
      if (this.xr) list.push(this.vrDialog);
      return list;
    }
    if (this.xr && this.wrist.visible) list.push(this.wrist);
    if (this.battle.showingResult) list.push(this.battle.panel);
    if (this.mode === 'play') list.push(this.samPanel, this.nodePanel);
    return list;
  }

  private pickPanel(): PanelPick | null {
    const best = this.pick;
    best.panel = null;
    for (const p of this.interactivePanels()) {
      const d = p.raycast(rayO, rayD, uiHit);
      if (d < 0 || d > UI_RAY || (best.panel && d >= best.dist)) continue;
      best.panel = p;
      best.button = uiHit.button;
      best.dist = d;
    }
    return best.panel ? best : null;
  }

  private setHover(panel: Panel | null, button: string | null): void {
    if (this.hoverPanel && this.hoverPanel !== panel) this.hoverPanel.setHover(null);
    this.hoverPanel = panel;
    this.hoveredButton = button;
    panel?.setHover(button);
  }

  /** Finds what the build ray points at and shows the outlines. Returns the ray length to draw. */
  private buildTarget(): number {
    castBlockRay(this.rayWorld, rayO.x, rayO.y, rayO.z, rayD.x, rayD.y, rayD.z, BUILD_REACH, blockHit);
    this.blockMeshes.hideTargets();
    if (blockHit.kind === 'block') this.blockMeshes.showBreak(...blockHit.cell);
    const target = this.placeCell();
    if (target && this.canPlace(target) === 'none') this.blockMeshes.showPlace(target[0], target[1], target[2]);
    return blockHit.kind === 'none' ? BUILD_REACH : blockHit.distance;
  }

  /** Where a block would go: on the ground cell hit, or against the face of the block hit. */
  private placeCell(): [number, number, number] | null {
    const c = blockHit.cell;
    const t = this.target;
    if (blockHit.kind === 'ground') {
      t[0] = c[0]; t[1] = 0; t[2] = c[2];
      return t;
    }
    if (blockHit.kind !== 'block') return null;
    t[0] = c[0] + blockHit.normal[0]; t[1] = c[1] + blockHit.normal[1]; t[2] = c[2] + blockHit.normal[2];
    return t;
  }

  private canPlace(c: [number, number, number]): ReturnType<typeof placeRefusal> {
    return placeRefusal(this.placeCtx, c[0], c[1], c[2]);
  }

  private placeBlock(): void {
    const c = this.placeCell();
    if (!c) return;
    if (this.save.blocks <= 0) {
      this.toast(this.t('noBlocks'), 3);
      return;
    }
    if (this.canPlace(c) !== 'none') {
      this.toast(this.t('cantBuild'), 2);
      return;
    }
    this.grid.add(c[0], c[1], c[2]);
    this.save.blocks--;
    this.afterBlockChange();
  }

  private breakBlock(): void {
    if (blockHit.kind !== 'block') return;
    this.grid.remove(blockHit.cell[0], blockHit.cell[1], blockHit.cell[2]);
    this.save.blocks++;
    this.afterBlockChange();
  }

  private afterBlockChange(): void {
    this.blockMeshes.sync(this.grid);
    this.audio.sfx('block');
    const h = this.pointerHand();
    if (this.xr && h) this.controllers.pulse(h, 0.3, 30);
    this.persist();
  }

  private blockColumnTop(x: number, z: number): number {
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let y = GRID_Y - 1; y >= 0; y--) if (this.grid.has(cx, y, cz)) return (y + 1) * CELL;
    return 0;
  }

  // ---------- dance battle ----------

  private startBattle(): void {
    if (this.mode !== 'play') return;
    const pads = this.xr ? VR_PADS : DESKTOP_PADS;
    const padDepth = Math.max(...pads.pads.map((p) => -p[2]));
    // Lay the battle out where there is room: straight ahead if possible, else turned.
    const spot = findBattleSpot(this.blocked, head.x, head.z, this.player.headYaw(), padDepth);
    if (!spot) {
      this.toast(this.t('noRoomToDance'), 4);
      return;
    }
    const { yaw, track } = spot;
    this.stopTeleport();
    this.mode = 'battle';
    this.samPanel.visible = false;
    this.sam.label.visible = false;
    this.blockMeshes.hideTargets();
    if (!this.xr) {
      this.player.yaw = yaw;
      this.player.pitch = 0;
    }
    this.battle.start(SIDEWAYS_SAM, this.sam.figure, head.x, head.z, yaw, head.y, track, this.xr ? 'xr' : 'desktop');
  }

  private updateBattle(dt: number): void {
    if (this.xr) {
      touchHands[0] = this.tip('left', tipL);
      touchHands[1] = this.tip('right', tipR);
      this.battle.touch(touchHands, this.onPadHit);
    }
    const result = this.battle.update(dt, this.sam.figure);
    if (result) this.onBattleResult(result);
  }

  /** A light haptic pulse on the hand that hit a pad in time. */
  private readonly onPadHit = (hand: number, j: Judgement): void => {
    if (j === 'perfect' || j === 'good') this.controllers.pulse(hand === 0 ? 'left' : 'right', j === 'perfect' ? 0.6 : 0.35, 40);
  };

  /** Controller tip in world space: a little in front of the grip. */
  private tip(h: Handedness, out: Vector3): Vector3 | null {
    const hand = this.controllers.hands[h];
    if (!hand.source) return null;
    return out.set(0, 0, -TIP_OFFSET).applyMatrix4(hand.grip.matrixWorld);
  }

  private onBattleResult(r: BattleResult): void {
    const reward = applyBattleResult(this.save, r.won, r.score);
    const lines: string[] = [];
    if (r.won) {
      if (reward.newCap) lines.push(this.t('gotCap'));
      lines.push(`${this.t('coinsWon', reward.coins)}   ${this.t('blocksWon', reward.blocks)}`);
      lines.push(this.t('blockSent'));
      this.nodeFlaw = null;
      this.nodeMsg = null;
    }
    this.battle.showResult(lines);
    this.drawNodePanel();
    this.flushSave();
  }

  private endBattle(): void {
    this.battle.close();
    const f = this.sam.figure;
    f.setPose('idle', 0);
    f.setCap(!this.save.items.neonCap);
    f.group.position.set(this.sam.home.x, 0, this.sam.home.z);
    f.group.rotation.set(0, 0, 0);
    this.scene.add(f.group);
    this.sam.label.visible = true;
    this.mode = this.mode === 'start' ? 'start' : 'play';
    this.desktop.clear();
  }

  // ---------- node ----------

  private openNode(): void {
    if (this.save.node.pending > 0 && this.nodeFlaw === null) this.nodeFlaw = rollFlaw(this.nodeRng);
    if (this.save.node.pending <= 0) this.nodeFlaw = null;
    this.drawNodePanel();
  }

  private decideNode(accept: boolean): void {
    if (this.nodeFlaw === null) return;
    const flaw = this.nodeFlaw;
    const v = decide(this.save.node, flaw, accept);
    if (v === 'accepted' || v === 'rejected') {
      this.nodeMsg = v === 'accepted' || flaw === 0 ? 'nodeOk' : REJECTED[flaw];
      this.nodeMsgOk = true;
      if (v === 'accepted') this.rewardChain();
      this.nodeFlaw = this.save.node.pending > 0 ? rollFlaw(this.nodeRng) : null;
      this.audio.sfx('win');
      this.persist();
    } else if (v === 'wrongAccept' || v === 'wrongReject') {
      this.nodeMsg = v === 'wrongAccept' && flaw !== 0 ? LOOK_AGAIN[flaw] : 'nodeOopsGood';
      this.nodeMsgOk = false;
      this.audio.sfx('miss');
    }
    this.drawNodePanel();
  }

  /** Chain milestones from the 2D game: a message at 10, 25, 50 and 100, and +10 blocks at 20, 40 and 60. */
  private rewardChain(): void {
    const h = this.save.node.height;
    const r = chainReward(h);
    this.save.blocks += r.blocks;
    if (r.festival) this.toast(this.t('nodeFestival'), 6);
    else if (r.milestone) this.toast(this.t('nodeMilestone', h), 4);
  }

  private drawNodePanel(): void {
    this.node.setWaiting(this.save.node.pending > 0);
    this.nodePanel.draw((p) => paintNode(p, (k, ...a) => this.t(k, ...a), {
      node: this.save.node, flaw: this.nodeFlaw, message: this.nodeMsg, messageOk: this.nodeMsgOk,
    }));
  }

  // ---------- characters, HUD, wrist, toasts ----------

  private updateCharacters(now: number): void {
    for (const s of this.speakers) {
      if (!(this.battle.active && s === this.sam)) {
        s.figure.update(now);
        s.figure.group.rotation.y = Math.atan2(head.x - s.home.x, head.z - s.home.z);
      }
      s.label.mesh.rotation.y = Math.atan2(head.x - s.home.x, head.z - s.home.z);
      s.label.visible = !(this.battle.active && s === this.sam) && dist2(head, s.home) < LABEL_RANGE * LABEL_RANGE;
    }
  }

  private updateHud(): void {
    const s = this.save;
    // A cheap fingerprint of everything shown, so strings are only built when something changed.
    const key = ((((s.coins * 31 + s.blocks) * 31 + s.node.height) * 31 + s.node.pending) * 31 + s.wins.r1) * 4
      + (s.items.neonCap ? 2 : 0) + (s.lang === 'et' ? 1 : 0);
    const debugTick = this.xr && this.debugVisible && this.stats.frames % 30 === 0;
    if (key === this.hudKey && !debugTick) return;
    this.hudKey = key;
    const goal = this.t('goal', this.t(goalKey(s)));
    const cap = this.t(s.items.neonCap ? 'capOwned' : 'capMissing');
    if (!this.xr) {
      this.hud.setStats({
        coins: this.t('coins', s.coins), blocks: this.t('blocks', s.blocks), chain: this.t('chain', s.node.height),
        goal, cap, capOwned: s.items.neonCap,
      });
      return;
    }
    const debug = this.debugVisible ? `${this.stats.frameMs.toFixed(1)} ms  ${this.stats.calls} calls  ${this.stats.triangles} tris` : null;
    this.wrist.draw((p) => paintWrist(p, (k, ...a) => this.t(k, ...a), {
      lines: [this.t('coins', s.coins), this.t('blocks', s.blocks), this.t('chain', s.node.height)],
      goal, cap, capOwned: s.items.neonCap, debug,
    }));
  }

  /** The wrist panel sits on the inside of the non-dominant wrist, tilted towards the eyes. */
  private attachWrist(): void {
    const off: Handedness = this.save.settings.hand === 'right' ? 'left' : 'right';
    const grip = this.controllers.hands[off].grip;
    grip.add(this.wrist.mesh);
    this.wrist.mesh.position.set(0, 0.06, 0.1);
    this.wrist.mesh.rotation.set(-1.0, 0, 0);
    this.wrist.visible = this.xr;
    this.hudKey = -1;
  }

  toast(text: string, seconds: number): void {
    if (!this.xr) {
      this.hud.toast(text, seconds);
      return;
    }
    this.vrToast.draw((p) => paintMessage(p, text));
    this.placeInFront(this.vrToast.mesh, 1.7, -0.45);
    this.vrToast.visible = true;
    this.toastUntil = performance.now() + seconds * 1000;
  }

  /** Places an object in the world in front of the head (it does not follow the head afterwards). */
  private placeInFront(o: Object3D, distance: number, dy: number): void {
    const yaw = this.player.headYaw();
    this.player.headPosition(tmp);
    o.position.set(tmp.x - Math.sin(yaw) * distance, tmp.y + dy, tmp.z - Math.cos(yaw) * distance);
    o.rotation.set(0, yaw, 0);
  }

  private placeXrAtSpawn(): void {
    this.placeOnNextXrFrame = false;
    const s = tileCenter(this.layout.spawn.x, this.layout.spawn.y);
    const r = tileCenter(this.layout.rival.x, this.layout.rival.y);
    const want = Math.atan2(-(r.x - s.x), -(r.z - s.z));
    this.player.turnAroundHead(want - this.player.headYaw());
    this.player.placeHeadAt(s.x, s.z);
    this.player.rig.updateMatrixWorld();
    this.renderer.xr.updateCamera(this.player.camera);
  }

  // ---------- test hook ----------

  /** A read-mostly view of the game for automated tests (only exposed in debug mode). */
  hook(): Record<string, unknown> {
    return {
      snapshot: () => ({
        mode: this.mode, overlay: this.overlay, xr: this.xr, frames: this.stats.frames,
        head: { x: head.x, y: head.y, z: head.z }, yaw: this.player.headYaw(),
        coins: this.save.coins, blocks: this.save.blocks, placed: this.grid.count, wins: this.save.wins.r1,
        cap: this.save.items.neonCap, node: { ...this.save.node }, nodeFlaw: this.nodeFlaw, nodeMsg: this.nodeMsg,
        nodePanel: this.nodePanel.visible, samPanel: this.samPanel.visible, battle: this.battle.active,
        battleResult: this.battle.showingResult, aiming: this.aimHand, audioClock: this.audio.usingAudioClock,
        controllers: { left: this.controllers.connected('left'), right: this.controllers.connected('right') },
        teleporting: this.teleportTarget !== null, pointerLocked: this.desktop.locked,
        darkness: this.comfort.darkness, vignette: this.comfort.vignetteStrength, hover: this.hoverPanel ? this.hoveredButton : null, pointerHand: this.xr ? this.pointerHand() : null,
        controllerHint: this.controllerHint.visible, wrist: this.wrist.visible && this.wrist.mesh.parent !== null,
        vrDialog: this.vrDialog.visible, nodePanelPose: { x: this.nodePanel.mesh.position.x, y: this.nodePanel.mesh.position.y, z: this.nodePanel.mesh.position.z, pitch: this.nodePanel.mesh.rotation.x }, saveBlocked: this.store.blocked, dirty: this.dirty,
        hudUploads: this.battle.hudUploads, panelUploads: this.vrDialog.uploads + this.nodePanel.uploads + this.samPanel.uploads + this.wrist.uploads,
      }),
      battleNotes: () => ({ time: this.battle.time(), notes: this.battle.notes().map((n) => ({ t: n.t, lane: n.lane, state: n.state })) }),
      stats: () => ({ frameMs: this.stats.frameMs, cpuMs: this.stats.cpuMs, calls: this.stats.calls, triangles: this.stats.triangles }),
      warp: (tx: number, ty: number, faceTx: number, faceTy: number) => {
        const p = tileCenter(tx, ty);
        const f = tileCenter(faceTx, faceTy);
        if (this.xr) {
          this.player.turnAroundHead(Math.atan2(-(f.x - p.x), -(f.z - p.z)) - this.player.headYaw());
          this.player.placeHeadAt(p.x, p.z);
        } else {
          this.player.rig.position.set(p.x, 0, p.z);
          this.player.yaw = Math.atan2(-(f.x - p.x), -(f.z - p.z));
          this.player.pitch = 0;
        }
      },
      /** Pad centres in the VR reference space (what an emulated controller position means). */
      padsInRig: () => this.battle.padsWorld().map((p) => {
        const v = this.player.rig.worldToLocal(p);
        return { x: v.x, y: v.y, z: v.z };
      }),
      /** Centre of a button on a panel, in the VR reference space, so a test can aim a controller at it. */
      buttonInRig: (panel: 'vrDialog' | 'wrist' | 'node' | 'sam' | 'battle', id: string) => {
        const p = { vrDialog: this.vrDialog, wrist: this.wrist, node: this.nodePanel, sam: this.samPanel, battle: this.battle.panel }[panel];
        const v = p.buttonWorld(id, new Vector3());
        if (!v) return null;
        this.player.rig.worldToLocal(v);
        return { x: v.x, y: v.y, z: v.z };
      },
      /** A world point in the VR reference space (where an emulated headset or controller is placed). */
      toRig: (x: number, y: number, z: number) => {
        const v = this.player.rig.worldToLocal(new Vector3(x, y, z));
        return { x: v.x, y: v.y, z: v.z };
      },
      look: (yaw: number, pitch: number) => {
        this.player.yaw = yaw;
        this.player.pitch = pitch;
      },
    };
  }
}

function pushedForward(h: { stickX: number; stickY: number }): boolean {
  return h.stickY < -STICK_ON && Math.abs(h.stickX) < STICK_ON;
}

function applyPose(o: Object3D, p: Pose): void {
  o.position.set(p.x, p.y, p.z);
  o.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
}

function dist2(a: { x: number; z: number }, b: { x: number; z: number }): number {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
}
