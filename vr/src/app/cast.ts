import { placesIn, type PlaceId } from '../game/places';
import { corner2d, spotToWorld, type Look, type NpcKind, type RivalId } from '../game/rivals';
import type { StringKey } from '../i18n/strings';
import type { WornId } from '../game/items';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { Figure } from '../world/figure';
import type { Core, Feature } from './core';
import { Placer, TALK_SIDE, openSidePose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';
import { paintLabel, paintTalk } from './worldPanels';

/** Characters' talk panels appear within this distance (metres). */
export const TALK_RANGE = 4.5;
/** A talk panel already showing stays up to this far, so it does not flicker at the edge. */
export const TALK_KEEP = TALK_RANGE + 0.5;
/** Figures further away than this are not drawn (they are under 2.5 degrees tall there). */
export const FIGURE_RANGE = 40;
/**
 * Name labels further away than this are hidden. A label's letters are 0.9 degrees tall at 4 m and
 * only a quarter of that at 15 m, where they cannot be read anyway; hiding them there also keeps
 * the draw calls inside the budget now that the places add their own labels.
 */
export const LABEL_RANGE = 15;

export type CharacterKey = RivalId | NpcKind | PlaceId;

export interface Character {
  key: CharacterKey;
  name: string;
  home: { x: number; z: number };
  /** The person standing there; null for a place without a keeper (a hut, a vault, a board). */
  figure: Figure | null;
  look: Look | null;
  label: Panel;
  /** A place's label is its translated name (redrawn when the language changes). */
  labelKey: StringKey | null;
  talk: Panel;
  /** Taken away for a battle or another activity: the cast does not move it. */
  busy: boolean;
  /** The talk panel shows old text and is repainted before it is next shown. */
  stale: boolean;
}

/** What a character's talk panel says, and its button (if there is something to start). */
export interface Talk {
  text: string;
  button: { id: string; label: string } | null;
}


/**
 * Every character of the district on show: their figure, name label and talk panel, built when
 * the district is shown and freed when it is left. Only the nearest
 * character within TALK_RANGE shows its panel, placed at reading distance (C11). What a panel
 * says comes from the features through `talk`.
 */
export class Cast implements Feature {
  readonly characters: Character[] = [];
  /** Where everyone in the district lives (metres): kept in step with `characters`, read without allocating. */
  readonly homes: { x: number; z: number }[] = [];
  /** Decides what a character says now (set by the game from its features). */
  talk: (c: Character) => Talk = (c) => ({ text: c.name, button: null });
  /** Decides what a character wears now. */
  wears: (c: Character) => readonly WornId[] = () => [];
  private shown: Character | null = null;
  /** A character whose talk panel stays hidden (Sky while the wardrobe panel is open). */
  quietTalk: CharacterKey | null = null;

  /** Whether a character is there now (Copycat Cody comes once a day). */
  present: (c: Character) => boolean = () => true;
  private labelLang = '';

  constructor(private readonly core: Core) {
    this.build();
  }

  /** The characters of the district on show. */
  private build(): void {
    const d = this.core.district;
    for (const r of d.rivals) this.add(r.id, r.name, r.look, spotToWorld(r.at), null);
    for (const n of d.npcs) this.add(n.kind, n.name, n.look, spotToWorld(n.at), null);
    for (const p of placesIn(d.index)) {
      const k = p.keeper;
      this.add(p.id, k?.name ?? '', k?.look ?? null, spotToWorld(corner2d(...p.corner)), k ? null : PLACE_TITLE[p.id] ?? null);
    }
  }

  /** Another district: the old characters are freed and the new ones built (their outfits follow at refresh). */
  district(): void {
    for (const c of this.characters) {
      c.figure?.dispose();
      c.label.dispose();
      c.talk.dispose();
    }
    this.characters.length = 0;
    this.homes.length = 0;
    this.shown = null;
    this.quietTalk = null;
    this.labelLang = '';
    this.build();
    this.refresh();
  }

  /** The character of this kind in the district on show, if there is one. */
  find(key: CharacterKey): Character | null {
    return this.characters.find((x) => x.key === key) ?? null;
  }

  private add(key: CharacterKey, name: string, look: Look | null, home: { x: number; z: number }, labelKey: StringKey | null): void {
    const figure = look ? new Figure(look) : null;
    figure?.group.position.set(home.x, 0, home.z);
    const L = PANEL_SIZES.label;
    const label = new Panel(L.widthM, L.heightM, L.pxPerM, { mipmaps: true });
    if (!labelKey) label.draw((p) => paintLabel(p, name));
    // A place without a keeper has its sign and "?" marker below the label (placesFeature.ts).
    label.mesh.position.set(home.x, figure ? 2.0 : 2.9, home.z);
    const T = PANEL_SIZES.sam;
    const talk = new Panel(T.widthM, T.heightM, T.pxPerM);
    talk.visible = false;
    this.core.scene.add(label.mesh, talk.mesh);
    if (figure) this.core.scene.add(figure.group);
    this.homes.push(home);
    this.characters.push({ key, name, home, figure, look, label, labelKey, talk, busy: false, stale: true });
  }

  /** Is anyone standing within r metres of (x, z)? A car stops short of everyone (no harm of any kind). */
  standsNear(x: number, z: number, r: number): boolean {
    for (const c of this.characters) {
      if (!this.present(c)) continue;
      const p = c.busy && c.figure ? c.figure.group.position : c.home;
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r) return true;
    }
    return false;
  }

  get(key: CharacterKey): Character {
    const c = this.characters.find((x) => x.key === key);
    if (!c) throw new Error(`no character ${key}`);
    return c;
  }

  /** The character whose talk panel is showing, if any. */
  get near(): Character | null {
    return this.shown;
  }

  /**
   * After progress, outfit, activity or language changes: outfits update, the talk panel on show
   * is repainted now and the others when they are next shown (one canvas upload, not eleven).
   */
  refresh(): void {
    const lang = this.core.save.lang;
    for (const c of this.characters) {
      c.stale = true;
      if (c.figure && c.look) c.figure.dress(c.look, this.wears(c));
      const key = c.labelKey;
      if (key && lang !== this.labelLang) c.label.draw((p) => paintLabel(p, this.core.t(key)));
    }
    this.labelLang = lang;
    if (this.shown) this.paintTalk(this.shown);
  }

  private paintTalk(c: Character): void {
    const talk = this.talk(c);
    c.talk.draw((p) => paintTalk(p, talk.text, talk.button));
    c.stale = false;
  }

  private readonly placer = new Placer();
  private placedFor: Character | null = null;
  private readonly placeFn: PlaceFn = (e, b, side, out) => {
    if (this.placedFor) openSidePose(e, this.placedFor.home, TALK_SIDE, b, this.core.solidAt, out, side);
  };

  reset(): void {
    this.shown = null;
    for (const c of this.characters) c.talk.visible = false;
  }

  /**
   * Idle bob, facing the player, labels, and the nearest character's talk panel. Not called
   * while a menu is open, so nothing moves under it (C9).
   */
  /**
   * Hides every name label (a dance room's song, 0.8.0: the room's own scoreboard is in view, and
   * each label is a draw call, two in a headset).
   */
  hideLabels = false;
  /** Lower detail (0.9.0): figures are drawn only this near, and labels only half as far. */
  figureRange = FIGURE_RANGE;
  labelRange = LABEL_RANGE;

  update(now: number, showTalk: boolean): void {
    const head = this.core.head;
    let best: Character | null = null;
    let bestD = Infinity;
    for (const c of this.characters) {
      const d = (head.x - c.home.x) ** 2 + (head.z - c.home.z) ** 2;
      const here = this.present(c);
      // Far figures are not drawn: at that distance they are a few pixels, and each is a draw call.
      if (c.figure && !c.busy) c.figure.group.visible = here && d < this.figureRange * this.figureRange;
      if (!c.busy && here) {
        if (c.figure) {
          c.figure.update(now);
          c.figure.group.rotation.y = Math.atan2(head.x - c.home.x, head.z - c.home.z);
        }
        const reach = c === this.shown ? TALK_KEEP : TALK_RANGE;
        if (showTalk && d < reach * reach && d < bestD && c.key !== this.quietTalk) {
          bestD = d;
          best = c;
        }
      }
      c.label.mesh.rotation.y = Math.atan2(head.x - c.home.x, head.z - c.home.z);
      // While the wardrobe is open its mirror's label is the only one, so none overlap it.
      c.label.visible = !c.busy && here && d < this.labelRange * this.labelRange && this.quietTalk === null && !this.hideLabels;
    }
    if (this.shown && this.shown !== best) this.shown.talk.visible = false;
    this.shown = best;
    if (best) {
      if (best.stale) this.paintTalk(best);
      best.talk.visible = true;
      if (this.placedFor !== best) {
        this.placer.reset();
        this.placedFor = best;
      }
      placePanel(best.talk, this.placer, head, this.placeFn);
    }
  }

  /** Puts a character back where it lives (after a battle borrowed it). */
  sendHome(c: Character): void {
    c.busy = false;
    const f = c.figure;
    if (!f) return;
    f.setPose('idle', 0);
    f.group.position.set(c.home.x, 0, c.home.z);
    f.group.rotation.set(0, 0, 0);
    this.core.scene.add(f.group);
  }

  panels(out: Panel[]): void {
    if (this.shown && this.core.modes.mode === 'play') out.push(this.shown.talk);
  }
}

/** The sign on a place without a keeper. */
const PLACE_TITLE: Partial<Record<PlaceId, StringKey>> = { hut: 'spHut', vault: 'spVault', board: 'spBoard' };
