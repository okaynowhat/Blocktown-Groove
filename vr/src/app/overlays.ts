import { paintDialog, DIALOG_PANEL, type DialogModel } from '../ui/dialog';
import { Panel, type Painter } from '../ui/panel';
import type { Core, Feature } from './core';
import { SETTINGS_PAGES, overlayDialog, type Overlay } from './dialogs';

/** After this much play the game suggests a break (C10). */
export const BREAK_MINUTES = 20;

/**
 * The pause menu and its pages: an HTML dialog on desktop, a world panel in VR placed once in
 * front of the player (C11). Opening one pauses the game; closing it resumes.
 */
export class Overlays implements Feature {
  readonly vrPanel = new Panel(DIALOG_PANEL.widthM, DIALOG_PANEL.heightM, DIALOG_PANEL.pxPerM);
  /** Called for every action pressed in a dialog (routed by the game to its features). */
  onAction: (id: string) => void = () => undefined;
  /** Called when a menu opens, so ongoing actions (teleport) can be cancelled. */
  onOpen: () => void = () => undefined;
  /** Pages that other features describe (players, goals, freeplay, the fee choice ...). */
  readonly pages: Partial<Record<Overlay, () => DialogModel>> = {};
  /** Pages that paint the VR panel themselves (the dance room with its figures); on a screen they use their page. */
  readonly paints: Partial<Record<Overlay, (p: Painter) => void>> = {};
  /** Called when a page that belongs to a feature is shown, so it can place things beside it. */
  onShow: (o: Overlay) => void = () => undefined;
  private openedAt = 0;
  /** The settings page shown (0.9.0: the settings come in pages). */
  settingsPage = 0;
  /** Play time with no menu open since the last break reminder (seconds). */
  playSeconds = 0;

  constructor(private readonly core: Core) {
    this.vrPanel.visible = false;
    core.scene.add(this.vrPanel.mesh);
    core.openOverlay = (o) => this.open(o);
  }


  /** Milliseconds since the overlay opened (for ignoring the echo of the key that opened it). */
  get age(): number {
    return performance.now() - this.openedAt;
  }

  /**
   * Asked before a menu opens: may it open now? A moving car first stops under black (C3), then
   * calls open again; return true to say "not yet". The pause for the headset coming off is never held.
   */
  holdOpen: (o: Overlay) => boolean = () => false;
  /** May the break reminder interrupt now? Not while a car is moving: it waits until it stops. */
  breakAllowed: () => boolean = () => true;

  open(o: Overlay): void {
    if (this.core.modes.mode === 'start') return;
    if (o !== 'paused' && this.holdOpen(o)) return;
    // However it was opened (on time, or held back by a moving car), the break starts the count again.
    if (o === 'break') this.playSeconds = 0;
    this.core.overlay = o;
    this.openedAt = performance.now();
    this.core.audio.pause();
    this.core.desktop.releaseLock();
    this.onOpen();
    if (this.core.xr) this.core.placeInFront(this.vrPanel, DIALOG_PANEL.distanceM, -0.15);
    this.show();
  }

  /** The text size changed: an open menu is fitted again where it is (review N3). */
  refit(): void {
    if (this.core.overlay && this.core.xr) this.core.placeInFront(this.vrPanel, DIALOG_PANEL.distanceM, -0.15, true);
  }

  /** After the player was moved (a new spawn in VR): puts an open menu in front of them again. */
  replace(): void {
    if (!this.core.overlay || !this.core.xr) return;
    this.core.placeInFront(this.vrPanel, DIALOG_PANEL.distanceM, -0.15);
    this.onShow(this.core.overlay);
  }

  /** Called when the menu turns to a page (What's new then starts at its first page). */
  onPage: (o: Overlay) => void = () => undefined;

  /** Shows a different page of the open menu. */
  switchTo(o: Overlay): void {
    this.core.overlay = o;
    this.onPage(o);
    this.show();
  }

  show(): void {
    const o = this.core.overlay;
    if (!o) return;
    const c = this.core;
    const paint = this.paints[o];
    if (c.xr && paint) {
      this.vrPanel.visible = true;
      this.vrPanel.draw(paint);
      this.onShow(o);
      return;
    }
    const page = this.pages[o];
    const d = page ? page() : overlayDialog(o, {
      t: (k, ...a) => c.t(k, ...a), settings: c.profile.settings, lang: c.save.lang, xr: c.xr, breakMinutes: BREAK_MINUTES,
      inBattle: c.modes.mode === 'battle', driving: c.modes.activity === 'drive', online: c.hasProfile && c.profile.settings.online, settingsPage: this.settingsPage,
    });
    if (c.xr) {
      this.vrPanel.visible = true;
      this.vrPanel.draw((p) => paintDialog(p, d));
    } else {
      c.htmlDialog.show(d, (id) => this.onAction(id));
    }
    this.onShow(o);
  }

  close(): void {
    if (!this.core.overlay) return;
    this.core.overlay = null;
    this.vrPanel.visible = false;
    this.core.htmlDialog.hide();
    this.core.audio.resume();
  }

  /** Closes the menu and, on desktop, captures the mouse again (Resume is a click, so it may). */
  resume(): void {
    this.close();
    if (!this.core.xr && this.core.modes.mode !== 'start') this.core.desktop.requestLock();
  }

  /** The headset came off, a system menu opened or the page was hidden (C9). */
  pauseForInterruption(): void {
    if (this.core.modes.mode === 'start' || this.core.overlay) return;
    this.open('paused');
  }

  /** Counts play time with no menu open; after BREAK_MINUTES suggests a break (C10). */
  tickPlayTime(dt: number): void {
    this.playSeconds += dt;
    // While a car is moving the reminder waits (it is not lost): it opens once the car has stopped.
    if (this.playSeconds >= BREAK_MINUTES * 60 && this.core.modes.mode === 'play' && this.breakAllowed()) {
      this.open('break');
    }
  }

  panels(out: Panel[]): void {
    if (this.core.overlay && this.core.xr) out.push(this.vrPanel);
  }

  refresh(): void {
    this.show();
  }

  reset(): void {
    this.close();
  }

  action(id: string): boolean {
    if (id === 'menu:resume' || id === 'break:ok') this.resume();
    else if (id === 'menu:settings') {
      this.settingsPage = 0;
      this.switchTo('settings');
    } else if (id === 'set:page:next') {
      this.settingsPage = (this.settingsPage + 1) % SETTINGS_PAGES;
      this.switchTo('settings');
    }
    else if (id === 'menu:language') this.switchTo('language');
    else if (id === 'menu:driving') this.switchTo('driving');
    else if (id === 'nav:back') this.switchTo('menu');
    else if (id === 'menu:goals') this.switchTo('goals');
    else if (id === 'menu:freeplay') this.switchTo('freeplay');
    else if (id === 'menu:news') this.switchTo('news');
    else if (id === 'menu:profiles') this.switchTo('profiles');
    else if (id === 'wrist:menu') this.open('menu');
    else if (id === 'wrist:build') {
      this.core.handBreak = !this.core.handBreak;
    }
    else return false;
    return true;
  }
}
