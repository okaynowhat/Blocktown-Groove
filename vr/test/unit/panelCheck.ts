/**
 * Paints every text panel in both languages and checks the layout: text stays on the panel,
 * nothing overlaps, button labels fit their buttons, and every letter is big enough in
 * degrees at the distance the panel is read from. Runs with a fake canvas in vitest and with
 * a real canvas (real fonts) in the browser end-to-end test.
 */
import { SETTINGS_PAGES, overlayDialog, type Overlay } from '../../src/app/dialogs';
import { confirmDeletePage, creatorPage, crownPage, driveWarnPage, feePage, freeplayPage, goalsPage, newsPage, profilesPage, type T } from '../../src/app/pages';
import {
  paintCaption, paintCarOffer, paintDash, paintLabel, paintMessage, paintNode, paintPizzaLid, paintResult, paintShop, paintTalk, paintWrist, paintZoneBoard, type ShopView,
  SHOP_TABS, type ShopTab,
} from '../../src/app/worldPanels';
import { ACADEMY_PIECES, DISTRICT_ITEMS, SHOP_ITEMS, priceOf, type ItemId } from '../../src/game/items';
import { NAMES } from '../../src/game/looks';
import { RIVALS } from '../../src/game/rivals';
import { DISTRICTS } from '../../src/game/districts';
import { GUIDE_ABOUT, guidePages, paintGuide } from '../../src/app/guidePanels';
import { ITEM_NAME } from '../../src/i18n/itemNames';
import { translate } from '../../src/i18n/i18n';
import type { StringKey } from '../../src/i18n/strings';
import { defaultSettings, newProfile, type Lang, type Profile } from '../../src/save/schema';
import type { DialogModel } from '../../src/ui/dialog';
import { paintLesson, paintList } from '../../src/app/academyPanels';
import { COURSES, COURSE_PIECES, LessonRun, SCAMS, type AcademyWallet, type Rewards } from '../../src/game/academy';
import { paintPlace, type PlaceView } from '../../src/app/placePanels';
import type { PlaceId, PlaceMsg } from '../../src/game/places';
import { paintDialog } from '../../src/ui/dialog';
import { Painter } from '../../src/ui/panel';
import {
  buildCodePage, keypadPage, leaderboardPage, onlinePage, paintNotice, paintRoom, paintRoomBoard, paintVisitAsk, pickPage, searchingPage,
  visitAskPage, type RoomView,
} from '../../src/app/onlinePanels';
import type { RoomRow } from '../../src/game/room';
import { LESSON_TEXT_DEG, MIN_TARGET_DEG, MIN_TEXT_DEG, PANEL_SIZES, capDegrees, pxDegrees, type PanelSize } from '../../src/ui/panelSizes';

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

/**
 * Checks one panel at a text size (0.9.0): a panel grows as a whole (up to its own maxScale), so its
 * layout in pixels is the same and its pixels are that much larger in metres (fewer pixels a metre).
 */
function checkAt(scale: number, name: string, base: PanelSize, makeCtx: (w: number, h: number) => RecordingContext, paint: (p: Painter) => void, minTextDeg = MIN_TEXT_DEG, mustShow: string | null = null): PanelReport {
  const s = Math.min(scale, base.maxScale ?? scale);
  const size: PanelSize = s === 1 ? base : { ...base, widthM: base.widthM * s, heightM: base.heightM * s, pxPerM: base.pxPerM / s };
  if (scale !== 1) name = `${name} (text x${scale})`;
  const w = Math.round(size.widthM * size.pxPerM);
  const h = Math.round(size.heightM * size.pxPerM);
  const ctx = makeCtx(w, h);
  const p = new Painter(ctx, w, h);
  paint(p);
  const problems: string[] = [];
  const texts = ctx.texts;
  const minFontPx = Math.min(...texts.map((t) => t.size));
  const minDeg = capDegrees(minFontPx, size);
  if (minDeg < minTextDeg) problems.push(`smallest text ${minFontPx}px is ${minDeg.toFixed(2)} degrees`);
  if (mustShow !== null && !texts.map((x) => x.text).join(' ').includes(mustShow)) problems.push(`does not show "${mustShow}"`);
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

const LOCK_ACAD = ['lockAcad', 'lockAcad2', 'lockAcad3', 'lockAcad4', 'lockAcad5', 'lockAcad6'] as const;

const LOCKED = ['locked', 'locked2', 'locked3', 'locked4'] as const;

function shopView(t: T, tab: ShopTab, owned: boolean): ShopView {
  const district = DISTRICTS.find((d) => d.id === tab);
  const ids: readonly ItemId[] = district ? district.items : tab === 'shop' ? SHOP_ITEMS.map((s) => s.id) : ACADEMY_PIECES;
  return {
    title: t('wardrobe'), coins: t('coins', 21000000), tab,
    rows: ids.map((k, i) => {
      const price = priceOf(k);
      const acad = tab === 'academy';
      return {
        id: `shop:item:${k}`, name: t(ITEM_NAME[k]), status: owned ? t('wearing') : acad ? t(LOCK_ACAD[i] ?? 'lockAcad') : '', statusOk: owned,
        label: owned ? t('takeOff') : acad ? t('learnIt') : price === null ? t(LOCKED[district?.index ?? 0] ?? 'locked') : t('buyFor', price), enabled: owned || price !== null,
      };
    }),
  };
}

const msgOf = (key: string, ...args: number[]): PlaceMsg => ({ ok: key.endsWith('Ok') || key.startsWith('lane'), key, args });

/**
 * Every page of every lesson as the player meets it: the three story pages, each state of its
 * mini-game (choices, wrong and right results), the question (also after a wrong answer), the
 * answer explained (with the lesson and course rewards) and the note for grown-ups; and the
 * course list for every course in several states.
 */
function academyPages(t: T): [string, (p: Painter) => void][] {
  const pages: [string, (p: Painter) => void][] = [];
  // The last lesson of a course finishes it (the course-done line); the others give the lesson reward.
  const wallet = (i: number): AcademyWallet => ({
    coins: 0, acad: [0, 1, 2, 3, 4, 5].map(() => (i === 6 ? 0b0111111 : 0)),
    owned: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as AcademyWallet['owned'],
    wear: Object.fromEntries(COURSE_PIECES.map((k) => [k, false])) as AcademyWallet['wear'],
  });
  const snap = (name: string, run: LessonRun, note = false, reward: Rewards | null = null) => {
    // Painted now, so later steps of the same run do not change what this page shows.
    const frozen = cloneRun(run);
    pages.push([name, (p) => paintLesson(p, t, { run: frozen, note, reward, xr: true })]);
  };
  COURSES.forEach((C, c) => {
    C.L.forEach((L2, i) => {
      const id = `${C.p}${i + 1}`;
      const w = wallet(i);
      const run = new LessonRun(c, i, () => 0.05);
      for (let s = 0; s < 3; s++) {
        snap(`${id} story ${s + 1}`, run);
        run.next(w);
      }
      for (let k = 0; run.step === 3 && k < 40; k++) {
        if (L2.mini === 'fee' && !run.m.fee.shown) run.pickFee(k < 3 ? 0 : 2);
        if (L2.mini === 'scam' && !run.m.scam.shown) run.pickScam(k % 4 === 0 ? 1 - (SCAMS[run.m.scam.i] ? 0 : 1) : (SCAMS[run.m.scam.i] ? 0 : 1));
        if (L2.mini === 'diff' && !run.m.diff.shown) run.pickDiff(k < 3 ? 1 - run.m.diff.round : run.m.diff.round);
        snap(`${id} mini ${k}`, run);
        run.next(w);
      }
      if (L2.mini === 'fee') {
        // The middle fee, which also gets into the block.
        const mid = cloneRun(run);
        Object.assign(mid, { step: 3 });
        Object.assign(mid.m.fee, { pick: 1, shown: true });
        snap(`${id} mini fee middle`, mid);
      }
      snap(`${id} question`, run);
      run.pick(w, (L2.r + 1) % 3);
      snap(`${id} question wrong`, run);
      const reward = run.pick(w, L2.r);
      snap(`${id} done`, run, false, reward);
      if (c >= 1) snap(`${id} note`, run, true, reward);
    });
    // Locked (or nothing done), part way (the courses before finished), and everything finished.
    const partial = [0, 1, 2, 3, 4, 5].map((k) => (k < c ? 127 : k === c ? 0b0000011 : 0));
    for (const [name, done] of [['none', [0, 0, 0, 0, 0, 0]], ['partial', partial], ['all', [127, 127, 127, 127, 127, 127]]] as const) {
      pages.push([`list ${c + 1} ${name}`, (p) => paintList(p, t, { course: c, done, msg: name === 'none' && c > 0 ? 'acadLocked' : null })]);
    }
  });
  return pages;
}

function cloneRun(run: LessonRun): LessonRun {
  const copy = new LessonRun(run.c, run.i, () => 0);
  Object.assign(copy, { step: run.step, sel: run.sel, wrong: run.wrong, doneNow: run.doneNow });
  Object.assign(copy.m, JSON.parse(JSON.stringify(run.m)) as LessonRun['m']);
  return copy;
}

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

/** Every online page (0.8.0), filled to its longest. */
function onlinePages(t: T): [string, DialogModel][] {
  const long = t('onConn', 4, 4);
  const rows = Array.from({ length: 8 }, (_, i) => ({ n: NAMES.indexOf(LONG_PLAYER), s: 999999 - i }));
  return [
    ['off', onlinePage(t, { on: false, status: null, inRoom: false, visiting: false, note: null })],
    ['off visiting', onlinePage(t, { on: false, status: null, inRoom: false, visiting: true, note: t('onVrOffDone') })],
    ['on', onlinePage(t, { on: true, status: long, inRoom: false, visiting: false, note: t('needDistrict', t('dVolcano')) })],
    ['on in a room', onlinePage(t, { on: true, status: t('onSlow'), inRoom: true, visiting: false, note: t('buildVrNone') })],
    ['on visiting', onlinePage(t, { on: true, status: t('onRefused'), inRoom: false, visiting: true, note: t('notFound') })],
    ['visit ask (screen)', visitAskPage(t, { maker: NAMES.indexOf(LONG_PLAYER), look: [5, 3, 7, 7, 5] })],
    ['keypad join empty', keypadPage(t, 'join', '', null)],
    ['keypad visit full', keypadPage(t, 'visit', '12345', t('codeShort'))],
    ['leaderboard loading', leaderboardPage(t, { song: LONG_NAME, best: 999999, rows: [], loading: true, note: null })],
    ['leaderboard empty', leaderboardPage(t, { song: LONG_NAME, best: 0, rows: [], loading: false, note: t('lbNoBest') })],
    ['leaderboard full', leaderboardPage(t, { song: LONG_NAME, best: 999999, rows, loading: false, note: t('lbVrSent') })],
    ['build code', buildCodePage(t, '01234', t('dVolcano'))],
    ['searching', searchingPage(t)],
    ['pick', pickPage(t, [NAMES.indexOf(LONG_PLAYER), 0, 1, 2])],
  ];
}

/** A dance room in VR: host and guest, seven rows of the longest name with emotes and medals, every note. */
function roomViews(t: T): [string, RoomView][] {
  const long = NAMES.indexOf(LONG_PLAYER);
  const row = (i: number, st: RoomRow['st']): RoomRow => ({ me: i === 0, n: long, look: [i % 6, i % 4, i % 8, i % 8, i % 6], st, s: 99999 - i, host: i === 1, g: 1, e: (i % 6) + 1, medal: st === 'done' && i < 3 ? i + 1 : 0 });
  const rows = (st: RoomRow['st']) => Array.from({ length: 13 }, (_, i) => row(i, st));
  const v = (host: boolean, st: RoomRow['st'], note: string | null, twist = 3): RoomView => ({
    code: '01234', host, song: LONG_NAME, twist, team: true, started: true, rows: rows(st), note,
  });
  return [
    ['host lobby alone', { ...v(true, 'lobby', t('roomAlone'), 0), rows: [row(0, 'lobby')], started: false, team: false }],
    ['host done team', v(true, 'done', t('teamBar', 99999, 99999))],
    ['host two hosts', v(true, 'play', t('roomTwoHosts'))],
    ['guest waiting', v(false, 'lobby', t('roomWait'))],
    ['guest team miss', v(false, 'done', t('teamMiss'))],
    ['guest team win', v(false, 'done', t('teamWin'), 1)],
    ['guest lost', v(false, 'play', t('roomVrLost'), 2)],
    ['host daily cap', v(true, 'done', t('roomVrCap'))],
    ['guest just for fun', v(false, 'lobby', t('roomVrFun'))],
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
    ...DISTRICTS.flatMap((d): [string, DialogModel][] => [
      [`goals fresh ${d.id}`, goalsPage(t, fresh, d, t('objRivals', 0))],
      [`goals done ${d.id}`, goalsPage(t, full, d, t('objFerryTo', t('dFrost')))],
      [`crown ${d.id}`, crownPage(t, d)],
    ]),
    ...DISTRICTS.flatMap((d): [string, DialogModel][] => [
      [`freeplay fresh ${d.id}`, freeplayPage(t, fresh, false, d.index)],
      [`freeplay done ${d.id}`, freeplayPage(t, full, false, d.index)],
      [`freeplay busy ${d.id}`, freeplayPage(t, full, true, d.index)],
    ]),
    ['news', newsPage(t, '0.7.0', true, 0)],
    ['news driving', newsPage(t, '0.7.0', true, 1)],
    ['news driving 2', newsPage(t, '0.7.0', true, 2)],
    ['news (driving off)', newsPage(t, '0.7.0', false, 1)],
    ['news driving 3', newsPage(t, '0.9.0', true, 3)],
    ['news (driving off) 2', newsPage(t, '0.9.0', false, 2)],
    ['fee', feePage(t)],
    ['profiles', profilesPage(t, slots)],
    ['confirm delete', confirmDeletePage(t, LONG_PLAYER)],
    ['creator', creatorPage(t, full)],
    ['drive warning', driveWarnPage(t)],
  ];
}

/** Every string key a painted panel asked for (so a test can check every lesson string is shown). */
export const usedKeys = new Set<string>();

/** Every panel, in both languages, in the states that hold the most text. */
export function checkAllPanels(makeCtx: (w: number, h: number) => RecordingContext, scale = 1): PanelReport[] {
  const check = (name: string, base: PanelSize, mk: (w: number, h: number) => RecordingContext, paint: (p: Painter) => void, minTextDeg?: number, mustShow?: string | null): PanelReport =>
    checkAt(scale, name, base, mk, paint, minTextDeg, mustShow);
  const out: PanelReport[] = [];
  const S = PANEL_SIZES;
  for (const lang of ['en', 'et'] as Lang[]) {
    const t = (k: StringKey, ...a: (string | number)[]) => {
      usedKeys.add(k);
      return translate(lang, k, ...a);
    };
    for (const xr of [true, false]) {
      if (!xr) continue;
      for (const o of ['menu', 'settings', 'language', 'break', 'paused', 'driving'] as Overlay[]) {
        for (const inBattle of [false, true]) {
          for (const drive of [false, true]) {
            const d = overlayDialog(o, { t, settings: { ...defaultSettings(), drive }, lang, xr, breakMinutes: 20, inBattle, driving: inBattle && drive });
            out.push(check(`${lang} dialog ${o}${inBattle ? ' (battle)' : ''}${drive ? ' (driving on)' : ''}`, S.dialog, makeCtx, (p) => paintDialog(p, d)));
          }
        }
      }
    }
    const talks: readonly (readonly [StringKey, StringKey | null])[] = [
      ['samTalk', 'startBattle'], ['tinaTalk', 'startBattle'], ['tonyTalk', 'startBattle'], ['bossTalk', 'startBattle'],
      ['djTalk', 'prDj'], ['patTalk', 'prPizza'], ['skyTalk', 'prShop'], ['pizzaHurry', null], ['bossNeed', null],
      ['coralTalk', 'prGuide'], ['maxSoon', null], ['acadT', 'prAcad'], ['floSoon', null],
      ['wesTalk', 'startBattle'], ['lenaTalk', 'startBattle'], ['solTalk', 'startBattle'], ['tideTalk', 'startBattle'],
      ['gretaTalk', 'startBattle'], ['shaunTalk', 'startBattle'], ['beaTalk', 'startBattle'], ['frostTalk', 'startBattle'],
      ['noraTalk', 'startBattle'], ['moTalk', 'startBattle'], ['fionaTalk', 'startBattle'], ['dameTalk', 'startBattle'],
      ['luluTalk', 'prGuard'], ['kaiTalk', 'prKeeper'], ['milaTalk', 'prMila'],
      ['giaTalk', 'prPizza2'], ['cocoTalk', 'prPizza3'], ['zoeTalk', 'prPizza4'],
      ['pizzaHurry2', null], ['pizzaHurry3', null], ['pizzaHurry4', null], ['tourOnly', null],
      ['bossNeed2', null], ['bossNeed3', null], ['bossNeed4', null],
    ];
    for (const [k, b] of talks) {
      out.push(check(`${lang} talk ${k}`, S.sam, makeCtx, (p) => paintTalk(p, t(k, LONG_NAME), b ? { id: 'x', label: t(b) } : null)));
    }
    // While something else runs, a host says so after their line (Coral, the event hosts).
    out.push(check(`${lang} talk coral busy`, S.sam, makeCtx, (p) => paintTalk(p, `${t('coralTalk')} ${t('busyNow')}`, null)));
    out.push(check(`${lang} talk hunt running`, S.sam, makeCtx, (p) => paintTalk(p, `${t('milaTalk')} ${t('objTxVr', 9)}`, null)));
    for (const k of ['already', 'bossDone'] as const) {
      out.push(check(`${lang} talk ${k}`, S.sam, makeCtx, (p) => paintTalk(p, t(k, LONG_NAME), null)));
    }
    out.push(check(`${lang} talk academy busy`, S.sam, makeCtx, (p) => paintTalk(p, `Professor Block: ${t('acadT')}. ${t('busyNow')}`, null)));
    out.push(check(`${lang} talk zone running`, S.sam, makeCtx, (p) => paintTalk(p, t('objZone', 45), null)));
    for (const sit of [true, false]) {
      out.push(check(`${lang} car offer ${sit ? 'vr' : 'screen'}`, S.sam, makeCtx, (p) => paintCarOffer(p, t('carTitle'), t(sit ? 'carSitVr' : 'carScreen'), { id: 'car:enter', label: t('driveGo') })));
    }
    out.push(check(`${lang} car offer vr locked`, S.sam, makeCtx, (p) => paintCarOffer(p, t('carTitle'), t('carVrLocked'), null)));
    for (const k of ['carDashVrR', 'carDashVrL', 'carDashScreen'] as const) {
      out.push(check(`${lang} dash ${k}`, S.dash, makeCtx, (p) => paintDash(p, t(k), t('carOut'), false)));
    }
    for (const k of ['driveBreak', 'carSlow', 'carNoTurn', 'busyNow', 'carSitNow'] as const) {
      out.push(check(`${lang} dash message ${k}`, S.dash, makeCtx, (p) => paintDash(p, t(k), t('carOut'), true)));
    }
    out.push(check(`${lang} label`, S.label, makeCtx, (p) => paintLabel(p, `${LONG_PLAYER} (${t('you')})`)));
    for (const flaw of [null, 0, 1, 2, 3] as const) {
      for (const message of [null, 'nodeOopsGood', 'nodeRej2'] as const) {
        out.push(check(`${lang} node flaw ${flaw} ${message}`, S.node, makeCtx, (p) => paintNode(p, t, {
          node: { height: 123, pending: 12, rejected: 4, d: 0, x: 32, y: 21, carry: false }, flaw, message, messageOk: false, key: flaw === null ? 'take' : 'back',
        })));
      }
      // The carry button shows whenever the key is home, beside the key button or alone.
      for (const key of ['take', null] as const) {
        out.push(check(`${lang} node carry ${flaw} ${key}`, S.node, makeCtx, (p) => paintNode(p, t, {
          node: { height: 123, pending: 12, rejected: 4, d: 0, x: 32, y: 21, carry: false }, flaw, message: 'nodeRej2', messageOk: false, key,
        })));
      }
    }
    const goals: readonly string[] = [
      ...(['objZoneVr', 'objDeliveryVr', 'objBoss', 'objDj', 'doneAll', 'acadGoalAway', 'goalNodeAway', 'nodeCarryGoal', 'objBoss2', 'objBoss3', 'objBoss4', 'objGuard', 'objKeeper', 'objMila', 'objDeliveryVr2', 'objDeliveryVr3', 'objDeliveryVr4'] as const).map((k) => t(k)),
      t('objFerryTo', t('dHills')), t('tourObj', t('dFrost')), t('objHuntVr', 10), t('objLanVr', 8), t('objTxVr', 10),
      t('roomVrGoal', '01234'), t('visitVrGoal'),
    ];
    for (const [i, g] of goals.entries()) {
      out.push(check(`${lang} wrist ${i}`, S.wrist, makeCtx, (p) => paintWrist(p, t, {
        lines: [t('dHills'), t('coins', 21000000), t('blocks', 999), t('chain', 123)], goal: t('goal', g), cap: t('piecesN', 61, 61), capOwned: true, debug: null,
      })));
    }
    // Captain Coral's guide: every card state, with the longest lines.
    const maps = DISTRICTS.map((d) => d.gen());
    for (const here of [0, 3, 9]) {
      for (let page = 0; page < guidePages(DISTRICTS.length); page++) {
        out.push(check(`${lang} guide here ${here} page ${page}`, S.guide, makeCtx, (p) => paintGuide(p, t, {
          cards: DISTRICTS.map((d, i) => ({
            name: d.name, about: GUIDE_ABOUT[i] ?? 'g1', map: maps[i]!, won: i === 3 ? 0 : 5,
            state: i === here ? 'here' : i <= 1 || i === 9 ? 'go' : 'locked', lockItem: i > 0 ? ITEM_NAME[DISTRICTS[i - 1]!.items[4]] : null,
          })),
          page,
        })));
      }
    }
    for (const d of DISTRICTS) out.push(check(`${lang} sailing ${d.id}`, S.toast, makeCtx, (p) => paintMessage(p, t('travelling', t(d.name)))));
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
    for (const tab of SHOP_TABS) {
      for (const owned of [false, true]) {
        out.push(check(`${lang} shop ${tab} ${owned ? 'owned' : 'new'}`, S.shop, makeCtx, (p) => paintShop(p, t, shopView(t, tab, owned))));
      }
    }
    // Every lesson page carries the 2D safeguard as its foot line (2D drawLesson, play.html line 1862).
    for (const [name, paint] of academyPages(t)) {
      out.push(check(`${lang} academy ${name}`, S.board, makeCtx, paint, LESSON_TEXT_DEG, name.startsWith('list') ? null : t('acadNote')));
    }
    for (const [name, id, view, msg] of placeViews()) {
      out.push(check(`${lang} place ${name}`, S.place, makeCtx, (p) => paintPlace(p, t, id, view, msg)));
    }
    for (const [name, page] of pages(t)) out.push(check(`${lang} page ${name}`, S.dialog, makeCtx, (p) => paintDialog(p, page)));
    for (const [name, page] of onlinePages(t)) out.push(check(`${lang} online ${name}`, S.dialog, makeCtx, (p) => paintDialog(p, page)));
    for (const [name, view] of roomViews(t)) out.push(check(`${lang} room ${name}`, S.dialog, makeCtx, (p) => paintRoom(p, t, view)));
    out.push(check(`${lang} online notice (VR)`, S.dialog, makeCtx, (p) => paintNotice(p, t)));
    out.push(check(`${lang} visit ask (VR)`, S.dialog, makeCtx, (p) => paintVisitAsk(p, t, { maker: NAMES.indexOf(LONG_PLAYER), look: [5, 3, 7, 7, 5] })));
    for (const [name, view] of roomViews(t)) {
      const tm = view.team ? t('teamBar', 99999, 99999) : null;
      out.push(check(`${lang} room board ${name}`, S.roomBoard, makeCtx, (p) => paintRoomBoard(p, t, { rows: view.rows, team: tm, lost: name.includes('lost') })));
    }
    // The settings pages (0.9.0), in and out of a battle, everything switched on and off.
    for (let page = 1; page < SETTINGS_PAGES; page++) {
      for (const inBattle of [false, true]) {
        for (const all of [false, true]) {
          const settings = { ...defaultSettings(), ...(all ? { calmBattles: true, calmWorld: true, textSize: 2 as const, contrast: true, captions: true, volume: 0 as const, oneHand: true, seatLift: 60 as const, lowDetail: true, hands: true } : {}) };
          const d = overlayDialog('settings', { t, settings, lang, xr: true, breakMinutes: 20, inBattle, settingsPage: page });
          out.push(check(`${lang} settings page ${page + 1}${inBattle ? ' (battle)' : ''}${all ? ' (all on)' : ''}`, S.dialog, makeCtx, (p) => paintDialog(p, d)));
        }
      }
    }
    for (const k of ['capWin', 'capMiss', 'capCoin', 'capBlock', 'capStart'] as const) {
      out.push(check(`${lang} caption ${k}`, S.caption, makeCtx, (p) => paintCaption(p, t(k))));
    }
    out.push(check(`${lang} hands seen`, S.toast, makeCtx, (p) => paintMessage(p, `${t('needControllers')} ${t('handsHint')}`)));
    for (const k of ['buildPlace', 'buildBreak'] as const) {
      out.push(check(`${lang} wrist with hands ${k}`, S.wrist, makeCtx, (p) => paintWrist(p, t, {
        lines: [t('dHills'), t('coins', 21000000), t('blocks', 999), t('chain', 123)], goal: t('goal', t('objBoss')), cap: t('piecesN', 61, 61), capOwned: true, debug: null, build: t(k),
      })));
    }
    // Arriving at a build from the 2D game: who made it, and what VR shows of it (one toast).
    out.push(check(`${lang} message visit from 2D`, S.toast, makeCtx, (p) => paintMessage(p, `${t('visitingT', LONG_PLAYER)} ${t('buildVrFlat')}`)));
    for (const inBattle of [false, true]) {
      const d = overlayDialog('menu', { t, settings: defaultSettings(), lang, xr: true, breakMinutes: 20, inBattle, online: true });
      out.push(check(`${lang} dialog menu (online on${inBattle ? ', battle' : ''})`, S.dialog, makeCtx, (p) => paintDialog(p, d)));
    }
    for (const k of ['needControllers', 'saveWarnOtherTab', 'saveWarnNewer', 'halvFest', 'carryKey', 'keyFirst', 'noRoomToDance', 'noBlocks', 'saveWarnFail', 'zoneStart', 'zoneWin', 'zoneWin2', 'leftFloor', 'delivered', 'tooSlow', 'delStartVr', 'notEnough', 'king', 'kingP', 'districtDone', 'bought', 'welcomeBack', 'carSlow', 'carNoTurn', 'carNodeFirst', 'driveGoal', 'carSitNow', 'carStandFirst', 'carStandStill', 'carSitFirst', 'carAgain', 'carVrLocked',
      'onVrOffDone', 'onFirst', 'buildVrNone', 'busyNow', 'onVrNoKey', 'onNoWs', 'backHome', 'buildVrEdge', 'onVrNoWorker', 'oneHandHint', 'oneHandHintHands', 'lowDetailHint'] as const) {
      out.push(check(`${lang} message ${k}`, S.toast, makeCtx, (p) => paintMessage(p, t(k, LONG_PLAYER, 188, 60))));
    }
  }
  return out;
}
