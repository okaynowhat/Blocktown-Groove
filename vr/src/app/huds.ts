import { piecesOwned } from '../game/story';
import { ALL_ITEMS } from '../game/items';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import type { Handedness } from '../xr/controllers';
import type { Core, Feature } from './core';
import { paintMessage, paintWrist } from './worldPanels';

/** Seconds in VR without a controller before asking the player to pick them up (C18). */
export const NO_CONTROLLER_GRACE = 1.5;

/** Use frame timestamps, since movement time is capped during slow frames. */
export class ControllerHintTimer {
  private since: number | null = null;

  reset(): void {
    this.since = null;
  }

  visible(nowMs: number, missing: boolean): boolean {
    if (!missing) {
      this.reset();
      return false;
    }
    if (this.since === null || nowMs < this.since) this.since = nowMs;
    return nowMs - this.since >= NO_CONTROLLER_GRACE * 1000;
  }
}

/**
 * What the player reads about their progress: the corner HUD on desktop, the wrist panel in VR,
 * short messages (toasts), the "pick up your controllers" panel and the debug readout.
 */
export class Huds implements Feature {
  readonly wrist = new Panel(PANEL_SIZES.wrist.widthM, PANEL_SIZES.wrist.heightM, PANEL_SIZES.wrist.pxPerM);
  readonly toastPanel = new Panel(PANEL_SIZES.toast.widthM, PANEL_SIZES.toast.heightM, PANEL_SIZES.toast.pxPerM);
  readonly controllerHint = new Panel(PANEL_SIZES.toast.widthM, PANEL_SIZES.toast.heightM, PANEL_SIZES.toast.pxPerM);
  /** The goal line's text (set by the game from the story and activities). */
  goalText: () => string = () => '';
  /** A number that changes whenever the goal text would change (a countdown, a story step). */
  goalStamp: () => number = () => 0;
  private readonly key = [-1, -1, -1, -1, -1, -1, -1];
  private toastUntil = 0;
  private readonly controllerTimer = new ControllerHintTimer();
  private hintText = '';

  constructor(private readonly core: Core) {
    this.wrist.visible = false;
    this.toastPanel.visible = false;
    this.controllerHint.visible = false;
    core.scene.add(this.toastPanel.mesh, this.controllerHint.mesh);
    core.toast = (text, seconds) => this.toast(text, seconds);
  }

  /** While driving, a VR toast goes on the car's dashboard instead (never into the street ahead). */
  carToast: (text: string, seconds: number) => boolean = () => false;

  /** The text of the last toast (for the test hook). */
  toastText = '';
  /** How many toasts were shown (for the test hook). */
  toasts = 0;

  toast(text: string, seconds: number): void {
    this.toastText = text;
    this.toasts++;
    if (!this.core.xr) {
      this.core.hud.toast(text, seconds);
      return;
    }
    if (this.carToast(text, seconds)) {
      this.toastPanel.visible = false;
      return;
    }
    this.toastPanel.draw((p) => paintMessage(p, text));
    this.core.placeInFront(this.toastPanel, PANEL_SIZES.toast.distanceM, -0.45);
    this.toastPanel.visible = true;
    this.toastUntil = performance.now() + seconds * 1000;
  }

  /** After the player was moved: a toast still showing goes in front of them again. */
  replaceToast(): void {
    if (this.toastPanel.visible) this.core.placeInFront(this.toastPanel, PANEL_SIZES.toast.distanceM, -0.45);
  }

  /** The text size changed: panels placed once and on show now are fitted again where they are (review N3). */
  refit(): void {
    if (this.toastPanel.visible) this.core.placeInFront(this.toastPanel, PANEL_SIZES.toast.distanceM, -0.45, true);
    if (this.controllerHint.visible) this.core.placeInFront(this.controllerHint, 1.6, -0.1, true);
    if (this.floating && this.floatShown) this.core.placeInFront(this.wrist, PANEL_SIZES.wrist.distanceM, -0.25, true);
  }

  /** Forces the HUD and wrist to redraw on the next frame. */
  invalidate(): void {
    this.key[0] = -1;
  }

  refresh(): void {
    this.invalidate();
  }

  reset(): void {
    this.controllerTimer.reset();
    this.wrist.visible = false;
    this.controllerHint.visible = false;
    this.toastPanel.visible = false;
    this.invalidate();
  }

  /**
   * One-handed play (0.9.0): the wrist panel floats instead, called and sent away with the main
   * hand's thumbstick press, placed once in front of the player, 0.45 m away (C11: never on the head).
   * With tracked hands it stays on the other hand's palm (a hand has no thumbstick to call it), and
   * with only the main hand tracked, turning that palm up calls it in front.
   */
  floating = false;
  /** The floating panel is shown now (for the test hook too). */
  floatShown = false;
  private palmWasUp = false;

  /** The other hand (the wrist panel's hand when it is not floating). */
  private offHand(): Handedness {
    return this.core.profile.settings.hand === 'right' ? 'left' : 'right';
  }

  /** One-handed play floats the panel, unless the other hand is a tracked hand there now (its palm shows it). */
  private wantsFloat(): boolean {
    const c = this.core;
    if (!c.hasProfile || !c.profile.settings.oneHand) return false;
    const off = this.offHand();
    return !(c.controllers.hands[off].isHand && c.controllers.connected(off));
  }

  /**
   * One-handed play: shows the panel in front of the player, or hides it. Only in play: never in a
   * battle (it would stand among the pads, C44), nor over an open menu (review N4), nor while a
   * teleport is under way.
   */
  toggleFloat(): void {
    if (!this.floating || !this.core.xr) return;
    if (!this.floatShown && (this.core.modes.mode !== 'play' || this.core.overlay)) return;
    this.floatShown = !this.floatShown;
    if (this.floatShown) this.core.placeInFront(this.wrist, PANEL_SIZES.wrist.distanceM, -0.25);
    this.wrist.visible = this.floatShown;
    this.invalidate();
  }

  /** Puts a shown floating panel away (a battle being laid out, a teleport). */
  hideFloat(): void {
    if (!this.floatShown) return;
    this.floatShown = false;
    if (this.floating) this.wrist.visible = false;
  }

  /** The wrist panel sits on the inside of the non-dominant wrist, tilted towards the eyes. */
  attachWrist(): void {
    this.floating = this.wantsFloat();
    if (this.floating) {
      if (this.wrist.mesh.parent !== this.core.scene) this.core.scene.add(this.wrist.mesh);
      this.wrist.mesh.rotation.set(0, 0, 0);
      this.floatShown = false;
      this.wrist.visible = false;
      this.invalidate();
      return;
    }
    const off = this.offHand();
    const grip = this.core.controllers.hands[off].grip;
    grip.add(this.wrist.mesh);
    this.wrist.mesh.position.set(0, 0.06, 0.1);
    this.wrist.mesh.rotation.set(-1.0, 0, 0);
    this.wrist.visible = this.wristShown();
    this.invalidate();
  }

  /** The wrist panel on the other hand shows only while that hand is there: a controller, or a tracked hand with its palm up. */
  private wristShown(): boolean {
    const c = this.core;
    const off = this.offHand();
    const hand = c.controllers.hands[off];
    return c.xr && c.controllers.connected(off) && (!hand.isHand || hand.palmUp);
  }

  /** Keeps the wrist panel on the right hand: controllers connect late and can swap, hands come and go. */
  keepWristOnHand(): void {
    const c = this.core;
    if (this.floating !== this.wantsFloat()) this.attachWrist();
    if (this.floating) {
      // Only the main hand tracked: turning its palm up calls the panel in front (as the stick press would).
      const main = c.controllers.hands[c.profile.settings.hand];
      const up = main.isHand && main.palmUp;
      if (up && !this.palmWasUp && !this.floatShown) this.toggleFloat();
      this.palmWasUp = up;
      return;
    }
    if (this.wrist.mesh.parent !== c.controllers.hands[this.offHand()].grip) this.attachWrist();
    const show = this.wristShown();
    if (show !== this.wrist.visible) this.wrist.visible = show;
  }

  update(nowMs: number): void {
    const c = this.core;
    if (this.toastUntil && performance.now() > this.toastUntil) {
      this.toastPanel.visible = false;
      this.toastUntil = 0;
    }
    c.hud.update();
    this.updateControllerHint(nowMs);
    if (!c.hasProfile || c.modes.mode === 'start') return;
    this.draw();
  }

  /** In VR without any controller (hands only, or switched off), ask for the controllers (C18). */
  private updateControllerHint(nowMs: number): void {
    const c = this.core;
    const none = c.xr && !c.hidden() && c.modes.mode !== 'start' && !c.controllers.connected('left') && !c.controllers.connected('right');
    const show = this.controllerTimer.visible(nowMs, none);
    // Hands are seen but hand tracking is off: the same calm message, with where the experimental setting is.
    const text = c.controllers.handsSeen && !(c.hasProfile && c.profile.settings.hands) ? `${c.t('needControllers')} ${c.t('handsHint')}` : c.t('needControllers');
    if (show && (!this.controllerHint.visible || text !== this.hintText)) {
      this.hintText = text;
      this.controllerHint.draw((p) => paintMessage(p, text));
      c.placeInFront(this.controllerHint, 1.6, -0.1);
    }
    this.controllerHint.visible = show;
  }

  /** Builds the HUD texts only when something shown has changed. */
  private draw(): void {
    const c = this.core;
    const p = c.profile;
    const debugTick = c.xr && c.debugVisible && c.stats.frames % 30 === 0;
    // A cheap numeric fingerprint of everything shown, so strings are only built when it changes.
    // The goal stamp changes with the district and a tour too, so the district line needs no extra term.
    // Kept as small whole numbers in a fixed array, so the check makes no garbage in the frame loop.
    const k = this.key;
    const coins = p.coins, blocks = p.blocks, height = p.node.height, pending = p.node.pending, stamp = this.goalStamp();
    const extra = (c.save.lang === 'et' ? 1 : 0) + (c.controllers.usingHands ? (c.handBreak ? 4 : 2) : 0);
    const owned = piecesOwned(p);
    if (!debugTick && k[0] === coins && k[1] === blocks && k[2] === height && k[3] === pending && k[4] === stamp && k[5] === extra && k[6] === owned) return;
    k[0] = coins; k[1] = blocks; k[2] = height; k[3] = pending; k[4] = stamp; k[5] = extra; k[6] = owned;
    const goal = c.t('goal', this.goalText());
    const pieces = owned;
    const cap = c.t('piecesN', pieces, ALL_ITEMS.length);
    const district = c.t(c.district.name);
    if (!c.xr) {
      c.hud.setStats({
        district,
        coins: c.t('coins', p.coins), blocks: c.t('blocks', p.blocks), chain: c.t('chain', p.node.height),
        goal, cap, capOwned: pieces > 0,
      });
      return;
    }
    const debug = c.debugVisible ? `${c.stats.frameMs.toFixed(1)} ms  ${c.stats.calls} calls  ${c.stats.triangles} tris` : null;
    this.wrist.draw((pt) => paintWrist(pt, (k, ...a) => c.t(k, ...a), {
      lines: [district, c.t('coins', p.coins), c.t('blocks', p.blocks), c.t('chain', p.node.height)],
      goal, cap, capOwned: pieces > 0, debug,
      build: c.controllers.usingHands ? c.t(c.handBreak ? 'buildBreak' : 'buildPlace') : null,
    }));
  }

  panels(out: Panel[]): void {
    if (this.core.xr && this.wrist.visible && !this.core.overlay) out.push(this.wrist);
  }
}
