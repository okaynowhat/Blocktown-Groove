import type { Sfx } from '../audio/audio';
import type { Battle } from '../game/battle';
import type { StringKey } from '../i18n/strings';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import type { Core, Feature } from './core';
import { paintCaption } from './worldPanels';

/** How long a caption shows (seconds). */
export const CAPTION_SECONDS = 2.5;

/**
 * Captions for sounds that carry information (0.9.0, a setting, off by default). A sound that only
 * repeats what is already on view has none: a click, a hit in a battle (the battle's own PERFECT,
 * GOOD and MISS words say it, and its result board says how the song went). The others get a short
 * calm line: well done, not this time, coins, a block arriving, and a start (an event, a room's song).
 */
export function captionFor(kind: Sfx, inBattle: boolean): StringKey | null {
  if (kind === 'click' || kind === 'hit') return null;
  if (inBattle && (kind === 'miss' || kind === 'win')) return null;
  return kind === 'win' ? 'capWin' : kind === 'miss' ? 'capMiss' : kind === 'coin' ? 'capCoin' : kind === 'block' ? 'capBlock' : null;
}

/**
 * Shows the captions: on a screen at the bottom middle, apart from the toasts; in VR on a small
 * panel placed once well below the eye, or in a battle on the right of the score board (never over
 * the arrows' track, C44). It never moves and never flashes; a new caption replaces the old one.
 */
export class CaptionsFeature implements Feature {
  readonly panel = new Panel(PANEL_SIZES.caption.widthM, PANEL_SIZES.caption.heightM, PANEL_SIZES.caption.pxPerM);
  private until = 0;
  /** The last caption shown (for the test hook). */
  last: StringKey | null = null;

  constructor(private readonly core: Core, private readonly battle: Battle) {
    this.panel.visible = false;
    core.scene.add(this.panel.mesh);
    core.audio.onSfx = (k) => {
      const key = captionFor(k, core.modes.mode === 'battle');
      if (key) this.show(key);
    };
    core.caption = (k) => this.show(k);
  }

  show(key: StringKey): void {
    const c = this.core;
    if (!c.hasProfile || !c.profile.settings.captions || c.modes.mode === 'start') return;
    const inBattle = c.modes.mode === 'battle' && this.battle.active;
    const until = performance.now() + CAPTION_SECONDS * 1000;
    // The same caption again while it shows: it stays a little longer where it is (C44: a caption
    // never moves once shown).
    if (this.panel.visible && this.last === key && this.inBattle === inBattle) {
      this.until = until;
      return;
    }
    this.last = key;
    this.inBattle = inBattle;
    const text = c.t(key);
    if (!c.xr) {
      c.hud.caption(text, CAPTION_SECONDS, c.modes.mode === 'battle');
      return;
    }
    this.panel.draw((p) => paintCaption(p, text));
    if (inBattle) {
      // Mirrored from the room board: right of the score board, turned towards the player.
      this.battle.sideRight.add(this.panel.mesh);
      this.panel.mesh.position.set(0, 0, 0);
      this.panel.mesh.rotation.set(0, 0, 0);
      this.battle.layoutSides();
    } else if (!this.panel.visible || this.panel.mesh.parent !== c.scene) {
      c.scene.add(this.panel.mesh);
      c.placeInFront(this.panel, 1.5, -0.75);
    }
    this.panel.visible = true;
    this.until = until;
  }

  /** Whether the caption on show was placed in a battle. */
  private inBattle = false;

  /** The text size changed: a caption on show outside a battle is fitted again where it is (review N3). */
  refit(): void {
    if (this.panel.visible && this.panel.mesh.parent === this.core.scene) this.core.placeInFront(this.panel, 1.5, -0.75, true);
  }

  /** Hides a caption whose time is up (called every frame). */
  update(): void {
    if (this.panel.visible && performance.now() > this.until) this.panel.visible = false;
  }

  reset(): void {
    this.panel.visible = false;
  }
}
