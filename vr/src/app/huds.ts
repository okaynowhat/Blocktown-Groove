import { piecesOwned } from '../game/story';
import { ALL_ITEMS } from '../game/items';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import type { Handedness } from '../xr/controllers';
import type { Core, Feature } from './core';
import { paintMessage, paintWrist } from './worldPanels';

/** Seconds in VR without a controller before asking the player to pick them up (C18). */
export const NO_CONTROLLER_GRACE = 1.5;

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
  private key = -1;
  private toastUntil = 0;
  private noControllerFor = 0;

  constructor(private readonly core: Core) {
    this.wrist.visible = false;
    this.toastPanel.visible = false;
    this.controllerHint.visible = false;
    core.scene.add(this.toastPanel.mesh, this.controllerHint.mesh);
    core.toast = (text, seconds) => this.toast(text, seconds);
  }

  /** While driving, a VR toast goes on the car's dashboard instead (never into the street ahead). */
  carToast: (text: string, seconds: number) => boolean = () => false;

  toast(text: string, seconds: number): void {
    if (!this.core.xr) {
      this.core.hud.toast(text, seconds);
      return;
    }
    if (this.carToast(text, seconds)) {
      this.toastPanel.visible = false;
      return;
    }
    this.toastPanel.draw((p) => paintMessage(p, text));
    this.core.placeInFront(this.toastPanel.mesh, PANEL_SIZES.toast.distanceM, -0.45);
    this.toastPanel.visible = true;
    this.toastUntil = performance.now() + seconds * 1000;
  }

  /** After the player was moved: a toast still showing goes in front of them again. */
  replaceToast(): void {
    if (this.toastPanel.visible) this.core.placeInFront(this.toastPanel.mesh, PANEL_SIZES.toast.distanceM, -0.45);
  }

  /** Forces the HUD and wrist to redraw on the next frame. */
  invalidate(): void {
    this.key = -1;
  }

  refresh(): void {
    this.invalidate();
  }

  reset(): void {
    this.wrist.visible = false;
    this.controllerHint.visible = false;
    this.toastPanel.visible = false;
    this.invalidate();
  }

  /** The wrist panel sits on the inside of the non-dominant wrist, tilted towards the eyes. */
  attachWrist(): void {
    const off: Handedness = this.core.profile.settings.hand === 'right' ? 'left' : 'right';
    const grip = this.core.controllers.hands[off].grip;
    grip.add(this.wrist.mesh);
    this.wrist.mesh.position.set(0, 0.06, 0.1);
    this.wrist.mesh.rotation.set(-1.0, 0, 0);
    this.wrist.visible = this.core.xr;
    this.invalidate();
  }

  /** Keeps the wrist panel on the right hand: controllers connect late and can swap. */
  keepWristOnHand(): void {
    const off: Handedness = this.core.profile.settings.hand === 'right' ? 'left' : 'right';
    if (this.wrist.mesh.parent !== this.core.controllers.hands[off].grip) this.attachWrist();
  }

  update(dt: number): void {
    const c = this.core;
    if (this.toastUntil && performance.now() > this.toastUntil) {
      this.toastPanel.visible = false;
      this.toastUntil = 0;
    }
    c.hud.update();
    this.updateControllerHint(dt);
    if (!c.hasProfile || c.modes.mode === 'start') return;
    this.draw();
  }

  /** In VR without any controller (hands only, or switched off), ask for the controllers (C18). */
  private updateControllerHint(dt: number): void {
    const c = this.core;
    const none = c.xr && c.modes.mode !== 'start' && !c.controllers.connected('left') && !c.controllers.connected('right');
    this.noControllerFor = none ? this.noControllerFor + dt : 0;
    const show = this.noControllerFor > NO_CONTROLLER_GRACE;
    if (show && !this.controllerHint.visible) {
      this.controllerHint.draw((p) => paintMessage(p, c.t('needControllers')));
      c.placeInFront(this.controllerHint.mesh, 1.6, -0.1);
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
    const key = (((((p.coins * 31 + p.blocks) * 31 + p.node.height) * 31 + p.node.pending) * 31 + this.goalStamp()) * 4
      + (c.save.lang === 'et' ? 1 : 0)) * 32 + piecesOwned(p);
    if (key === this.key && !debugTick) return;
    this.key = key;
    const goal = c.t('goal', this.goalText());
    const pieces = piecesOwned(p);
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
    }));
  }

  panels(out: Panel[]): void {
    if (this.core.xr && this.wrist.visible && !this.core.overlay) out.push(this.wrist);
  }
}
