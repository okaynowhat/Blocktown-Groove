/**
 * Paints every text panel in both languages and checks the layout: text stays on the panel,
 * nothing overlaps, button labels fit their buttons, and every letter is big enough in
 * degrees at the distance the panel is read from. Runs with a fake canvas in vitest and with
 * a real canvas (real fonts) in the browser end-to-end test.
 */
import { overlayDialog, type Overlay } from '../../src/app/dialogs';
import { confirmDeletePage, creatorPage, crownPage, feePage, freeplayPage, goalsPage, newsPage, profilesPage, type T } from '../../src/app/pages';
import {
  paintLabel, paintMessage, paintNode, paintPizzaLid, paintResult, paintShop, paintTalk, paintWrist, paintZoneBoard, type ShopView,
} from '../../src/app/worldPanels';
import { DISTRICT_ITEMS, SHOP_ITEMS, priceOf, type ItemId } from '../../src/game/items';
import { NAMES } from '../../src/game/looks';
import { RIVALS } from '../../src/game/rivals';
import { ITEM_NAME } from '../../src/i18n/itemNames';
import { translate } from '../../src/i18n/i18n';
import type { StringKey } from '../../src/i18n/strings';
import { defaultSettings, newProfile, type Lang, type Profile } from '../../src/save/schema';
import type { DialogModel } from '../../src/ui/dialog';
import { paintPlace, type PlaceView } from '../../src/app/placePanels';
import type { PlaceId, PlaceMsg } from '../../src/game/places';
import { paintDialog } from '../../src/ui/dialog';
import { Painter } from '../../src/ui/panel';
import { MIN_TARGET_DEG, MIN_TEXT_DEG, PANEL_SIZES, capDegrees, pxDegrees, type PanelSize } from '../../src/ui/panelSizes';

export interface TextRec {
  text: string;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  size: number;
}

/** A canvas context that records what text is drawn and where. */
export type RecordingContext = CanvasRenderingContext2D & { texts: TextRec[] };

export interface PanelReport {
  name: string;
  minFontPx: number;
  minDeg: number;
  problems: string[];
}

/** Wraps fillText on a real or fake context so every call is recorded with its box. */
export function recordText(ctx: CanvasRenderingContext2D): RecordingContext {
  const rec = ctx as RecordingContext;
  rec.texts = [];
  const fill = ctx.fillText.bind(ctx);
  rec.fillText = (s: string, x: number, y: number) => {
    const size = Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 0);
    const w = ctx.measureText(s).width;
    const x0 = ctx.textAlign === 'center' ? x - w / 2 : ctx.textAlign === 'right' ? x - w : x;
    const y0 = ctx.textBaseline === 'middle' ? y - size / 2 : y;
    if (s.trim()) rec.texts.push({ text: s, x0, x1: x0 + w, y0, y1: y0 + size, size });
    fill(s, x, y);
  };
  return rec;
}

function overlap(a: { x0: number; x1: number; y0: number; y1: number }, b: { x0: number; x1: number; y0: number; y1: number }): boolean {
  return a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;
}

function check(name: string, size: PanelSize, makeCtx: (w: number, h: number) => RecordingContext, paint: (p: Painter) => void): PanelReport {
  const w = Math.round(size.widthM * size.pxPerM);
  const h = Math.round(size.heightM * size.pxPerM);
  const ctx = makeCtx(w, h);
  const p = new Painter(ctx, w, h);
  paint(p);
  const problems: string[] = [];
  const texts = ctx.texts;
  const minFontPx = Math.min(...texts.map((t) => t.size));
  const minDeg = capDegrees(minFontPx, size);
  if (minDeg < MIN_TEXT_DEG) problems.push(`smallest text ${minFontPx}px is ${minDeg.toFixed(2)} degrees`);
  for (const t of texts) {
    if (t.x0 < 0 || t.x1 > w || t.y0 < 0 || t.y1 > h) problems.push(`"${t.text}" runs off the panel`);
  }
  const buttons = p.buttons.map((b) => ({ id: b.id, x0: b.x, x1: b.x + b.w, y0: b.y, y1: b.y + b.h }));
  for (const b of buttons) if (b.x0 < 0 || b.x1 > w || b.y0 < 0 || b.y1 > h) problems.push(`button ${b.id} runs off the panel`);
  for (const b of buttons) {
    const deg = pxDegrees(Math.min(b.x1 - b.x0, b.y1 - b.y0), size);
    if (deg < MIN_TARGET_DEG) problems.push(`button ${b.id} is only ${deg.toFixed(1)} degrees`);
  }
  for (let i = 0; i < buttons.length; i++) {
    for (let j = i + 1; j < buttons.length; j++) if (overlap(buttons[i]!, buttons[j]!)) problems.push(`buttons ${buttons[i]!.id} and ${buttons[j]!.id} overlap`);
  }
  for (const t of texts) {
    const home = buttons.find((b) => t.x0 >= b.x0 - 1 && t.x1 <= b.x1 + 1 && t.y0 >= b.y0 - 1 && t.y1 <= b.y1 + 1);
    if (home) {
      if (t.x1 - t.x0 > home.x1 - home.x0 - 10) problems.push(`label "${t.text}" does not fit button ${home.id}`);
      continue;
    }
    const hit = buttons.find((b) => overlap(t, b));
    if (hit) problems.push(`"${t.text}" overlaps button ${hit.id}`);
  }
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      if (overlap(texts[i]!, texts[j]!)) problems.push(`"${texts[i]!.text}" overlaps "${texts[j]!.text}"`);
    }
  }
  return { name, minFontPx, minDeg, problems };
}

/** The longest names that can appear in a panel. */
const LONG_NAME = RIVALS.reduce((a, r) => (r.name.length > a.length ? r.name : a), '');
const LONG_PLAYER: (typeof NAMES)[number] = NAMES.reduce((a, n) => (n.length > a.length ? n : a));

/** A profile that has done and owns everything, so every page shows its longest lines. */
function fullProfile(): Profile {
  const p = newProfile(NAMES.indexOf(LONG_PLAYER), 0);
  p.coins = 21000000;
  for (const k of DISTRICT_ITEMS) p.items[k] = true;
  for (const s of SHOP_ITEMS) p.owned[s.id] = true;
  for (const r of RIVALS) {
    p.done[r.id] = true;
    p.best[r.id] = 99999;
  }
  return p;
}

function shopView(t: T, tab: 'outfit' | 'shop', owned: boolean): ShopView {
  const ids: readonly ItemId[] = tab === 'outfit' ? DISTRICT_ITEMS : SHOP_ITEMS.map((s) => s.id);
  return {
    title: t('wardrobe'), coins: t('coins', 21000000), tab,
    rows: ids.map((k) => {
      const price = priceOf(k);
      return {
        id: `shop:item:${k}`, name: t(ITEM_NAME[k]), status: owned ? t('wearing') : '',
        label: owned ? t('takeOff') : price === null ? t('locked') : t('buyFor', price), enabled: owned || price !== null,
      };
    }),
  };
}

const msgOf = (key: string, ...args: number[]): PlaceMsg => ({ ok: key.endsWith('Ok') || key.startsWith('lane'), key, args });

/** Every place panel state, with its longest message. */
function placeViews(): [string, PlaceId, PlaceView, PlaceMsg | null][] {
  return [
    ['hut fresh xr', 'hut', { kind: 'hut', target: 30, left: 12, pay: 8, roll: 0, hit: false, xr: true }, null],
    ['hut found', 'hut', { kind: 'hut', target: 50, left: 0, pay: 8, roll: 100, hit: true, xr: true }, msgOf('hutFound', 100, 8)],
    ['hut tired', 'hut', { kind: 'hut', target: 8, left: 0, pay: 1, roll: 0, hit: false, xr: false }, msgOf('hutTired')],
    ['chest bury', 'chest', { kind: 'chest', mode: 'bury', canPay: false }, msgOf('notEnough')],
    ['chest show', 'chest', { kind: 'chest', mode: 'show', words: [0, 7, 4, 6] }, null],
    ['chest dig empty', 'chest', { kind: 'chest', mode: 'dig', entry: [] }, msgOf('chestNo')],
    ['chest dig full', 'chest', { kind: 'chest', mode: 'dig', entry: [3, 5, 1, 2] }, msgOf('chestOk', 20)],
    ['chest sure', 'chest', { kind: 'chest', mode: 'sure' }, null],
    ['vault none', 'vault', { kind: 'vault', mine: false, node: false, carrying: false, opened: false }, msgOf('vaultNeedVr')],
    ['vault both', 'vault', { kind: 'vault', mine: true, node: true, carrying: true, opened: true }, msgOf('vaultOk')],
    ['vault done with key', 'vault', { kind: 'vault', mine: true, node: true, carrying: false, opened: true }, msgOf('vaultDoneKey')],
    ['vault done', 'vault', { kind: 'vault', mine: true, node: false, carrying: true, opened: false }, msgOf('vaultDone')],
    ['kiosk no lane', 'kiosk', { kind: 'kiosk', lane: -1, refund: 0, wait: 0 }, msgOf('laneEmpty')],
    ['kiosk wait', 'kiosk', { kind: 'kiosk', lane: -1, refund: 0, wait: 0.5 }, null],
    ['kiosk lane', 'kiosk', { kind: 'kiosk', lane: 12, refund: 11, wait: 0 }, msgOf('laneOpened')],
    ['board fresh', 'board', { kind: 'board', real: [0, 1, 0, 1, 0, 1, 0, 1, 0], notes: [[0, 1, 0, 1, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 1, 0, 1, 1], [0, 1, 0, 1, 0, 1, 0, 1, 0]] }, null],
    ['board', 'board', { kind: 'board', real: [1, 0, 1, 0, 1, 0, 1, 0, 1], notes: [[1, 0, 1, 0, 1, 0, 1, 0, 1], [0, 0, 1, 0, 1, 0, 1, 0, 1], [1, 0, 1, 0, 1, 0, 1, 0, 1]] }, msgOf('boardOk')],
    ...[0, 1, 2].map((o): [string, PlaceId, PlaceView, PlaceMsg | null] => [`cody offer ${o}`, 'cody', { kind: 'cody', offer: o, answered: false }, null]),
    ['cody badge', 'cody', { kind: 'cody', offer: 0, answered: true }, msgOf('codyBadge')],
    ['cody yes prize', 'cody', { kind: 'cody', offer: 2, answered: true }, msgOf('codyYesP', 5)],
    ['chest taken', 'chest', { kind: 'chest', mode: 'dig', entry: [] }, msgOf('chestTaken')],
    ['cody yes words', 'cody', { kind: 'cody', offer: 1, answered: true }, msgOf('codyYesW0')],
  ];
}

/** Every 0.2.0 menu page, filled to its longest. */
function pages(t: T): [string, DialogModel][] {
  const fresh = newProfile(0, 0);
  const full = fullProfile();
  const slots = [
    { slot: 0, name: LONG_PLAYER, pieces: 10, coins: 21000000, current: true },
    { slot: 1, name: LONG_PLAYER, pieces: 10, coins: 21000000, current: false },
    { slot: 2, name: null, pieces: 0, coins: 0, current: false },
  ];
  return [
    ['goals fresh', goalsPage(t, fresh, t('objRivals', 0))],
    ['goals done', goalsPage(t, full, t('objDone'))],
    ['freeplay fresh', freeplayPage(t, fresh, false)],
    ['freeplay done', freeplayPage(t, full, false)],
    ['freeplay busy', freeplayPage(t, full, true)],
    ['news', newsPage(t, '0.2.0')],
    ['crown', crownPage(t)],
    ['fee', feePage(t)],
    ['profiles', profilesPage(t, slots)],
    ['confirm delete', confirmDeletePage(t, LONG_PLAYER)],
    ['creator', creatorPage(t, full)],
  ];
}

/** Every panel, in both languages, in the states that hold the most text. */
export function checkAllPanels(makeCtx: (w: number, h: number) => RecordingContext): PanelReport[] {
  const out: PanelReport[] = [];
  const S = PANEL_SIZES;
  for (const lang of ['en', 'et'] as Lang[]) {
    const t = (k: StringKey, ...a: (string | number)[]) => translate(lang, k, ...a);
    for (const xr of [true, false]) {
      if (!xr) continue;
      for (const o of ['menu', 'settings', 'language', 'break', 'paused'] as Overlay[]) {
        for (const inBattle of [false, true]) {
          const d = overlayDialog(o, { t, settings: defaultSettings(), lang, xr, breakMinutes: 20, inBattle });
          out.push(check(`${lang} dialog ${o}${inBattle ? ' (battle)' : ''}`, S.dialog, makeCtx, (p) => paintDialog(p, d)));
        }
      }
    }
    const talks: readonly (readonly [StringKey, StringKey | null])[] = [
      ['samTalk', 'startBattle'], ['tinaTalk', 'startBattle'], ['tonyTalk', 'startBattle'], ['bossTalk', 'startBattle'],
      ['djTalk', 'prDj'], ['patTalk', 'prPizza'], ['skyTalk', 'prShop'], ['pizzaHurry', null], ['bossNeed', null],
      ['coralSoon', null], ['maxSoon', null], ['blockSoon', null], ['floSoon', null],
    ];
    for (const [k, b] of talks) {
      out.push(check(`${lang} talk ${k}`, S.sam, makeCtx, (p) => paintTalk(p, t(k, LONG_NAME), b ? { id: 'x', label: t(b) } : null)));
    }
    for (const k of ['already', 'bossDone'] as const) {
      out.push(check(`${lang} talk ${k}`, S.sam, makeCtx, (p) => paintTalk(p, t(k, LONG_NAME), null)));
    }
    out.push(check(`${lang} talk zone running`, S.sam, makeCtx, (p) => paintTalk(p, t('objZone', 45), null)));
    out.push(check(`${lang} label`, S.label, makeCtx, (p) => paintLabel(p, `${LONG_PLAYER} (${t('you')})`)));
    for (const flaw of [null, 0, 1, 2, 3] as const) {
      for (const message of [null, 'nodeOopsGood', 'nodeRej2'] as const) {
        out.push(check(`${lang} node flaw ${flaw} ${message}`, S.node, makeCtx, (p) => paintNode(p, t, {
          node: { height: 123, pending: 12, rejected: 4 }, flaw, message, messageOk: false, key: flaw === null ? 'take' : 'back',
        })));
      }
    }
    for (const g of ['objZoneVr', 'objDeliveryVr', 'objBoss', 'objDj', 'objDone'] as const) {
      out.push(check(`${lang} wrist ${g}`, S.wrist, makeCtx, (p) => paintWrist(p, t, {
        lines: [t('coins', 21000000), t('blocks', 999), t('chain', 123)], goal: t('goal', t(g)), cap: t('piecesN', 5), capOwned: true, debug: null,
      })));
    }
    for (const won of [true, false]) {
      out.push(check(`${lang} result ${won}`, S.battle, makeCtx, (p) => paintResult(p, t, {
        won, rival: LONG_NAME, score: 12345, grade: 'S',
        lines: won ? [t('gotItem', t('i_crown')), t('coinsWon', 20), t('blockSent')] : [],
      })));
    }
    out.push(check(`${lang} result freeplay`, S.battle, makeCtx, (p) => paintResult(p, t, {
      won: true, rival: LONG_NAME, score: 12345, grade: 'A', lines: [t('newBest'), t('blockSent')],
    })));
    for (const outside of [false, true]) {
      out.push(check(`${lang} zone board ${outside}`, S.zone, makeCtx, (p) => paintZoneBoard(p, t('zoneTime', 45), outside ? t('zoneBackIn') : t('objZoneVr'), outside)));
    }
    out.push(check(`${lang} pizza lid`, S.lid, makeCtx, (p) => paintPizzaLid(p, '188')));
    for (const k of ['notEnough', 'bought', 'locked'] as const) {
      out.push(check(`${lang} shop note ${k}`, S.shop, makeCtx, (p) => paintShop(p, t, { ...shopView(t, 'shop', false), coins: t(k, t('i_phones')) })));
    }
    for (const tab of ['outfit', 'shop'] as const) {
      for (const owned of [false, true]) {
        out.push(check(`${lang} shop ${tab} ${owned ? 'owned' : 'new'}`, S.shop, makeCtx, (p) => paintShop(p, t, shopView(t, tab, owned))));
      }
    }
    for (const [name, id, view, msg] of placeViews()) {
      out.push(check(`${lang} place ${name}`, S.place, makeCtx, (p) => paintPlace(p, t, id, view, msg)));
    }
    for (const [name, page] of pages(t)) out.push(check(`${lang} page ${name}`, S.dialog, makeCtx, (p) => paintDialog(p, page)));
    for (const k of ['needControllers', 'saveWarnOtherTab', 'saveWarnNewer', 'halvFest', 'carryKey', 'keyFirst', 'noRoomToDance', 'noBlocks', 'saveWarnFail', 'zoneStart', 'zoneWin', 'zoneWin2', 'leftFloor', 'delivered', 'tooSlow', 'delStartVr', 'notEnough', 'king', 'kingP', 'districtDone', 'bought', 'welcomeBack'] as const) {
      out.push(check(`${lang} message ${k}`, S.toast, makeCtx, (p) => paintMessage(p, t(k, LONG_PLAYER, 188, 60))));
    }
  }
  return out;
}
