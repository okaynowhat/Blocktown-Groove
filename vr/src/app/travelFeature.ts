/**
 * Captain Coral and travel between districts. Coral stands in every district (DIST[i].npcs) and
 * opens the district guide (the 2D drawGuide). Travel is never a ride: the view fades to black,
 * the district is swapped while it is dark (with a calm "Sailing to..." panel that rides with the
 * player, not the head), and it fades in at the ferry's landing facing a clear way (C1, C3).
 *
 * A district opens when the boss of the one before it is beaten (distOpen, play.html line 1873).
 * A district that is not open yet can be looked round on a tour (the 2D tour, line 1880): no
 * battles, events, jobs, academy or building there, and only Captain Coral talks.
 *
 * The guide is an activity ('guide'), and so is the fade ('travel'): nothing else starts while
 * either runs, and the guide does not open while something else runs (travel is blocked during
 * any activity, as a delivery, an event or a lesson would otherwise be lost on the way).
 */
import { MeshBasicMaterial, Vector3 } from 'three';
import { DISTRICTS, districtOpen, npcIn } from '../game/districts';
import { spotToWorld } from '../game/rivals';
import { ITEM_NAME } from '../i18n/itemNames';
import type { StringKey } from '../i18n/strings';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import type { TileMap } from '../world/map';
import type { Cast, Character, Talk } from './cast';
import type { Core, Feature } from './core';
import { GUIDE_ABOUT, GUIDE_PAGE, guidePages, paintGuide, type GuideCard } from './guidePanels';
import { Placer, placePose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';
import { paintMessage } from './worldPanels';

/** The guide closes when the player walks this far from Captain Coral (metres), as the place panels. */
export const GUIDE_LEAVE = 5.5;
/**
 * The view stays dark this long before the district is swapped (seconds). With the short fade-out
 * the "Sailing to ..." line (three or four words) is on view for about 1.5 s: time for a young
 * reader at about three words a second, with a margin. Nothing moves meanwhile.
 */
export const TRAVEL_HOLD = 1.4;
/** What each district's card says it has: VR's own line for Downtown, the 2D g1 and g3, and VR's own g2vr. */

const scratch = new Vector3();

export class TravelFeature implements Feature {
  readonly panel = new Panel(PANEL_SIZES.guide.widthM, PANEL_SIZES.guide.heightM, PANEL_SIZES.guide.pxPerM);
  /** "Sailing to ..." while the view is dark: it rides with the player's rig (not the head) and shows above the fade. */
  readonly sailing: Panel;
  open = false;
  private readonly placer = new Placer();
  private readonly placeFn: PlaceFn = (e, b, side, out) => {
    placePose(e, this.coral, b, true, this.core.solidAt, out, side);
  };
  /** The guide's page of four cards (it opens at the page of the district the player is in). */
  private page = 0;
  private readonly coral = { x: 0, z: 0 };
  /** The little maps of the guide's cards, made once. */
  private readonly maps: TileMap[] = DISTRICTS.map((d) => d.gen());
  /** Set by the game: go to a district (or tour it). */
  go: (index: number, tour: boolean) => void = () => undefined;

  constructor(
    private readonly core: Core,
    private readonly cast: Cast,
  ) {
    this.panel.visible = false;
    const S = PANEL_SIZES.toast;
    this.sailing = new Panel(S.widthM, S.heightM, S.pxPerM);
    const mat = this.sailing.mesh.material as MeshBasicMaterial;
    mat.depthTest = false;
    this.sailing.mesh.renderOrder = 1002;
    this.sailing.visible = false;
    core.scene.add(this.panel.mesh);
    core.player.rig.add(this.sailing.mesh);
    this.district();
  }

  private t(k: StringKey, ...a: (string | number)[]): string {
    return this.core.t(k, ...a);
  }

  /** Captain Coral offers the guide whenever nothing else runs (on a tour too: it is the way back). */
  talk(c: Character): Talk | null {
    if (c.key !== 'ferry') return null;
    const free = this.core.modes.activity === 'none';
    const text = this.t('coralTalk');
    return free ? { text, button: { id: 'guide:open', label: this.t('prGuide') } } : { text: `${text} ${this.t('busyNow')}`, button: null };
  }

  private cards(): GuideCard[] {
    const p = this.core.profile;
    const here = this.core.district.index;
    return DISTRICTS.map((d, i) => {
      const prev = DISTRICTS[i - 1];
      const open = districtOpen(p.done, i);
      return {
        name: d.name,
        about: GUIDE_ABOUT[i] ?? 'g1',
        map: this.maps[i] ?? this.maps[0]!,
        won: d.items.filter((k) => p.items[k]).length,
        state: i === here && !this.core.tour ? 'here' : open ? 'go' : 'locked',
        lockItem: prev ? ITEM_NAME[prev.items[4]] : null,
      };
    });
  }

  private redraw(): void {
    if (!this.open || !this.core.hasProfile) return;
    const view = { cards: this.cards(), page: this.page };
    this.panel.draw((pt) => paintGuide(pt, (k, ...a) => this.core.t(k, ...a), view));
  }

  action(id: string): boolean {
    if (id === 'guide:open') {
      if (!this.core.modes.begin('guide')) return true;
      this.open = true;
      this.placer.reset();
      this.page = Math.floor(this.core.district.index / GUIDE_PAGE);
      this.panel.visible = true;
      // Coral's own talk panel steps aside while his guide is open.
      this.cast.quietTalk = 'ferry';
      this.redraw();
      this.place();
      return true;
    }
    if (id === 'guide:page:prev' || id === 'guide:page:next') {
      const to = this.page + (id === 'guide:page:next' ? 1 : -1);
      if (this.open && to >= 0 && to < guidePages(DISTRICTS.length)) {
        this.page = to;
        this.redraw();
      }
      return true;
    }
    if (id === 'guide:close') {
      this.close();
      return true;
    }
    const m = /^guide:go:(\d)$/.exec(id);
    if (!m || !this.open) return !!m;
    const i = Number(m[1]);
    const d = DISTRICTS[i];
    if (!d) return true;
    // The district on show closes the guide; an open one is travelled to; a locked one is toured (guideAct).
    if (i === this.core.district.index && !this.core.tour) {
      this.close();
      return true;
    }
    this.close();
    this.go(i, !districtOpen(this.core.profile.done, i));
    return true;
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.panel.visible = false;
    this.cast.quietTalk = null;
    if (this.core.modes.activity === 'guide') this.core.modes.end();
  }

  /** How many trips have shown the "Sailing to ..." panel (for the test hook). */
  sailings = 0;

  /**
   * The "Sailing to ..." panel: drawn and placed once, in front of the head when the fade starts,
   * then it stays where it is in the rig (it does not follow the head).
   */
  showSailing(index: number): void {
    const d = DISTRICTS[index];
    if (!d || this.sailing.visible) return;
    this.sailings++;
    const text = this.t('travelling', this.t(d.name));
    this.sailing.draw((p) => paintMessage(p, text));
    const c = this.core;
    const yaw = c.player.headYaw() - c.player.rig.rotation.y;
    const local = c.player.rig.worldToLocal(scratch.copy(c.head));
    this.sailing.mesh.position.set(local.x - Math.sin(yaw) * 1.6, local.y - 0.1, local.z - Math.cos(yaw) * 1.6);
    this.sailing.mesh.rotation.set(0, yaw, 0);
    this.sailing.visible = true;
  }

  hideSailing(): void {
    this.sailing.visible = false;
  }

  private place(): void {
    placePanel(this.panel, this.placer, this.core.head, this.placeFn);
  }

  /** The guide stays beside Coral while the player stands near, and closes when they walk away. */
  update(): void {
    if (!this.open) return;
    const h = this.core.head;
    if (Math.hypot(h.x - this.coral.x, h.z - this.coral.z) > GUIDE_LEAVE || this.core.modes.mode !== 'play') {
      this.close();
      return;
    }
    this.place();
  }

  refresh(): void {
    this.redraw();
  }

  reset(): void {
    this.close();
    this.hideSailing();
    if (this.core.modes.activity === 'travel') this.core.modes.end();
  }

  /** Captain Coral stands somewhere else in each district. */
  district(): void {
    this.close();
    const coral = npcIn(this.core.district, 'ferry');
    if (coral) Object.assign(this.coral, spotToWorld(coral.at));
  }

  panels(out: Panel[]): void {
    if (this.open && this.core.modes.mode === 'play') out.push(this.panel);
  }
}
