import { ACADEMY_PIECES, DISTRICT_ITEMS, SHOP_ITEMS, priceOf, type AcademyPieceId, type ItemId } from '../game/items';

/** Which course gives each academy piece (the 2D wardrobe's lock lines, play.html line 3024). */
const LOCK_ACAD = ['lockAcad', 'lockAcad2', 'lockAcad3', 'lockAcad4', 'lockAcad5', 'lockAcad6'] as const;
import { LOOK_PARTS, NAMES, lookOf, stepName, stepPart } from '../game/looks';
import { spotToWorld } from '../game/rivals';
import { DISTRICTS, npcIn } from '../game/districts';
import { shopAct } from '../game/shop';
import { has, wornItems } from '../game/story';
import { ITEM_NAME } from '../i18n/itemNames';
import type { StringKey } from '../i18n/strings';
import { Panel } from '../ui/panel';
import { PANEL_SIZES } from '../ui/panelSizes';
import { Figure } from '../world/figure';
import { TALK_RANGE, type Cast, type Character, type Talk } from './cast';
import type { Core, Feature } from './core';
import type { Overlays } from './overlays';
import { Placer, SHOP_SIDE, openSidePose, type PlaceFn } from './placement';
import { placePanel } from './panelPlace';
import { SHOP_TABS, SHOP_TAB_PAGE, paintLabel, paintShop, shopTabPage, type ShopRow, type ShopTab } from './worldPanels';
import { creatorPage } from './pages';

/** The mirror figure stands this far to the side of Stylist Sky (metres). */
/** The mirror stands this far east of Sky and a little south, so it does not hide her. */
export const MIRROR_OFFSET = { x: 1.4, z: 0.7 };
/** Where each district's pieces are won, as the 2D wItems lock lines ('locked', 'locked2' and so on). */
const LOCKED: readonly StringKey[] = ['locked', 'locked2', 'locked3', 'locked4', 'locked5', 'locked6', 'locked7', 'locked8', 'locked9', 'locked10'];

/**
 * Stylist Sky's wardrobe and shop: a panel beside Sky to switch pieces on and off and buy shop
 * pieces, a mirror figure that shows the player's own look and outfit (the player has no body in
 * VR), and the look creator page with the 2D palettes.
 */
/** The wardrobe closes beyond this (metres): a metre past where Sky offers it, so head sway cannot close it. */
export const LEAVE_RANGE = TALK_RANGE + 1;

export class ShopFeature implements Feature {
  readonly panel = new Panel(PANEL_SIZES.shop.widthM, PANEL_SIZES.shop.heightM, PANEL_SIZES.shop.pxPerM);
  readonly mirror: Figure;
  private readonly mirrorLabel: Panel;
  private open = false;
  private readonly placer = new Placer();
  private readonly placeFn: PlaceFn = (e, b, side, out) => {
    openSidePose(e, this.sky, SHOP_SIDE, b, this.core.solidAt, out, side);
  };
  private note: string | null = null;
  private noteUntil = 0;

  get isOpen(): boolean {
    return this.open;
  }

  private tab: ShopTab = 'down';
  /** Stylist Sky and her mirror stand at a corner of every district (DIST[i].npcs). */
  private readonly sky = { x: 0, z: 0 };
  private readonly mirrorHome = { x: 0, z: 0 };

  constructor(private readonly core: Core, private readonly overlays: Overlays, private readonly cast: Cast) {
    this.mirror = new Figure(lookOf({ skin: 0, hair: 1, hairc: 0, shirt: 0, pants: 0 }));
    this.mirror.group.position.set(this.mirrorHome.x, 0, this.mirrorHome.z);
    const L = PANEL_SIZES.label;
    this.mirrorLabel = new Panel(L.widthM, L.heightM, L.pxPerM, { mipmaps: true });
    this.panel.visible = false;
    this.moveToDistrict();
    core.scene.add(this.mirror.group, this.mirrorLabel.mesh, this.panel.mesh);
    overlays.pages.creator = () => creatorPage((k, ...a) => core.t(k, ...a), core.profile);
    overlays.onShow = (o) => this.placeMirror(o === 'creator');
  }

  /** Sky, her mirror and its label stand where the district on show puts her. */
  private moveToDistrict(): void {
    const sky = npcIn(this.core.district, 'shop');
    if (sky) Object.assign(this.sky, spotToWorld(sky.at));
    this.mirrorHome.x = this.sky.x + MIRROR_OFFSET.x;
    this.mirrorHome.z = this.sky.z + MIRROR_OFFSET.z;
    this.mirror.group.position.set(this.mirrorHome.x, 0, this.mirrorHome.z);
    this.mirrorLabel.mesh.position.set(this.mirrorHome.x, 2.0, this.mirrorHome.z);
  }

  private t(k: StringKey, ...a: (string | number)[]): string {
    return this.core.t(k, ...a);
  }

  talk(c: Character): Talk | null {
    if (c.key !== 'shop') return null;
    return { text: this.t('skyTalk'), button: this.open ? null : { id: 'shop:open', label: this.t('prShop') } };
  }

  /** Dresses the mirror in the current player's look and outfit. */
  dressMirror(): void {
    if (!this.core.hasProfile) return;
    const p = this.core.profile;
    this.mirror.dress(lookOf(p.look), wornItems(p));
  }

  /**
   * While the look creator is open the mirror stands beside it (in VR beside the menu panel, on
   * desktop to the right of the dialog), so the player sees each change; then it goes back to Sky.
   */
  private placeMirror(beside: boolean): void {
    const g = this.mirror.group;
    if (beside && this.core.xr) {
      const o = this.overlays.vrPanel.mesh;
      const yaw = o.rotation.y;
      g.position.set(o.position.x + Math.cos(yaw) * 1.1, 0, o.position.z - Math.sin(yaw) * 1.1);
    } else if (beside) {
      const h = this.core.head;
      const yaw = this.core.player.headYaw();
      const ahead = 3.2;
      const right = 3.4;
      g.position.set(h.x - Math.sin(yaw) * ahead + Math.cos(yaw) * right, 0, h.z - Math.cos(yaw) * ahead - Math.sin(yaw) * right);
    } else {
      g.position.set(this.mirrorHome.x, 0, this.mirrorHome.z);
    }
    // The world is paused under a menu, so face the player now.
    const h = this.core.head;
    g.rotation.y = Math.atan2(h.x - g.position.x, h.z - g.position.z);
  }

  update(now: number): void {
    const h = this.core.head;
    const g = this.mirror.group;
    g.rotation.y = Math.atan2(h.x - g.position.x, h.z - g.position.z);
    this.mirrorLabel.mesh.rotation.y = Math.atan2(h.x - this.mirrorHome.x, h.z - this.mirrorHome.z);
    this.mirror.update(now);
    if (!this.open) return;
    if (this.note && performance.now() > this.noteUntil) {
      this.note = null;
      this.redraw();
    }
    const d = Math.hypot(h.x - this.sky.x, h.z - this.sky.z);
    if (d > LEAVE_RANGE || this.core.modes.mode !== 'play') {
      this.close();
      return;
    }
    // On the open side of Sky: the other side if a building is in the way.
    placePanel(this.panel, this.placer, h, this.placeFn);
  }

  private rows(): ShopRow[] {
    const p = this.core.profile;
    const district = DISTRICTS.find((d) => d.id === this.tab);
    const ids: readonly ItemId[] = district ? district.items : this.tab === 'shop' ? SHOP_ITEMS.map((s) => s.id) : ACADEMY_PIECES;
    return ids.map((k) => {
      const owned = has(p, k);
      const price = priceOf(k);
      let label: string;
      let enabled = true;
      let status = owned && p.wear[k] ? this.t('wearing') : '';
      if (owned) label = this.t(p.wear[k] ? 'takeOff' : 'wear');
      else if (price !== null) label = this.t('buyFor', price);
      else {
        // An academy piece says which course gives it (the 2D lockAcad lines).
        const course = ACADEMY_PIECES.indexOf(k as AcademyPieceId);
        // A district's piece says where it is won (the 2D 'locked' lines, one per district).
        label = this.t(course >= 0 ? 'learnIt' : LOCKED[district?.index ?? 0] ?? 'locked');
        if (course >= 0) status = this.t(LOCK_ACAD[course] ?? 'lockAcad');
        enabled = false;
      }
      return { id: `shop:item:${k}`, name: this.t(ITEM_NAME[k]), status, statusOk: owned, label, enabled };
    });
  }

  private redraw(): void {
    if (!this.core.hasProfile) return;
    const p = this.core.profile;
    const view = { title: this.t('wardrobe'), coins: this.note ?? this.t('coins', p.coins), tab: this.tab, rows: this.rows() };
    this.panel.draw((pt) => paintShop(pt, (k, ...a) => this.core.t(k, ...a), view));
    this.dressMirror();
  }

  private close(): void {
    this.open = false;
    this.note = null;
    this.panel.visible = false;
    this.cast.quietTalk = null;
  }

  action(id: string): boolean {
    if (id === 'shop:open') {
      this.open = true;
      this.placer.reset();
      // The wardrobe opens at the district's own tab, as the 2D wtab = DI.
      this.tab = this.core.district.id;
      this.panel.visible = true;
      this.cast.quietTalk = 'shop';
      this.redraw();
      return true;
    }
    if (id === 'shop:close') {
      this.close();
      return true;
    }
    if (id === 'shop:tabs:prev' || id === 'shop:tabs:next') {
      const to = SHOP_TABS[(shopTabPage(this.tab) + (id === 'shop:tabs:next' ? 1 : -1)) * SHOP_TAB_PAGE];
      if (to) {
        this.tab = to;
        this.redraw();
      }
      return true;
    }
    const tab = /^shop:tab:(\w+)$/.exec(id)?.[1];
    const known = SHOP_TABS.find((x) => x === tab);
    if (known) {
      this.tab = known;
      this.redraw();
      return true;
    }
    if (id === 'shop:look') {
      this.overlays.open('creator');
      return true;
    }
    const m = /^shop:item:(\w+)$/.exec(id);
    if (m) {
      const k = [...DISTRICT_ITEMS, ...SHOP_ITEMS.map((s) => s.id)].find((x) => x === m[1]);
      if (k) this.buy(k);
      return true;
    }
    return this.lookAction(id);
  }

  /** Feedback: on the wardrobe itself in VR (a toast would cover it), a toast on desktop. */
  private tell(text: string, seconds: number): void {
    if (!this.core.xr) {
      this.core.toast(text, seconds);
      return;
    }
    this.note = text;
    this.noteUntil = performance.now() + seconds * 1000;
  }

  private buy(k: ItemId): void {
    const r = shopAct(this.core.profile, k);
    const c = this.core;
    if (r === 'bought') {
      this.tell(this.t('bought', this.t(ITEM_NAME[k])), 2);
      c.audio.sfx('coin');
    } else if (r === 'notEnough') {
      this.tell(this.t('notEnough'), 3);
      c.audio.sfx('miss');
    } else if (r === 'locked') {
      this.tell(this.t('locked'), 2);
    } else {
      c.audio.sfx('block');
    }
    c.persist();
    this.redraw();
    this.cast.refresh();
  }

  // ---------- the look creator (an overlay page) ----------

  private lookAction(id: string): boolean {
    if (id === 'look:done') {
      this.overlays.resume();
      this.core.persist();
      return true;
    }
    const m = /^look:(name|skin|hair|hairc|shirt|pants):(-1|1)$/.exec(id);
    if (!m) return false;
    const p = this.core.profile;
    const d = m[2] === '1' ? 1 : -1;
    const part = LOOK_PARTS.find((x) => x === m[1]);
    if (part) stepPart(p.look, part, d);
    else p.ni = stepName(p.ni, d);
    this.dressMirror();
    this.drawMirrorLabel();
    this.core.persist();
    this.overlays.show();
    return true;
  }

  private drawMirrorLabel(): void {
    const p = this.core.profile;
    this.mirrorLabel.draw((pt) => paintLabel(pt, `${NAMES[p.ni] ?? NAMES[0]} (${this.t('you')})`));
  }

  /** Redraws after a language or player change. */
  refresh(): void {
    if (!this.core.hasProfile) return;
    this.drawMirrorLabel();
    this.dressMirror();
    if (this.open) this.redraw();
  }

  reset(): void {
    this.close();
    this.placeMirror(false);
  }

  /** Another district: the wardrobe closes and Sky and the mirror stand at her corner there. */
  district(): void {
    this.close();
    this.moveToDistrict();
    this.placeMirror(false);
  }

  panels(out: Panel[]): void {
    if (this.open && this.core.modes.mode === 'play') out.push(this.panel);
  }
}
