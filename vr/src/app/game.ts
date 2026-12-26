import { Color, Fog, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import type { DesktopAction } from '../desktop/controls';
import { isPlaceId, placeById } from '../game/places';
import type { WornId } from '../game/items';
import { isRivalId, rivalById, rivalWears } from '../game/rivals';
import { districtOpen, npcIn } from '../game/districts';
import { newProfile, type Lang, type Settings } from '../save/schema';
import type { LoadResult, SaveStore } from '../save/store';
import { StartScreen } from '../ui/startScreen';
import { buildCityMesh } from '../world/cityMesh';
import { tileCenter } from '../world/map';
import { SKY_RADIUS, buildSky, paintSky } from '../world/sky';
import { Drift } from '../world/drift';
import { clearestYaw, nearestFree } from '../world/walk';
import { Button, type Handedness } from '../xr/controllers';
import { PalmHold } from '../xr/pinch';
import { startVr, vrSupported } from '../xr/session';
import { BattleFlow } from './battleFlow';
import { Building } from './building';
import { Cast, type Character, type Talk } from './cast';
import { Core, type Feature } from './core';
import { applySettingAction, settingLocked } from './dialogs';
import { buildHook } from './hook';
import { debugLocal } from './debug';
import { Huds } from './huds';
import { Locomotion } from './locomotion';
import { NodeFeature } from './nodeFeature';
import { BREAK_MINUTES, Overlays } from './overlays';
import { BODY_RADIUS } from './player';
import { Pointer } from './pointer';
import { AcademyFeature } from './academyFeature';
import { PlacesFeature } from './placesFeature';
import { ProfilesFeature } from './profilesFeature';
import { Saving } from './saving';
import { ShopFeature } from './shopFeature';
import { StoryFeature } from './storyFeature';
import { ZoneFeature } from './zoneFeature';
import { DeliveryFeature } from './deliveryFeature';
import { TRAVEL_HOLD, TravelFeature } from './travelFeature';
import { CarsFeature } from './carsFeature';
import { HuntFeature } from './huntFeature';
import { nameOf } from '../save/profiles';
import { Panel } from '../ui/panel';
import { TEXT_SCALES } from '../ui/panelSizes';
import { FIGURE_RANGE, LABEL_RANGE } from './cast';
import type { DistrictSpec } from '../game/districts';

/** Experimental hand tracking: seconds with the hands lost before the game pauses. */
export const HANDS_LOST_PAUSE = 1;
/** A frame slower than this (milliseconds; Quest 2 shows a frame every 13.9 ms) counts as slow... */
export const SLOW_FRAME_MS = 16;
/** ...and this many seconds of slow frames in play bring the lower-detail hint. */
export const SLOW_FOR = 10;
/** Lower detail (0.9.0): the share of the fog distance still drawn, and the nearer figure and label ranges. */
const LOW_FOG = 0.7;
const LOW_FIGURE_RANGE = 25;
const LOW_LABEL_RANGE = 10;
/** Lower detail: the headset frame's size, as a share of the browser's default. */
export const LOW_FRAME_SCALE = 0.8;
import { OnlineFeature } from './onlineFeature';
import { CaptionsFeature } from './captionsFeature';
import type { Cell } from '../net/messages';

/** A trip to a build shared by code: its cells and who made it (online play). */
interface VisitTrip {
  cells: Cell[];
  code: string;
  maker: number;
  fromTwoD: boolean;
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

const look = { x: 0, y: 0 };
const jumpNow = new Vector3();
const jumpLast = new Vector3();
const palmAt = new Vector3();

/**
 * Wires the features together and runs the frame loop. The rules live in the features and in
 * src/game; this class decides only what runs when (see modes.ts for the state machine).
 */
export class Game {
  readonly core: Core;
  readonly saving: Saving;
  readonly overlays: Overlays;
  readonly huds: Huds;
  readonly building: Building;
  readonly locomotion: Locomotion;
  readonly cast: Cast;
  readonly node: NodeFeature;
  readonly battles: BattleFlow;
  readonly pointer: Pointer;
  readonly story: StoryFeature;
  readonly zone: ZoneFeature;
  readonly delivery: DeliveryFeature;
  readonly shop: ShopFeature;
  readonly profiles: ProfilesFeature;
  readonly places: PlacesFeature;
  readonly academy: AcademyFeature;
  readonly travel: TravelFeature;
  readonly hunt: HuntFeature;
  /** Driving (experimental, off unless switched on). */
  readonly cars: CarsFeature;
  /** Online play (off unless a grown-up agreed): rooms, leaderboards, builds by code. */
  readonly online: OnlineFeature;
  /** Captions for sounds (0.9.0, a setting). */
  readonly captions: CaptionsFeature;
  /** The ID of a player created this session who still chooses their look when play begins. */
  private lookPendingPid: number | null = null;
  private readonly start: StartScreen;
  readonly sky: Group;
  /** Volcano Valley's embers and Coral Deep's bubbles. */
  readonly drift = new Drift();
  /** The district's city mesh (one draw call), replaced when another district is shown. */
  private city: Mesh;
  /** A trip to another district, waiting for the view to go dark (VR), and how long it has been dark. */
  private trip: { index: number; tour: boolean; dark: number; visit: VisitTrip | null } | null = null;
  /** Where the player arrives when placed: the district's spawn (play starts) or the ferry's landing (travel). */
  private arrival: 'spawn' | 'ferry' = 'spawn';
  /** How long the last district swap took (milliseconds), for the test hook. */
  lastSwapMs = 0;
  /** How long sending the new district's textures to the GPU took on the last arrival (milliseconds). */
  lastUploadMs = 0;
  private readonly features: Feature[];
  private session: XRSession | null = null;
  private vrStarting = false;
  /**
   * Putting the VR player at the spawn: 'now' on the first frame of a session (nothing has been
   * seen yet), 'fade' after switching player during a session (moved only while the view is dark, C3).
   */
  private respawn: 'none' | 'now' | 'fade' = 'none';
  private frameFailed = false;
  private lastTime = -1;

  constructor(private readonly env: GameEnv) {
    const c = new Core(env.canvas, env.hudRoot, env.dialogRoot, env.store, env.load.data);
    this.core = c;
    this.saving = new Saving(c);
    this.overlays = new Overlays(c);
    this.huds = new Huds(c);
    this.building = new Building(c);
    this.locomotion = new Locomotion(c, (x, z) => this.building.columnTop(x, z));
    this.cast = new Cast(c);
    this.node = new NodeFeature(c);
    this.battles = new BattleFlow(c, this.cast);
    this.story = new StoryFeature(c, this.overlays, env.version);
    this.zone = new ZoneFeature(c);
    this.delivery = new DeliveryFeature(c, this.overlays);
    this.shop = new ShopFeature(c, this.overlays, this.cast);
    this.profiles = new ProfilesFeature(c, this.overlays);
    this.places = new PlacesFeature(c, this.cast);
    this.academy = new AcademyFeature(c, this.cast);
    this.travel = new TravelFeature(c, this.cast);
    this.hunt = new HuntFeature(c);
    this.cars = new CarsFeature(c, this.overlays, this.cast);
    this.online = new OnlineFeature(c, this.overlays, this.battles);
    this.captions = new CaptionsFeature(c, this.battles.battle);
    this.pointer = new Pointer(c, this.building, (out) => this.collectPanels(out), (id) => this.action(id),
      () => c.modes.mode === 'play' && !c.overlay && !this.locomotion.aimHand && c.modes.activity !== 'lesson' && c.modes.activity !== 'drive' && !c.tour);
    this.features = [
      this.overlays, this.huds, this.building, this.cars, this.locomotion, this.cast, this.node, this.battles,
      this.story, this.zone, this.delivery, this.shop, this.profiles, this.places, this.academy, this.travel, this.hunt, this.online, this.captions,
    ];

    const look = c.district.look;
    const sky = new Color(look.skyHorizon);
    c.scene.background = sky;
    c.scene.fog = new Fog(sky, look.fogNear, look.fogFar);
    this.sky = buildSky(look, c.district.mood);
    this.drift.setMood(this.driftMood());
    this.city = buildCityMesh(c.layout, c.district);
    c.scene.add(this.sky, this.city, this.drift.mesh, c.player.rig);
    this.wire();
    this.travel.go = (i, tour) => this.goTo(i, tour);
    // Experimental hand tracking: tracked hands are used only with the setting on.
    c.controllers.useHands = () => c.hasProfile && c.profile.settings.hands;
    c.hidden = () => document.hidden || (this.session !== null && this.session.visibilityState !== 'visible');
    this.online.visitBuild = (d, cells, maker, code, fromTwoD) => this.goTo(d, true, { cells, code, maker, fromTwoD });
    this.online.goHome = () => this.goTo(this.core.profile.d, false);
    this.start = new StartScreen(env.startRoot, {
      t: (k, ...a) => c.t(k, ...a),
      lang: () => c.save.lang,
      settings: () => this.startSettings(),
      profiles: () => this.profiles.summaries(),
      chooseProfile: (i) => this.chooseOnStart(i),
      newProfile: (i) => this.newOnStart(i),
      currentPlayer: () => c.profile,
      addCopy: (slot, copy) => {
        if (this.saving.dirty) this.saving.flush();
        return !this.saving.dirty && c.store.addCopy(c.save, slot, copy);
      },
      deleteProfile: (i) => this.deleteOnStart(i),
      setLang: (l) => this.setLang(l),
      setSetting: (k, v) => this.setSetting(k, v),
      enterVr: () => this.enterVr(),
      playOnScreen: () => this.playOnScreen(),
    }, env.version);
    c.hud.visible = false;
    // Showing the district may already adopt the placed blocks; either way, count what was dropped.
    this.showPlayersDistrict();
    this.building.adoptPlaced();
    const dropped = this.building.takeDropped();
    this.start.setWarning(this.saving.loadWarning(env.load, dropped));
    // A converted older save is written back at once (its original is already in a backup key),
    // so the conversion and its backup happen only once.
    if (env.load.migrated && c.store.blocked === 'none') this.saving.flush();
    this.applySettings();
    this.start.show();
    void vrSupported().then((ok) => this.start.setVr(ok ? 'yes' : 'no'));
    this.placeAtSpawn();
    this.refreshTexts();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.overlays.pauseForInterruption();
    });
    c.renderer.setAnimationLoop((time) => this.frame(time));
  }

  /** Connects the features' callbacks. */
  private wire(): void {
    const c = this.core;
    this.saving.beforeWrite = () => this.building.writeBack();
    this.saving.afterAdopt = () => this.profileChanged();
    this.overlays.onAction = (id) => this.action(id);
    this.overlays.onOpen = () => {
      this.locomotion.reset();
      // Under a menu the car stands still (a moving car was stopped in the dark before it opened).
      this.cars.paused();
    };
    // A menu (B, Esc, the wrist, the mouse let go) never stops a moving car in a lit view: black first.
    this.overlays.holdOpen = (o) => this.cars.holdMenu(o, () => this.overlays.open(o));
    // The break reminder waits while the car moves, and opens once it has stopped.
    this.overlays.breakAllowed = () => !this.cars.moving;
    this.huds.carToast = (text, seconds) => this.cars.say(text, seconds);
    // Getting in calls off an aimed teleport; one already flying refuses the car.
    this.cars.beforeEnter = () => {
      // Not while a teleport flies or a respawn waits for the dark (it would move the player after seating them).
      if (this.locomotion.teleporting || this.respawn !== 'none') return false;
      this.locomotion.reset();
      return true;
    };
    this.building.onAdopt = () => this.cars.refilter();
    c.hud.onMenu = () => this.overlays.open('menu');
    c.desktop.onLockChange = (locked) => {
      c.hud.setCrosshair(locked);
      if (!locked && c.modes.mode !== 'start' && !c.overlay && !c.xr) this.overlays.open('menu');
    };
    this.cast.talk = (ch) => this.talkFor(ch);
    this.cast.wears = (ch) => this.wearsFor(ch);
    this.huds.goalText = () => this.story.goalText();
    this.huds.goalStamp = () => this.story.goalStamp();
    this.story.activityTalk = (ch) => this.zone.talk(ch) ?? this.hunt.talk(ch) ?? this.delivery.talk(ch) ?? this.shop.talk(ch) ?? this.places.talk(ch) ?? this.academy.talk(ch) ?? this.travel.talk(ch);
    this.cast.present = (ch) => ch.key !== 'cody' || this.places.codyIsHere();
    this.places.onChanged = () => this.progressChanged();
    this.academy.onChanged = () => this.progressChanged();
    this.node.keyOffer = () => this.places.keyOffer();
    this.story.activityGoal = () => this.activityGoal();
    // Changes whenever the goal line would read differently. VR shows no seconds there, so the
    // wrist panel is not redrawn (and re-uploaded) every second.
    this.story.activityStamp = () => {
      const xr = this.core.xr;
      return (this.zone.running ? 1000 + (this.zone.outside ? 100 : 0) + (xr ? 0 : this.zone.secondsLeft) : 0)
        + (this.delivery.running ? 2000 + (xr ? 0 : this.delivery.secondsLeft) : 0)
        // The lesson count is in the goal line, and passing a lesson at the coin cap changes nothing else.
        + (c.modes.activity === 'lesson' ? 3000 + this.academy.lessonsPassed : 0)
        + (this.hunt.running ? 4000 + this.hunt.count * 100 + (xr ? 0 : this.hunt.secondsLeft) : 0)
        // In a dance room or on a visited build (online play) the goal line says so.
        + (this.online.room ? 5000 : 0) + (c.visit ? 6000 : 0);
    };
    // No battles (story or freeplay) while the event or a delivery runs; a room's song only in its room.
    this.battles.canStart = (mode) => !this.refuseBattles && (mode === 'room' ? c.modes.activity === 'room' : c.modes.activity === 'none');
    // Leaving play (a battle starts, or back to the start screen) cancels any teleport aim,
    // so a stale arc can never fire once play resumes.
    c.modes.onMode = (to) => {
      if (to !== 'play') this.locomotion.reset();
    };
    c.modes.onActivity = () => {
      this.cast.refresh();
      this.node.redraw();
      this.huds.invalidate();
    };
    this.battles.onResult = (rival, mode, r, newBest) => {
      if (mode === 'story' && r.won) this.story.afterWin(rival);
      this.online.onBattleResult(mode, rival.id, r, newBest);
    };
    this.battles.onClosed = (mode) => {
      this.progressChanged();
      if (!this.story.showCrownIfDue()) this.online.onBattleClosed(mode);
    };
    this.zone.onEnd = () => this.progressChanged();
    this.delivery.onEnd = () => this.progressChanged();
    this.hunt.onEnd = () => this.progressChanged();
    this.node.onMoved = () => this.places.nodeMoved();
    this.profiles.onSwitch = (slot, created) => this.switchProfile(slot, created);
  }

  /** The goal line while an activity runs (VR shows no seconds there: the board and the box do). */
  private activityGoal(): string | null {
    const c = this.core;
    if (this.zone.running && this.zone.outside) return c.t('zoneBackIn');
    if (this.zone.running) return c.xr ? c.t('objZoneVr') : c.t('objZone', this.zone.secondsLeft);
    if (this.delivery.running) return this.delivery.goal();
    if (this.hunt.running) return this.hunt.goal();
    if (c.modes.activity === 'key') return c.t('keyGoal');
    if (c.modes.activity === 'drive') return c.t('driveGoal');
    if (c.modes.activity === 'lesson') return c.t('acadGoal', this.academy.lessonsPassed);
    return this.online.goalLine();
  }

  /** Something in the player's progress changed: characters, the node, the mirror and the HUD show it. */
  private progressChanged(): void {
    this.cast.refresh();
    this.node.blockArrived();
    this.shop.refresh();
    this.huds.invalidate();
  }

  /** What each character says, from the player's progress. */
  private talkFor(ch: Character): Talk {
    // While the node key is carried, those who would start something say why they do not.
    if (this.core.modes.activity === 'key' && (isRivalId(ch.key) || ch.key === 'job' || ch.key === 'event')) {
      return { text: this.core.t('keyFirst'), button: null };
    }
    return this.story.talk(ch);
  }

  private wearsFor(ch: Character): readonly WornId[] {
    if (!this.core.hasProfile) return [];
    if (isRivalId(ch.key)) return rivalWears(rivalById(ch.key), this.core.profile.done[ch.key]);
    if (isPlaceId(ch.key)) return placeById(ch.key).keeper?.wears ?? [];
    return npcIn(this.core.district, ch.key)?.wears ?? [];
  }


  private collectPanels(out: Panel[]): void {
    if (this.core.overlay) {
      this.overlays.panels(out);
      return;
    }
    const fs = this.features;
    for (let i = 0; i < fs.length; i++) {
      const f = fs[i]!;
      if (f !== this.overlays) f.panels?.(out);
    }
  }

  /** Every button, key and panel action ends up here, and goes to the feature it belongs to. */
  action(id: string): void {
    const c = this.core;
    c.audio.sfx('click');
    if (id === 'menu:exit') {
      this.exitPlay();
      return;
    }
    if (id === 'lang:en' || id === 'lang:et') {
      this.setLang(id === 'lang:en' ? 'en' : 'et');
      return;
    }
    if (id.startsWith('set:') && id !== 'set:page:next') {
      // Sitting or standing would shift the player against the pads, so it waits for the battle to end (C13).
      // In a car the player stays seated (driving is seated only).
      const postureLocked = settingLocked(id, c.modes.mode === 'battle', c.modes.activity === 'drive');
      if (!postureLocked && applySettingAction(id, c.profile.settings)) this.settingsChanged();
      this.overlays.show();
      return;
    }
    // A battle chosen in a menu (freeplay) starts once the menu is closed.
    if (id.startsWith('battle:') && c.overlay) this.overlays.resume();
    for (const f of this.features) if (f.action?.(id)) return;
  }

  // ---------- entering and leaving play ----------

  /** The settings shown on the start screen: the current player's. */
  private startSettings(): Settings {
    this.ensureProfile();
    return this.core.profile.settings;
  }

  /** Makes sure the current slot has a player (a fresh game starts with one). */
  /** Makes a fresh player in the chosen slot if it is empty, and shows Downtown with their node. */
  private ensureProfile(): void {
    const c = this.core;
    if (c.save.slots[c.save.cur]) return;
    c.save.slots[c.save.cur] = newProfile(0, c.save.cur);
    // A brand-new player chooses their look when play begins.
    this.lookPendingPid = c.profile.pid;
    this.building.adoptPlaced();
    this.showPlayersDistrict();
  }

  private beginPlay(): void {
    const c = this.core;
    this.ensureProfile();
    c.audio.start();
    this.start.hide();
    c.modes.to('play');
    this.progressChanged();
    if (this.lookPendingPid === c.profile.pid) {
      this.lookPendingPid = null;
      this.overlays.open('creator');
    } else if (!this.story.showCrownIfDue()) {
      c.toast(c.t('welcomeBack', nameOf(c.profile.ni)), 3);
    }
  }

  private playOnScreen(): void {
    const c = this.core;
    // Not while the headset is starting: play would begin on the screen and then move into it.
    if (this.vrStarting) return;
    this.beginPlay();
    c.hud.visible = true;
    c.desktop.enabled = true;
    c.desktop.clear();
    c.hud.setCrosshair(false);
    // A new player starts in the look creator, which needs the mouse free.
    if (!c.overlay) {
      c.desktop.requestLock();
      this.env.canvas.focus();
    }
  }

  /** Starts the headset session (the start screen's Enter VR; the local test hook calls it during play, as a slow session start would). */
  enterVr(): void {
    const c = this.core;
    // A second click while the first request is still running must not report a failure.
    if (this.vrStarting || c.xr) return;
    this.vrStarting = true;
    this.ensureProfile();
    c.audio.start();
    // Lower detail: a smaller frame (it can only be set before the session starts).
    this.frameScale = c.profile.settings.lowDetail ? LOW_FRAME_SCALE : 1;
    c.renderer.xr.setFramebufferScaleFactor(this.frameScale);
    startVr(c.renderer, {
      onEnd: () => this.onVrEnd(),
      // Taken off: the pause at once. A system menu over the app (its frames may still show behind
      // it): a moving car first stops in the dark, then the pause.
      onHidden: (state) => {
        if (state === 'visible-blurred' && this.cars.holdMenu('paused', () => this.overlays.pauseForInterruption())) return;
        this.overlays.pauseForInterruption();
      },
      onRecentred: () => this.cars.recentred(),
    })
      .then((session) => {
        this.session = session;
        // Out of any car before the headset shows anything (desktop driving does not carry over).
        this.cars.xrStarted();
        c.xr = true;
        c.player.setXr(true, c.profile.settings.posture);
        this.respawn = 'now';
        this.beginPlay();
        c.hud.visible = false;
        c.desktop.enabled = false;
        this.huds.attachWrist();
      })
      .catch(() => this.start.setVr('failed'))
      .finally(() => {
        this.vrStarting = false;
      });
  }

  private onVrEnd(): void {
    const c = this.core;
    this.session = null;
    c.xr = false;
    this.huds.invalidate();
    if (c.hasProfile) c.player.setXr(false, c.profile.settings.posture);
    this.leavePlay();
  }

  private leavePlay(): void {
    const c = this.core;
    // Nothing waits for the dark any more: each waiting job is called off, the view comes back.
    c.dark.cancelAll();
    // The start screen first, so nothing that resets below opens a page (such as the crown page).
    if (c.modes.mode !== 'start') c.modes.to('start');
    this.respawn = 'none';
    this.ownRespawnDark(false);
    // A trip that had not arrived is called off: the player stays where they were.
    this.trip = null;
    for (const f of this.features) f.reset?.();
    this.pointer.reset();
    c.hud.visible = false;
    c.desktop.enabled = false;
    c.desktop.releaseLock();
    const h = c.player.headPosition(c.head);
    c.player.rig.position.set(h.x, 0, h.z);
    c.player.applyDesktopLook();
    this.saving.flush();
    this.start.show();
  }

  private exitPlay(): void {
    if (this.session) void this.session.end().catch(() => undefined);
    else this.leavePlay();
  }

  // ---------- players ----------

  private chooseOnStart(slot: number): void {
    if (!this.core.save.slots[slot]) return;
    if (this.saving.dirty) this.saving.flush();
    this.core.save.cur = slot;
    this.core.persist();
    this.profileChanged();
  }

  private newOnStart(slot: number): void {
    if (this.saving.dirty) this.saving.flush();
    if (!this.profiles.create(slot)) return;
    this.lookPendingPid = this.core.profile.pid;
    this.handBreakSlot = -1;
    this.profileChanged();
  }

  private deleteOnStart(slot: number): void {
    if (this.saving.dirty) this.saving.flush();
    this.profiles.remove(slot);
    this.profileChanged();
  }

  /** Plays as another player: saves, stops what is running, and starts them at the spawn. */
  private switchProfile(slot: number, created: boolean): void {
    const c = this.core;
    // Save the current player before the current slot changes (the save writes the grid back).
    this.saving.flush();
    // A trip that had not arrived is called off; the next player goes to their own district.
    this.trip = null;
    for (const f of this.features) if (f !== this.overlays) f.reset?.();
    if (created) {
      if (!this.profiles.create(slot)) return;
    } else {
      c.save.cur = slot;
    }
    if (c.modes.mode === 'battle') c.modes.to('play');
    this.profileChanged();
    // In VR the new player's height is set in the dark, with the new spawn (placeXrAtSpawn).
    if (!c.xr) c.player.applyPosture(c.profile.settings.posture);
    if (c.xr) {
      this.huds.attachWrist();
      this.respawn = 'fade';
    } else {
      this.placeAtSpawn();
    }
    c.persist();
    if (created) this.overlays.switchTo('creator');
    else {
      this.overlays.resume();
      if (!this.story.showCrownIfDue()) c.toast(c.t('welcomeBack', nameOf(c.profile.ni)), 3);
    }
  }

  // ---------- settings and language ----------

  private setLang(l: Lang): void {
    this.core.save.lang = l;
    this.core.persist();
    this.refreshTexts();
    this.start.render();
  }

  private setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void {
    this.ensureProfile();
    this.core.profile.settings[k] = v;
    this.settingsChanged();
  }

  /** Embers and bubbles drift unless calm world or lower detail is on (0.9.0). */
  private driftMood(): DistrictSpec['mood'] | null {
    const c = this.core;
    const s = c.hasProfile ? c.profile.settings : null;
    return s && (s.calmWorld || s.lowDetail) ? null : c.district.mood;
  }

  /**
   * Lower detail (0.9.0): the fog closes in to 70 percent and nothing is drawn past it, far figures
   * and labels go sooner. The frame's size is set when the headset session starts (applyFrameScale).
   */
  private applyDetail(): void {
    const c = this.core;
    const low = c.hasProfile && c.profile.settings.lowDetail;
    const look = c.district.look;
    const fog = c.scene.fog as Fog;
    fog.far = low ? look.fogFar * LOW_FOG : look.fogFar;
    fog.near = Math.min(look.fogNear, fog.far * 0.5);
    c.player.camera.far = low ? fog.far + 5 : 500;
    c.player.camera.updateProjectionMatrix();
    // The sky (its dome, clouds and stars) is drawn without fog and follows the player: with the far
    // plane nearer it is made smaller, inside it, and looks the same (every angle is kept).
    this.sky.scale.setScalar(low ? Math.min(1, (fog.far * 0.95) / SKY_RADIUS) : 1);
    this.cast.figureRange = low ? LOW_FIGURE_RANGE : FIGURE_RANGE;
    this.cast.labelRange = low ? LOW_LABEL_RANGE : LABEL_RANGE;
  }

  /** Everything the 0.9.0 settings change at once: panel size, volume, seated lift, specks, detail. */
  applySettings(): void {
    const c = this.core;
    if (!c.hasProfile) return;
    const s = c.profile.settings;
    const resized = Panel.scale !== TEXT_SCALES[s.textSize];
    Panel.setScale(TEXT_SCALES[s.textSize]);
    c.audio.setVolume(s.volume);
    c.player.seatLift = s.seatLift / 100;
    this.drift.setMood(this.driftMood());
    this.applyDetail();
    this.huds.invalidate();
    // Panels placed once and on show now are fitted again for the new text size (review N3).
    if (!resized) return;
    if (c.xr) {
      this.huds.refit();
      this.overlays.refit();
      this.captions.refit();
    }
    this.academy.refit();
    this.zone.refit();
  }

  private readonly palmHold = new PalmHold();
  private gestureDt = 0;

  /** The one-handed setting as it was before the last settings change (the hint shows only when it is switched on). */
  private oneHandWas = false;

  private settingsChanged(): void {
    const c = this.core;
    const wasOneHand = this.oneHandWas;
    this.oneHandWas = c.profile.settings.oneHand;
    this.applySettings();
    // Worded for what the player holds: a tracked hand has no thumbstick (review N5).
    if (c.xr && c.profile.settings.oneHand && !wasOneHand) c.toast(c.t(c.controllers.usingHands ? 'oneHandHintHands' : 'oneHandHint'), 5);
    // In a car the drive's seated height stays (sitting or standing cannot be changed while driving).
    if (!this.cars.driving) c.player.applyPosture(c.profile.settings.posture);
    this.cars.settingChanged();
    if (c.xr) this.huds.attachWrist();
    c.persist();
  }

  /** Another tab's progress was taken over, or another player was chosen: rebuild what shows it. */
  private handBreakSlot = -1;

  private profileChanged(): void {
    const c = this.core;
    // In a car in VR: the car stops and the player is moved only once the view is black (C3).
    if (c.xr && this.cars.driving && !c.comfort.dark) {
      c.dark.add({
        key: 'adopt',
        run: () => {
          this.profileChanged();
          // A new spawn (another district) fades in by itself once the player is placed.
          return this.respawn === 'none' ? 'lit' : 'handled';
        },
        cancel: () => this.profileChanged(),
      });
      return;
    }
    this.cars.leaveAtOnce();
    // The start screen always has a player to offer (a fresh one if the last was deleted).
    if (this.core.modes.mode === 'start') this.ensureProfile();
    // Another player: hand tracking's pinch places blocks again (the break switch is per player, never kept).
    if (c.save.cur !== this.handBreakSlot) {
      c.handBreak = false;
      this.handBreakSlot = c.save.cur;
    }
    // A trip on its way is called off: the district it was going to may not be open to this
    // player (another tab's progress), and they start in their own district.
    const tripCut = this.trip !== null;
    if (tripCut) {
      this.trip = null;
      this.travel.reset();
    }
    // Each player is in their own district; another tab's progress may be in another one too.
    if ((this.showPlayersDistrict() || tripCut) && this.core.modes.mode === 'play') {
      if (this.core.xr) this.respawn = 'fade';
      else this.placeAtSpawn();
    }
    this.building.adoptPlaced();
    this.node.reset();
    this.oneHandWas = c.hasProfile && c.profile.settings.oneHand;
    this.applySettings();
    this.refreshTexts();
    this.progressChanged();
    this.start.render();
  }

  /** Redraws every text panel in the current language. */
  private refreshTexts(): void {
    const c = this.core;
    c.hud.setHints([
      c.t('hintMove'), c.t('hintLook'), c.t('hintPlace'), c.t('hintBreak'), c.t('hintTalk'), c.t('hintNode'), c.t('hintMenu'),
    ], c.t('menu'));
    for (const f of this.features) if (f !== this.overlays || c.overlay) f.refresh?.();
  }

  // ---------- spawn ----------

  // ---------- districts ----------

  /**
   * Shows another district: the blocks of the one left are written back, then its layout, city
   * mesh (the old geometry is freed), sky and fog, and everything the features keep per district
   * are rebuilt. Where the player stands is set afterwards (placeAtSpawn or placeXrAtSpawn).
   */
  showDistrict(index: number, tour: boolean): void {
    const c = this.core;
    const t0 = performance.now();
    this.building.writeBack();
    c.setDistrict(index, tour);
    this.city.removeFromParent();
    this.city.geometry.dispose();
    this.city = buildCityMesh(c.layout, c.district);
    c.scene.add(this.city);
    const look = c.district.look;
    paintSky(this.sky, look, c.district.mood);
    this.drift.setMood(this.driftMood());
    (c.scene.background as Color).set(look.skyHorizon);
    const fog = c.scene.fog as Fog;
    fog.color.set(look.skyHorizon);
    fog.near = look.fogNear;
    fog.far = look.fogFar;
    this.applyDetail();
    c.audio.song = c.district.song;
    for (const f of this.features) f.district?.();
    this.lastSwapMs = performance.now() - t0;
  }

  /**
   * Sends the textures of everything on view to the GPU now, while the view is dark, rather than
   * on the first frame of the fade-in (the new district's panels and labels are new canvases).
   */
  private uploadShown(): void {
    const r = this.core.renderer;
    this.core.scene.traverseVisible((o) => {
      const m = (o as Mesh).material;
      if (!m) return;
      for (const one of Array.isArray(m) ? m : [m]) {
        const map = (one as MeshBasicMaterial).map;
        if (map) r.initTexture(map);
      }
    });
  }

  /**
   * Goes to another district (or tours one that is not open). On desktop at once; in VR the view
   * fades out, the swap happens while it is dark behind the "Sailing to" panel, and it fades in
   * at the ferry's landing. Nothing starts meanwhile (the 'travel' activity).
   */
  goTo(index: number, tour: boolean, visit: VisitTrip | null = null): void {
    const c = this.core;
    if (!c.modes.begin('travel')) return;
    if (!c.xr) {
      this.arrive(index, tour, visit);
      this.placeAtSpawn();
      return;
    }
    // No teleport or walking carries over into the trip: a jump landing in the dark would fade
    // the view in early, and one landing after the swap would use the old district's ground.
    this.locomotion.reset();
    this.trip = { index, tour, dark: 0, visit };
    this.respawn = 'fade';
    this.travel.showSailing(index);
  }

  /** The swap itself: the district, the ferry's landing, the save, and a calm welcome. */
  private arrive(index: number, tour: boolean, visit: VisitTrip | null = null): void {
    const c = this.core;
    const wasVisit = c.visit !== null;
    // Asked again on arrival: a district not open (any more) to this player is only toured.
    if (!tour && !districtOpen(c.profile.done, index)) tour = true;
    // A visited build is shown as a tour of its district (and only if that district is open to this player).
    if (visit && !districtOpen(c.profile.done, index)) visit = null;
    this.showDistrict(index, tour || visit !== null);
    if (visit) {
      this.building.showVisit(visit.cells);
      c.visit = { code: visit.code, maker: visit.maker };
    }
    this.arrival = 'ferry';
    if (!tour && !visit) c.profile.d = index;
    if (c.modes.activity === 'travel') c.modes.end();
    c.persist();
    this.progressChanged();
    if (visit) c.toast(`${c.t('visitingT', nameOf(visit.maker))}${visit.fromTwoD ? ` ${c.t('buildVrFlat')}` : ''}`, 5);
    else if (wasVisit && !tour) c.toast(c.t('backHome'), 4);
    else c.toast(tour ? c.t('tourObj', c.t(c.district.name)) : c.t('arrived', c.t(c.district.name)), 4);
    const t0 = performance.now();
    this.uploadShown();
    this.lastUploadMs = performance.now() - t0;
  }

  /** Shows the player's own district (after loading, or after another player was chosen). Returns whether it changed. */
  private showPlayersDistrict(): boolean {
    const c = this.core;
    const d = c.hasProfile ? c.profile.d : 0;
    this.arrival = 'spawn';
    const moved = d !== c.district.index || c.tour;
    // In the same district it is built again only when the node stands elsewhere (another player's,
    // or moved in another tab): rebuilding closes open panels, so it is not done for nothing.
    if (moved || !this.nodeShownRight()) this.showDistrict(d, false);
    return moved;
  }

  /** Does the layout show the player's node where it stands (or not at all when it is elsewhere)? */
  private nodeShownRight(): boolean {
    const c = this.core;
    const n = c.hasProfile ? c.profile.node : null;
    const want = n && !n.carry && n.d === c.district.index ? n : null;
    const has = c.layout.node;
    return want === null ? has === null : has !== null && has.x === want.x && has.y === want.y;
  }

  /** Where the player starts: the spawn or ferry tile, or the nearest free spot if something blocks it. */
  private spawnPoint(): { x: number; z: number } {
    const c = this.core;
    const tile = this.arrival === 'ferry' ? c.district.ferrySpawn : c.layout.spawn;
    const s = tileCenter(tile.x, tile.y);
    return nearestFree(c.blocked, s.x, s.z, BODY_RADIUS) ?? s;
  }

  /**
   * The player starts facing a clear way: in Downtown towards Sideways Sam, where the story
   * begins; elsewhere along the longest free line of the eight directions (never into a wall).
   */
  private spawnYaw(s: { x: number; z: number }): number {
    const c = this.core;
    const sam = this.cast.find('r1');
    if (sam && c.district.index === 0) return Math.atan2(-(sam.home.x - s.x), -(sam.home.z - s.z));
    return clearestYaw(c.blocked, s.x, s.z);
  }

  private placeAtSpawn(): void {
    const p = this.core.player;
    const s = this.spawnPoint();
    p.yaw = this.spawnYaw(s);
    p.pitch = 0;
    p.rig.position.set(s.x, 0, s.z);
    p.applyDesktopLook();
    this.cars.refilter();
  }

  private updateRespawn(dt: number): void {
    if (this.respawn === 'none') return;
    const c = this.core;
    const comfort = c.comfort;
    const trip = this.trip;
    // A menu during a trip (the headset off, B pressed): the view comes back for it, and the trip waits.
    if (trip && c.overlay) {
      this.ownRespawnDark(false);
      comfort.fadeIn();
      trip.dark = 0;
      this.travel.hideSailing();
      return;
    }
    // A respawn owns the fade while it waits, like the dark queue: nobody fades the view in
    // before the player has been moved (review 3, finding 4).
    if (this.respawn === 'fade') this.ownRespawnDark(true);
    if (this.respawn === 'fade' && !comfort.dark) {
      comfort.fadeOut();
      if (trip) this.travel.showSailing(trip.index);
      return;
    }
    if (trip) {
      // Dark: hold a moment so the panel can be read, then swap while nothing else is seen.
      trip.dark += dt;
      if (trip.dark < TRAVEL_HOLD) return;
      this.trip = null;
      this.arrive(trip.index, trip.tour, trip.visit);
      this.travel.hideSailing();
    }
    const faded = this.respawn === 'fade';
    this.respawn = 'none';
    try {
      this.placeXrAtSpawn();
    } finally {
      // Even if the move failed, the respawn's claim goes and the view comes back.
      this.ownRespawnDark(false);
      if (faded) comfort.fadeIn();
    }
  }

  private ownRespawnDark(on: boolean): void {
    this.core.comfort.claim('respawn', on);
  }

  /** Puts the VR player at the spawn, then anything placed in front of them goes there too. */
  private placeXrAtSpawn(): void {
    const c = this.core;
    if (this.failSpawn) throw new Error('test: placing the player at the spawn fails');
    // Always in the dark: the player's own sitting or standing height comes with the new place.
    if (c.hasProfile) c.player.applyPosture(c.profile.settings.posture);
    const s = this.spawnPoint();
    c.player.turnAroundHead(this.spawnYaw(s) - c.player.headYaw());
    c.player.placeHeadAt(s.x, s.z);
    c.player.rig.updateMatrixWorld();
    c.renderer.xr.updateCamera(c.player.camera);
    c.player.headPosition(c.head);
    this.overlays.replace();
    this.huds.replaceToast();
    // The cars again, now that the player stands somewhere else (one left out for being round them comes back).
    this.cars.refilter();
  }

  private resize(): void {
    const c = this.core;
    if (c.xr) return;
    c.player.camera.aspect = window.innerWidth / window.innerHeight;
    c.player.camera.updateProjectionMatrix();
    c.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------- frame loop ----------

  private frame(time: number): void {
    const c = this.core;
    const started = performance.now();
    c.stats.begin(time);
    const dt = this.fixedDt !== null ? Math.min(0.1, Math.max(0, this.fixedDt)) : this.lastTime < 0 ? 0 : Math.min(0.1, (time - this.lastTime) / 1000);
    // Hand dwell is measured in real time. Keep movement and physics capped.
    this.gestureDt = this.lastTime < 0 ? 0 : (time - this.lastTime) / 1000;
    this.lastTime = time;
    // A failing update must never stop rendering: in a headset a frozen image is far worse than
    // a game that skips a step. The error is reported once.
    try {
      if (this.failSteps) throw new Error('test: a feature update fails every frame');
      this.step(time, dt);
    } catch (e) {
      this.reportOnce(e);
    }
    // Never carry a steering press from a menu, a battle or an earlier frame into the car.
    c.desktop.turnPress = 0;
    this.fadeStep(dt);
    this.watchJumps();
    c.renderer.render(c.scene, c.player.camera);
    c.stats.end(c.renderer, started);
    if (c.debugVisible) c.hud.setDebug(c.stats.text());
  }

  /**
   * Counts frames in which the game moved the player (the rig, more than 0.35 m in any direction since
   * the last frame) while the view was not black, in VR play. Every move of the player that is not walking must be in the
   * dark (C3); the test hook reads this.
   */
  private watchJumps(): void {
    const c = this.core;
    if (!c.xr || c.modes.mode === 'start') {
      this.jumpSeen = false;
      return;
    }
    // The rig, not the head: a real head moving in the room is not the game moving the player.
    jumpNow.copy(c.player.rig.position);
    const yaw = c.player.rig.rotation.y;
    const lit = c.comfort.darkness < 0.98;
    // Up and down too (a sitting or standing height change is a 0.45 m jump); a car at full speed moves at most 0.3 m a frame.
    if (this.jumpSeen && lit && jumpNow.distanceTo(jumpLast) > 0.35) this.litJumps++;
    // A turn of the rig that is not a turning step the player asked for (C6).
    if (this.jumpSeen && lit && c.hasProfile) {
      const turn = Math.atan2(Math.sin(yaw - this.jumpYaw), Math.cos(yaw - this.jumpYaw));
      const step = (c.profile.settings.turn * Math.PI) / 180;
      if (Math.abs(turn) > 0.01 && Math.abs(turn - Math.round(turn / step) * step) > 0.01) this.litJumps++;
    }
    jumpLast.copy(jumpNow);
    this.jumpYaw = yaw;
    this.jumpSeen = true;
  }

  /**
   * Experimental hand tracking: when the tracked hands are lost for a second (and no controller is
   * there), the game pauses, as when the headset is taken off; never in the middle of a teleport,
   * which finishes first. An aim already made by a lost hand was called off (Locomotion).
   */
  private watchHands(nowMs: number): void {
    const c = this.core;
    if (!c.hasProfile || !c.profile.settings.hands || c.modes.mode === 'start') {
      this.handsLostSince = null;
      this.hadHands = false;
      return;
    }
    if (c.controllers.usingHands) this.hadHands = true;
    const any = c.controllers.connected('left') || c.controllers.connected('right');
    if (!this.hadHands || any) {
      this.handsLostSince = null;
      return;
    }
    // Start at the first missing sample, never before a stall or headset resume.
    if (this.handsLostSince === null || nowMs < this.handsLostSince) this.handsLostSince = nowMs;
    if (nowMs - this.handsLostSince >= 1000 * HANDS_LOST_PAUSE && !this.locomotion.teleporting && !c.overlay) {
      this.overlays.pauseForInterruption();
      this.handsLostSince = null;
      this.hadHands = false;
    }
  }

  /**
   * Lower detail is suggested (a toast, once a session), never switched on by the game: when frames
   * take longer than SLOW_FRAME_MS for SLOW_FOR seconds in play, outside a battle and any menu.
   */
  private watchSpeed(dt: number): void {
    const c = this.core;
    if (!this.speedHint || this.slowHinted || !c.hasProfile || c.profile.settings.lowDetail || c.modes.mode !== 'play' || c.overlay) {
      this.slowFor = 0;
      return;
    }
    this.slowFor = c.stats.frameMs > SLOW_FRAME_MS ? this.slowFor + dt : 0;
    if (this.slowFor > SLOW_FOR) {
      this.slowHinted = true;
      c.toast(c.t('lowDetailHint'), 6);
    }
  }

  private slowFor = 0;
  /**
   * Whether to watch for slow frames at all. Off on this machine and file pages (where the tests run
   * in software rendering, always slow); the local test hook switches it on to check it.
   */
  speedHint = !debugLocal(location);
  /** The frame size asked for at the start of the last VR session (lower detail: smaller; for the test hook). */
  frameScale = 1;
  /** The lower-detail hint was shown this session (for the test hook too). */
  slowHinted = false;
  private handsLostSince: number | null = null;
  private hadHands = false;
  private jumpSeen = false;
  private jumpYaw = 0;
  /**
   * The test hook can step the game by a fixed time per frame (as a headset at 72 frames a second
   * would), so a slow software renderer does not hide what happens between frames.
   */
  fixedDt: number | null = null;
  /** The test hook can make every frame's update fail, to check the fade and the dark queue still run. */
  failSteps = false;
  /** The test hook can make placing the VR player at a new spawn fail, to check the respawn still gives the fade back. */
  failSpawn = false;
  /** The test hook can make every battle refuse to start (as with no room to dance). */
  refuseBattles = false;
  /** Head jumps seen in a lit view (for the test hook). */
  litJumps = 0;

  private step(time: number, dt: number): void {
    const c = this.core;
    if (c.xr) {
      c.player.rig.updateMatrixWorld();
      c.renderer.xr.updateCamera(c.player.camera);
      this.updateRespawn(dt);
      // The head first, so the controllers' resting spots follow this frame's head (review N7).
      c.player.headPosition(c.head);
      c.controllers.update(dt, c.head, c.player.headYaw());
      this.watchHands(time);
      this.watchSpeed(dt);
    } else {
      c.player.applyDesktopLook();
    }
    c.player.headPosition(c.head);
    c.audio.update();
    // Online play reads and sends every frame of play, menus open or not (it is closed on the start screen).
    if (c.modes.mode !== 'start') this.online.update();
    if (c.modes.mode === 'play') this.cars.watchEyes(dt);
    if (c.modes.mode !== 'start') this.updatePlay(dt);
    // Under a menu the world stands still (C9): no bobbing, mirror or confetti.
    if (!c.overlay) {
      const playing = c.modes.mode === 'play' && c.modes.activity !== 'drive';
      // A dance room's song keeps its budget room for the room's scoreboard: no name labels meanwhile.
      this.cast.hideLabels = c.modes.mode === 'battle' && this.battles.currentMode === 'room';
      this.cast.update(time / 1000, playing);
      // Embers and bubbles stand still under a menu, the pause or the break reminder (C9).
      this.drift.update(dt);
      if (c.modes.mode === 'play') this.cars.updateOffer(this.cast.near !== null || this.node.shown || c.modes.activity !== 'none');
      this.shop.update(time / 1000);
      this.places.update(dt);
      this.academy.update(dt);
      this.travel.update();
      this.story.update(dt);
    }
    // The play-time break reminder waits while the car moves, but not for ever: a minute overdue,
    // the car stops in the dark and it opens.
    if (this.cars.moving && this.overlays.playSeconds >= (BREAK_MINUTES + 1) * 60 && !c.overlay) this.overlays.open('break');
    this.delivery.syncBox();
    this.node.syncCarried(this.delivery.inHand || this.places.carryingKey);
    this.sky.position.set(c.head.x, 0, c.head.z);
    this.huds.update(time);
    this.captions.update();
  }

  /**
   * The dark queue and the fade, each on its own guard after the frame's update: whatever a
   * feature does wrong, work waiting for the dark still runs and the view still fades (S1).
   */
  private fadeStep(dt: number): void {
    const c = this.core;
    try {
      c.dark.tick();
    } catch (e) {
      this.reportOnce(e);
    }
    try {
      c.comfort.update(dt, Math.max(this.locomotion.smoothAmount, this.cars.vignette), c.hasProfile ? c.profile.settings.vignette : true, this.locomotion.headInside());
      this.cars.measure(c.comfort.darkness);
    } catch (e) {
      // Whatever else failed, the fade itself still moves.
      c.comfort.update(dt, 0, false, false);
      this.reportOnce(e);
    }
  }

  private reportOnce(e: unknown): void {
    if (!this.frameFailed) console.error('frame update failed', e);
    this.frameFailed = true;
  }

  private updatePlay(dt: number): void {
    const c = this.core;
    if (c.xr) this.xrGlobalInput();
    else this.desktopGlobalInput();
    this.locomotion.smoothAmount = 0;
    if (!c.overlay) {
      if (c.modes.mode === 'battle') this.battles.update(dt);
      else this.updateCity(dt);
      this.overlays.tickPlayTime(dt);
    } else {
      this.building.meshes.hideTargets();
    }
    if (!c.xr) c.hud.setHintsVisible(c.modes.mode === 'play' && !this.cast.near && !this.node.shown && c.modes.activity === 'none');
    this.pointer.update();
    if (c.modes.activity !== 'travel' && c.modes.activity !== 'drive') this.locomotion.updateTeleport();
  }

  private updateCity(dt: number): void {
    const activity = this.core.modes.activity;
    if (activity === 'drive') this.cars.update(dt);
    else if (activity !== 'travel') this.locomotion.move(dt);
    this.core.player.headPosition(this.core.head);
    this.node.update(activity !== 'drive');
    this.zone.update(dt, this.lastTime / 1000);
    this.delivery.update(dt);
    this.hunt.update(dt);
  }

  private xrGlobalInput(): void {
    const c = this.core;
    this.huds.keepWristOnHand();
    // One-handed in a battle with only the main hand tracked (no wrist panel, no buttons): a palm
    // held up to the face, still, for a second opens the menu, which pauses the battle (review M5).
    const mainH = c.controllers.hands[c.profile.settings.hand];
    const offHand: Handedness = c.profile.settings.hand === 'right' ? 'left' : 'right';
    const onlyMain = c.profile.settings.oneHand && mainH.isHand && !c.controllers.connected(offHand);
    if (c.modes.mode === 'battle' && onlyMain && !c.overlay) {
      if (this.palmHold.update(mainH.palmUp, c.controllers.wrist(c.profile.settings.hand, palmAt), c.head.y, this.gestureDt)) {
        this.overlays.open('menu');
        return;
      }
    } else this.palmHold.reset();
    // A floating one-handed panel never stays when a battle is laid out or a teleport begins (M1).
    if (c.modes.mode !== 'play' || c.overlay || this.locomotion.teleporting || this.locomotion.aimHand) this.huds.hideFloat();
    if (c.controllers.justPressed('left', Button.B) || c.controllers.justPressed('right', Button.B)) {
      if (c.overlay) this.overlays.resume();
      else this.overlays.open('menu');
      return;
    }
    const h = c.pointerHand();
    // One-handed play: the thumbstick press calls the floating panel (the wrist panel's place).
    if (h && c.profile.settings.oneHand && c.controllers.justPressed(h, Button.Stick) && !this.locomotion.aimHand) this.huds.toggleFloat();
    if (!c.overlay && h && c.controllers.justPressed(h, Button.A)) this.interact();
  }

  private desktopGlobalInput(): void {
    const c = this.core;
    let a: DesktopAction | undefined;
    while ((a = c.desktop.takeAction()) !== undefined) this.desktopAction(a);
    c.desktop.takeLook(look);
    if (!c.overlay) {
      c.player.yaw -= look.x;
      c.player.pitch = Math.max(-1.45, Math.min(1.45, c.player.pitch - look.y));
    }
  }

  private desktopAction(a: DesktopAction): void {
    const c = this.core;
    if (a === 'debug') {
      c.debugVisible = !c.debugVisible;
      if (!c.debugVisible) c.hud.setDebug(null);
      return;
    }
    if (a === 'menu') {
      // Esc both releases the mouse and arrives as a key; ignore the echo.
      if (c.overlay && this.overlays.age > 300) this.overlays.resume();
      else if (!c.overlay) this.overlays.open('menu');
      return;
    }
    if (c.overlay) return;
    if (a === 'interact') this.interact();
    else if ((a === 'accept' || a === 'reject') && this.node.canDecide()) this.action(a === 'accept' ? 'node:accept' : 'node:reject');
    else if (a === 'place' || a === 'break') this.pointer.pendingClick = a;
  }

  /** Enter or E on desktop, A or X in VR: press the nearest character's button, or continue. */
  private interact(): void {
    if (this.battles.battle.showingResult) {
      this.action('battle:continue');
      return;
    }
    if (this.core.modes.mode !== 'play') return;
    // In a car the same key gets the player out, at any moment.
    if (this.core.modes.activity === 'drive') {
      this.cars.requestExit();
      return;
    }
    // In a lesson, E or Enter (A in VR) is the page's GO or Next.
    if (this.academy.goAllowed()) {
      this.action('acad:go');
      return;
    }
    const near = this.cast.near;
    if (near) {
      const talk = this.talkFor(near);
      if (talk.button) this.action(talk.button.id);
      return;
    }
    // Carrying the node: the same key puts it down on the free tile ahead (the 2D nodeGo).
    if (this.node.carrying) {
      this.node.putDown();
      return;
    }
    // Beside a parked car (driving switched on): the same key offers the drive, as the 2D GO.
    if (this.cars.offering) {
      this.action('car:enter');
      return;
    }
    // At the node with no block waiting, the same key (E, or A in VR) takes the node key or puts
    // it back. With a block waiting it does nothing here: that is a choice for Accept or Reject.
    if (!this.node.shown || this.node.canDecide()) return;
    const k = this.places.keyOffer();
    if (k) this.action(k === 'take' ? 'node:key' : 'node:keyBack');
  }

  get teleporting(): boolean {
    return this.locomotion.teleporting;
  }

  /** A read-mostly view of the game for automated tests (only exposed in debug mode). */
  /** The test hook; `local` (this machine or a file page) adds the members that change the game. */
  hook(local: boolean): Record<string, unknown> {
    return buildHook(this, local);
  }

  /** Panels by name, for the test hook (tests aim controllers at their buttons). */
  panelByName(name: 'vrDialog' | 'wrist' | 'node' | 'sam' | 'battle' | 'shop' | 'talk' | 'place' | 'board' | 'guide' | 'carOffer' | 'dash' | 'roomBoard' | 'caption'): Panel {
    // Every district has rivals, and the first character is always its first rival.
    const first = this.cast.characters[0]!;
    const near = this.cast.near ?? first;
    const sam = this.cast.find('r1') ?? first;
    return { vrDialog: this.overlays.vrPanel, wrist: this.huds.wrist, node: this.node.panel, sam: sam.talk, battle: this.battles.battle.panel, shop: this.shop.panel, talk: near.talk, place: this.places.panel, board: this.academy.board, guide: this.travel.panel, carOffer: this.cars.offer, dash: this.cars.dash, roomBoard: this.online.board, caption: this.captions.panel }[name];
  }
}
